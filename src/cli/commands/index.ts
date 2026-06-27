/* eslint-disable @typescript-eslint/no-explicit-any, no-console */
import fs from 'fs/promises';
import { existsSync, readFileSync, writeFileSync, statSync } from 'fs';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { WebSocketServer, WebSocket } from 'ws';
import { exec } from 'child_process';
import chalk from 'chalk';
import ora from 'ora';
import chokidar from 'chokidar';
import { loadConfig, applyRuleOverrides } from '../config-loader.js';
import { ScannerService } from '../../scanner/scanner.service.js';
import { CssParser } from '../../parser/css-parser.js';
import { TokenRegistry } from '../../registry/token-registry.js';
import { AnalyzerService } from '../../analyzer/analyzer.service.js';
import { ValidationEngine } from '../../validation/validation-engine.js';
import { ReportBuilder } from '../../reporting/report-builder.js';
import { ReportManager } from '../../reporting/report-manager.js';
import { logger } from '../../shared/utils/logger.js';
import { HistoryService } from '../services/history.service.js';
import { PluginsService } from '../services/plugins.service.js';

const __dirname = fileURLToPath(new URL('.', import.meta.url));

/**
 * Common orchestration helper to parse and validate files.
 */
async function runAnalysis(projectPath: string, configPath?: string, ruleOverrides?: string[]) {
  let config = await loadConfig(configPath);
  if (ruleOverrides) {
    config = applyRuleOverrides(config, ruleOverrides);
  }
  const targetDir = path.resolve(projectPath);

  const scanner = new ScannerService();
  const tokenParser = new CssParser();
  const tokenRegistry = new TokenRegistry();
  const analyzer = new AnalyzerService();

  // Map configuration project patterns to globs
  const excludes = (config.project?.exclude ?? config.ignoredFolders).flatMap((f) => {
    if (f.includes('*') || f.includes('/')) {
      return [f];
    }
    return [`**/${f}/**`, `**/${f}`];
  });

  const includes = config.project?.include ?? [
    '**/*.ts',
    '**/*.tsx',
    '**/*.js',
    '**/*.jsx',
    '**/*.css',
    '**/*.scss',
    '**/*.json',
  ];

  // Scan target folder excluding configured ignores
  const scanResult = await scanner.scan({
    workspaceRoot: targetDir,
    includes,
    excludes,
  });

  const filePaths = scanResult.files.map((f) => f.absolutePath);

  // Load stylesheet CSS variables
  const cssFiles = scanResult.files.filter(f => f.extension === '.css' || f.extension === '.scss');
  for (const cssFile of cssFiles) {
    try {
      const content = await fs.readFile(cssFile.absolutePath, 'utf-8');
      const tokens = await tokenParser.parse(cssFile.absolutePath, content);
      tokens.forEach((t) => {
        try {
          tokenRegistry.register(t);
        } catch {
          // Ignore override throws
        }
      });
    } catch {
      // Ignore parse failure
    }
  }

  // Load fallback if empty
  if (tokenRegistry.size === 0) {
    try {
      const fallbackPath = path.resolve(__dirname, '../../../tokens.css');
      const fallbackContent = await fs.readFile(fallbackPath, 'utf-8');
      const parsed = await tokenParser.parse(fallbackPath, fallbackContent);
      parsed.forEach((t) => tokenRegistry.register(t));
    } catch {
      // Ignored
    }
  }

  const usageRegistry = await analyzer.analyze(filePaths, tokenRegistry);

  return { scanResult, tokenRegistry, usageRegistry, config, targetDir };
}

/**
 * scan command
 */
export async function cmdScan(projectPath: string, options: any) {
  const spinner = ora('Scanning project directory...').start();
  try {
    const { scanResult, tokenRegistry, usageRegistry } = await runAnalysis(projectPath, options.config);
    spinner.succeed('Scan completed successfully.');

    const tokenReports = usageRegistry.getTokenReports();

    console.log('\n' + chalk.bold.blue('=== DESIGN SYSTEM SCAN RESULT ==='));
    console.log(`Files Scanned:     ${chalk.green(scanResult.files.length)}`);
    console.log(`Tokens Discovered: ${chalk.green(tokenRegistry.size)}`);
    console.log(`Used Tokens:       ${chalk.green(tokenReports.length)}`);
    console.log(`Unused Tokens:     ${chalk.yellow(tokenRegistry.size - tokenReports.length)}`);
    console.log(chalk.bold.blue('=================================') + '\n');
  } catch (err: unknown) {
    spinner.fail('Scan execution failed.');
    logger.error('Fatal CLI Error', err as Error);
    process.exit(2);
  }
}

/**
 * validate command
 */
export async function cmdValidate(projectPath: string, options: any) {
  const runValidationOnce = async (isQuiet = false) => {
    const { scanResult, tokenRegistry, usageRegistry } = await runAnalysis(projectPath, options.config, options.rule);
    const validationEngine = new ValidationEngine();
    const context = { tokenRegistry, usageRegistry };
    const violations = await validationEngine.validate(context);

    const unusedCount = violations.filter(v => v.ruleName === 'Unused Token').length;
    const duplicateCount = violations.filter(v => v.ruleName === 'Duplicate Token Value').length;
    const hardcodedCount = violations.filter(v => v.ruleName.startsWith('Hardcoded')).length;
    const healthScore = Math.max(0, Math.min(100, Math.round(100 - (hardcodedCount * 2) - (unusedCount * 0.5))));

    if (!isQuiet) {
      console.log('\n' + chalk.bold.cyan('=== VALIDATION SUMMARY ==='));
      console.log(`Files Scanned:     ${scanResult.files.length}`);
      console.log(`Unused Tokens:     ${chalk.yellow(unusedCount)}`);
      console.log(`Duplicate Values:  ${chalk.blue(duplicateCount)}`);
      console.log(`Hardcoded Styles:  ${chalk.red(hardcodedCount)}`);
      console.log(`Health Score:      ${healthScore >= 90 ? chalk.green(`${healthScore}%`) : healthScore >= 70 ? chalk.yellow(`${healthScore}%`) : chalk.red(`${healthScore}%`)}`);
      console.log(chalk.bold.cyan('==========================') + '\n');

      if (violations.length > 0) {
        console.log(chalk.bold.yellow('--- Diagnostic Warnings ---'));
        violations.forEach((v) => {
          const fileLoc = v.filePath ? `${path.basename(v.filePath)}:${v.line}:${v.column}` : 'Unknown';
          const component = v.component ? `<${v.component}>` : 'Global';
          
          let severityLabel = chalk.blue(`[${v.ruleName}]`);
          if (v.severity === 'critical') {
            severityLabel = chalk.red.bold(`[CRITICAL: ${v.ruleName}]`);
          } else if (v.severity === 'error') {
            severityLabel = chalk.red(`[ERROR: ${v.ruleName}]`);
          } else if (v.severity === 'warning') {
            severityLabel = chalk.yellow(`[WARNING: ${v.ruleName}]`);
          }

          console.log(`${severityLabel} in ${chalk.bold(fileLoc)} (${component})`);
          console.log(`  Value:     "${v.currentValue ?? ''}"`);
          if (v.expectedToken) {
            console.log(`  Suggested: Use token "${chalk.green(v.expectedToken)}" (${v.suggestion})`);
          } else {
            console.log(`  Message:   ${v.message}`);
          }
          console.log('');
        });
      }
    }

    return violations;
  };

  const spinner = ora('Executing validation rules...').start();
  try {
    const violations = await runValidationOnce(options.silent);
    spinner.succeed('Validation diagnostics completed.');

    if (options.watch) {
      console.log(chalk.blue('Watching project files for changes... Press Ctrl+C to exit.'));
      const excludes = ['**/node_modules/**', '**/dist/**', '**/.git/**'];
      const watcher = chokidar.watch(projectPath, {
        ignored: excludes,
        persistent: true,
        ignoreInitial: true,
      });

      watcher.on('change', async (changedPath) => {
        console.clear();
        console.log(chalk.cyan(`[Watcher] File changed: ${path.basename(changedPath)}. Re-running validation...`));
        try {
          await runValidationOnce(options.silent);
        } catch (e) {
          console.log(chalk.red('Failed to run analysis in watch mode:'), e);
        }
      });
      // Keep process open
      await new Promise(() => {});
    }

    if (violations.length > 0) {
      const hasErrorsOrCritical = violations.some(v => v.severity === 'error' || v.severity === 'critical');
      // Exit code 3 represents validation failure (findings detected)
      process.exit(hasErrorsOrCritical ? 3 : 0);
    }
    process.exit(0);
  } catch (err: unknown) {
    spinner.fail('Validation execution failed.');
    logger.error('Fatal CLI Error', err as Error);
    process.exit(2);
  }
}

/**
 * report command — Phase 8: uses ReportBuilder + ReportManager strategy pipeline
 */
export async function cmdReport(projectPath: string, options: any) {
  const spinner = ora('Generating diagnostics report...').start();
  const runStart = Date.now();

  try {
    const { scanResult, tokenRegistry, usageRegistry, config, targetDir } = await runAnalysis(projectPath, options.config);

    const validationEngine = new ValidationEngine();
    const context = { tokenRegistry, usageRegistry };
    const violations = await validationEngine.validate(context);

    // Build normalized ReportPayload via ReportBuilder
    const builder = new ReportBuilder();
    let payload = builder.build(tokenRegistry, usageRegistry, violations, targetDir, Date.now() - runStart);
    payload = builder.patchFilesScanned(payload, scanResult.files.length);

    // Determine formats: --export html,csv,json or legacy --output json
    const rawFormats: string = options.export || options.output || 'json';
    const formats = rawFormats.split(',').map((f: string) => f.trim().toLowerCase());

    const rawOutDir = options.outputDir || config.report?.output || config.outputDir || './reports';
    const outDir = path.isAbsolute(rawOutDir) ? rawOutDir : path.resolve(targetDir, rawOutDir);

    spinner.succeed('Analysis complete. Exporting reports...');

    const manager = new ReportManager();
    const generatedFiles = await manager.export(payload, { formats, outputDir: outDir, targetDirectory: targetDir });

    if (!options.silent) {
      console.log('');
      console.log(chalk.bold.green('✓ Report Generation Complete'));
      console.log(chalk.bold('Generated Files:'));
      generatedFiles.forEach((f) => console.log(`  ${chalk.green('✓')} ${f}`));
      console.log('');
      console.log(`Health Score: ${payload.summary.healthScore >= 90 ? chalk.green(`${payload.summary.healthScore}%`) : payload.summary.healthScore >= 70 ? chalk.yellow(`${payload.summary.healthScore}%`) : chalk.red(`${payload.summary.healthScore}%`)}`);
      console.log('');
    }

    // Save snapshot in history folder as well
    try {
      await HistoryService.saveSnapshot(targetDir, {
        summary: {
          totalTokens: payload.summary.totalTokens,
          usedTokens: payload.summary.usedTokens,
          unusedTokens: payload.summary.unusedTokens,
          violationsCount: payload.summary.totalViolations,
          healthScore: payload.summary.healthScore,
          filesScanned: payload.summary.filesScanned,
        },
        violations: violations.map(v => ({
          ruleId: v.ruleName,
          filePath: v.filePath || '',
          line: v.line || 0,
          message: v.message,
        })),
      });
    } catch {
      // Ignore save failures in mock contexts
    }

    process.exit(payload.summary.totalViolations > 0 ? 3 : 0);
  } catch (err: unknown) {
    spinner.fail('Report generation failed.');
    logger.error('Fatal CLI Error', err as Error);
    process.exit(2);
  }
}

/**
 * Helper to launch the static HTTP Server for the dashboard visual panel
 */
export function launchDashboardServer(targetDir: string, port = 5173): http.Server {
  let dashboardDistDir = path.resolve(__dirname, '../../../dashboard/dist');
  if (!existsSync(dashboardDistDir)) {
    // Try relative to package folders (e.g. flat layout)
    dashboardDistDir = path.resolve(__dirname, '../../dashboard/dist');
    if (!existsSync(dashboardDistDir)) {
      dashboardDistDir = path.resolve(__dirname, '../dashboard/dist');
    }
  }
  const configPath = path.resolve(targetDir, 'token-analyzer.config.json');
  const cliPath = path.resolve(__dirname, '../../cli/bin.js');

  const server = http.createServer((req, res) => {
    const url = req.url || '/';

    // CORS Headers
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

    if (req.method === 'OPTIONS') {
      res.statusCode = 204;
      res.end();
      return;
    }

    // 1. API: /api/config
    if (url.startsWith('/api/config')) {
      if (req.method === 'GET') {
        res.setHeader('Content-Type', 'application/json');
        if (existsSync(configPath)) {
          res.end(readFileSync(configPath, 'utf-8'));
        } else {
          res.end(JSON.stringify({
            project: {
              include: ['**/*.ts', '**/*.tsx', '**/*.js', '**/*.jsx', '**/*.css', '**/*.scss', '**/*.json'],
              exclude: ['dist', 'node_modules', 'coverage', '.next', '.git', 'out', 'build']
            },
            rules: {
              'unused-token': { enabled: true, severity: 'warning' },
              'duplicate-token': { enabled: true, severity: 'info' },
              'hardcoded-color': { enabled: true, severity: 'error', ignoreCssVariables: true },
              'hardcoded-spacing': { enabled: true, severity: 'warning' },
              'hardcoded-radius': { enabled: true, severity: 'warning' },
              'hardcoded-typography': { enabled: true, severity: 'warning' }
            },
            report: {
              formats: ['json', 'html', 'md', 'csv'],
              output: './reports'
            },
            tokenPrefixes: ['bg', 'text', 'border', 'p', 'm', 'rounded']
          }));
        }
        return;
      }
      if (req.method === 'POST') {
        let body = '';
        req.on('data', chunk => body += chunk);
        req.on('end', () => {
          try {
            writeFileSync(configPath, body, 'utf-8');
            res.setHeader('Content-Type', 'application/json');
            res.end(JSON.stringify({ success: true }));
          } catch (err: any) {
            res.statusCode = 500;
            res.end(JSON.stringify({ error: err.message }));
          }
        });
        return;
      }
    }

    // 2. API: /api/report
    if (url.startsWith('/api/report')) {
      exec(`node "${cliPath}" report "${targetDir}" --silent`, () => {
        let outputDir = './reports';
        if (existsSync(configPath)) {
          try {
            const configData = JSON.parse(readFileSync(configPath, 'utf-8'));
            outputDir = configData.report?.output || configData.outputDir || './reports';
          } catch {}
        }
        const reportPath = path.resolve(targetDir, outputDir, 'report.json');
        res.setHeader('Content-Type', 'application/json');
        if (existsSync(reportPath)) {
          res.end(readFileSync(reportPath, 'utf-8'));
        } else {
          const rootReport = path.resolve(targetDir, 'report.json');
          if (existsSync(rootReport)) {
            res.end(readFileSync(rootReport, 'utf-8'));
          } else {
            res.statusCode = 404;
            res.end(JSON.stringify({ error: 'report.json not found.' }));
          }
        }
      });
      return;
    }

    // 3. API: POST /api/refactor (Click-to-Fix Auto-Refactoring)
    if (url.startsWith('/api/refactor') && req.method === 'POST') {
      let body = '';
      req.on('data', chunk => body += chunk);
      req.on('end', async () => {
        try {
          const payload = JSON.parse(body);
          const { filePath, line, oldValue, replacementToken } = payload;
          const absolutePath = path.isAbsolute(filePath) ? filePath : path.resolve(targetDir, filePath);
          
          if (!existsSync(absolutePath)) {
            res.statusCode = 404;
            res.end(JSON.stringify({ error: `File not found: ${filePath}` }));
            return;
          }

          const fileContent = readFileSync(absolutePath, 'utf-8');
          const lines = fileContent.split('\n');
          const lineIdx = line - 1;

          if (lineIdx >= 0 && lineIdx < lines.length) {
            let targetLine = lines[lineIdx];
            
            // Refactor Tailwind arbitrary values if inside TSX/JSX
            if (absolutePath.endsWith('.tsx') || absolutePath.endsWith('.jsx') || absolutePath.endsWith('.html')) {
              const arbitraryPattern = new RegExp(`(?:bg|text|border|p|m|gap|rounded)-\\[\\s*${oldValue.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*\\]`, 'g');
              if (arbitraryPattern.test(targetLine)) {
                targetLine = targetLine.replace(arbitraryPattern, (match) => {
                  let classPrefix = 'bg';
                  if (match.startsWith('text-')) classPrefix = 'text';
                  else if (match.startsWith('border-')) classPrefix = 'border';
                  else if (match.startsWith('rounded-')) classPrefix = 'rounded';
                  else if (match.startsWith('p-')) classPrefix = 'p';
                  else if (match.startsWith('m-')) classPrefix = 'm';
                  else if (match.startsWith('gap-')) classPrefix = 'gap';
                  return `${classPrefix}-${replacementToken}`;
                });
              } else {
                targetLine = targetLine.replace(oldValue, `var(--${replacementToken})`);
              }
            } else {
              // Standard CSS replacement
              targetLine = targetLine.replace(oldValue, `var(--${replacementToken})`);
            }
            
            lines[lineIdx] = targetLine;
            writeFileSync(absolutePath, lines.join('\n'), 'utf-8');
            res.setHeader('Content-Type', 'application/json');
            res.end(JSON.stringify({ success: true }));
          } else {
            res.statusCode = 400;
            res.end(JSON.stringify({ error: `Line number out of bounds: ${line}` }));
          }
        } catch (err: any) {
          res.statusCode = 500;
          res.end(JSON.stringify({ error: err.message }));
        }
      });
      return;
    }

    // 4. Serve Static Assets
    let filePath = path.join(dashboardDistDir, url === '/' ? 'index.html' : url);
    let isFile = false;
    try {
      isFile = existsSync(filePath) && statSync(filePath).isFile();
    } catch {}

    if (!isFile) {
      filePath = path.join(dashboardDistDir, 'index.html');
    }

    if (!existsSync(filePath)) {
      res.statusCode = 404;
      res.end('Static dashboard assets not compiled. Re-run local build.');
      return;
    }

    const ext = path.extname(filePath).toLowerCase();
    const mimeTypes: Record<string, string> = {
      '.html': 'text/html',
      '.js': 'application/javascript',
      '.css': 'text/css',
      '.json': 'application/json',
      '.png': 'image/png',
      '.jpg': 'image/jpg',
      '.gif': 'image/gif',
      '.svg': 'image/svg+xml',
      '.ico': 'image/x-icon',
    };

    res.setHeader('Content-Type', mimeTypes[ext] || 'application/octet-stream');
    try {
      res.end(readFileSync(filePath));
    } catch {
      res.statusCode = 500;
      res.end('File read error');
    }
  });

  // Setup WebSocket Server for Hot-Reloading
  const wss = new WebSocketServer({ noServer: true });
  const activeConnections = new Set<WebSocket>();

  wss.on('connection', (ws) => {
    activeConnections.add(ws);
    ws.on('close', () => activeConnections.delete(ws));
  });

  server.on('upgrade', (request, socket, head) => {
    wss.handleUpgrade(request, socket, head, (ws) => {
      wss.emit('connection', ws, request);
    });
  });

  // Chokidar file watcher to notify client in real-time
  const watcher = chokidar.watch(targetDir, {
    ignored: ['**/node_modules/**', '**/dist/**', '**/.git/**', '**/reports/**', '**/token-analyzer.config.json'],
    persistent: true,
    ignoreInitial: true
  });

  watcher.on('change', () => {
    exec(`node "${cliPath}" report "${targetDir}" --silent`, () => {
      let outputDir = './reports';
      if (existsSync(configPath)) {
        try {
          const configData = JSON.parse(readFileSync(configPath, 'utf-8'));
          outputDir = configData.report?.output || configData.outputDir || './reports';
        } catch {}
      }
      const reportPath = path.resolve(targetDir, outputDir, 'report.json');
      if (existsSync(reportPath)) {
        try {
          const reportData = JSON.parse(readFileSync(reportPath, 'utf-8'));
          for (const client of activeConnections) {
            if (client.readyState === WebSocket.OPEN) {
              client.send(JSON.stringify({ type: 'report-update', data: reportData }));
            }
          }
        } catch {}
      }
    });
  });

  server.listen(port, () => {
    const startCmd = process.platform === 'darwin' ? 'open' : process.platform === 'win32' ? 'start' : 'xdg-open';
    exec(`${startCmd} http://localhost:${port}`);
  });

  return server;
}

/**
 * dashboard command
 */
export async function cmdDashboard() {
  const spinner = ora('Starting local visual dashboard dev server...').start();
  try {
    const targetDir = process.cwd();
    launchDashboardServer(targetDir);
    spinner.succeed('Launching Vite dev server on http://localhost:5173...');
  } catch (err: unknown) {
    spinner.fail('Dashboard launch failed.');
    logger.error('Fatal CLI Error', err as Error);
    process.exit(2);
  }
}

/**
 * analyze command
 */
export async function cmdAnalyze(projectPath: string, options: any) {
  const spinner = ora('Running token analysis and diagnostics...').start();
  const startTime = Date.now();
  try {
    const { scanResult, tokenRegistry, usageRegistry, config, targetDir } = await runAnalysis(
      projectPath,
      options.config,
      options.rule
    );

    // Run validation with resolved overrides
    const validationEngine = new ValidationEngine();
    const context = { tokenRegistry, usageRegistry, config };
    const violations = await validationEngine.validate(context);

    spinner.succeed('Analysis diagnostics completed.');

    const unusedCount = violations.filter((v) => v.ruleName === 'Unused Token').length;
    const duplicateCount = violations.filter((v) => v.ruleName === 'Duplicate Token Value').length;
    const hardcodedCount = violations.filter((v) => v.ruleName.startsWith('Hardcoded')).length;
    const healthScore = Math.max(0, Math.min(100, Math.round(100 - (hardcodedCount * 2) - (unusedCount * 0.5))));

    if (!options.silent) {
      console.log('\n' + chalk.bold.cyan('=== VALIDATION SUMMARY ==='));
      console.log(`Files Scanned:     ${scanResult.files.length}`);
      console.log(`Unused Tokens:     ${chalk.yellow(unusedCount)}`);
      console.log(`Duplicate Values:  ${chalk.blue(duplicateCount)}`);
      console.log(`Hardcoded Styles:  ${chalk.red(hardcodedCount)}`);
      console.log(`Health Score:      ${healthScore >= 90 ? chalk.green(`${healthScore}%`) : healthScore >= 70 ? chalk.yellow(`${healthScore}%`) : chalk.red(`${healthScore}%`)}`);
      console.log(chalk.bold.cyan('==========================') + '\n');
    }

    // Save run snapshot in history
    try {
      await HistoryService.saveSnapshot(targetDir, {
        summary: {
          totalTokens: tokenRegistry.size,
          usedTokens: tokenRegistry.size - unusedCount,
          unusedTokens: unusedCount,
          violationsCount: violations.length,
          healthScore,
          filesScanned: scanResult.files.length,
        },
        violations: violations.map(v => ({
          ruleId: v.ruleName,
          filePath: v.filePath || '',
          line: v.line || 0,
          message: v.message,
        })),
      });
    } catch {
      // Ignored
    }

    // Export if options set
    if (options.export) {
      const formats = options.export.split(',').map((f: string) => f.trim().toLowerCase());
      const rawOutDir = options.output || config.report?.output || config.outputDir || './reports';
      const outDir = path.isAbsolute(rawOutDir) ? rawOutDir : path.resolve(targetDir, rawOutDir);
      
      const builder = new ReportBuilder();
      let payload = builder.build(tokenRegistry, usageRegistry, violations, targetDir, Date.now() - startTime);
      payload = builder.patchFilesScanned(payload, scanResult.files.length);
      
      const manager = new ReportManager();
      await manager.export(payload, { formats, outputDir: outDir, targetDirectory: targetDir });
      if (!options.silent) {
        console.log(chalk.green(`✓ Exported reports to: ${outDir}`));
      }
    }

    // Dashboard option
    if (options.dashboard) {
      if (!options.silent) {
        console.log(chalk.cyan('Launching dashboard visual panel...'));
      }
      
      launchDashboardServer(targetDir);

      // Keep open
      await new Promise(() => {});
    }

    if (violations.length > 0) {
      process.exit(3);
    }
    process.exit(0);
  } catch (err: unknown) {
    spinner.fail('Analysis execution failed.');
    logger.error('Fatal CLI Error', err as Error);
    process.exit(2);
  }
}

/**
 * init command
 */
export async function cmdInit(projectPath: string) {
  const targetDir = path.resolve(projectPath);
  const configPath = path.resolve(targetDir, 'token-analyzer.config.json');
  const reportsDir = path.resolve(targetDir, 'reports');

  console.log(chalk.blue('Scaffolding Design Token Analyzer configuration...'));

  if (existsSync(configPath)) {
    console.log(chalk.yellow(`Configuration file already exists at: ${configPath}`));
  } else {
    const defaultConfig = {
      project: {
        include: ['**/*.ts', '**/*.tsx', '**/*.js', '**/*.jsx', '**/*.css', '**/*.scss', '**/*.json'],
        exclude: ['dist', 'node_modules', 'coverage', '.next', '.git', 'out', 'build']
      },
      rules: {
        'unused-token': { enabled: true, severity: 'warning' },
        'duplicate-token': { enabled: true, severity: 'info' },
        'hardcoded-color': { enabled: true, severity: 'error', ignoreCssVariables: true },
        'hardcoded-spacing': { enabled: true, severity: 'warning' },
        'hardcoded-radius': { enabled: true, severity: 'warning' },
        'hardcoded-typography': { enabled: true, severity: 'warning' }
      },
      report: {
        formats: ['json', 'html', 'md', 'csv'],
        output: './reports'
      },
      tokenPrefixes: ['bg', 'text', 'border', 'p', 'm', 'rounded']
    };
    await fs.writeFile(configPath, JSON.stringify(defaultConfig, null, 2), 'utf-8');
    console.log(chalk.green(`✓ Created configuration: ${configPath}`));
  }

  // Create reports folder
  try {
    await fs.mkdir(reportsDir, { recursive: true });
    console.log(chalk.green(`✓ Created reports directory: ${reportsDir}`));
  } catch {
    // Ignore error
  }

  console.log(chalk.bold.green('\nScaffolding completed successfully!'));
  console.log('To run diagnostics:');
  console.log(chalk.cyan('  token-analyzer analyze .'));
}

/**
 * doctor command
 */
export async function cmdDoctor(projectPath: string) {
  const targetDir = path.resolve(projectPath);
  console.log(chalk.bold.blue('\n=== Design Token Analyzer Diagnostics ===\n'));

  // 1. Check Node.js
  const nodeVer = process.version;
  const major = parseInt(nodeVer.replace('v', '').split('.')[0], 10);
  if (major >= 18) {
    console.log(`${chalk.green('✓')} Node.js Version: ${chalk.green(nodeVer)} (Compatible)`);
  } else {
    console.log(`${chalk.red('✗')} Node.js Version: ${chalk.red(nodeVer)} (Requires >= v18)`);
  }

  // 2. Read package version
  try {
    const selfPkgPath = path.resolve(__dirname, '../../../package.json');
    const selfPkg = JSON.parse(readFileSync(selfPkgPath, 'utf-8'));
    console.log(`${chalk.green('✓')} Analyzer Package Version: ${chalk.green(selfPkg.version)}`);
  } catch {
    console.log(`${chalk.yellow('!')} Analyzer Package Version: Unknown`);
  }

  // 3. Configuration Check
  const configPath = path.resolve(targetDir, 'token-analyzer.config.json');
  if (existsSync(configPath)) {
    try {
      const configData = JSON.parse(readFileSync(configPath, 'utf-8'));
      console.log(`${chalk.green('✓')} Configuration File: Found (${configPath})`);
      // Basic check
      if (configData.rules && configData.project) {
        console.log(`  ${chalk.green('✓')} Configuration Format: Valid`);
      } else {
        console.log(`  ${chalk.yellow('!')} Configuration Format: Incomplete format keys`);
      }
    } catch {
      console.log(`${chalk.red('✗')} Configuration File: Parse failed (Invalid JSON syntax)`);
    }
  } else {
    console.log(`${chalk.yellow('!')} Configuration File: Missing (Run "token-analyzer init" to scaffold)`);
  }

  // 4. Project Compatibility & Framework Detection
  const frameworks = await detectFrameworks(targetDir);
  console.log(`${chalk.green('✓')} Detected Workspace Frameworks: ${chalk.green(frameworks.join(', '))}`);

  // 5. Check CSS Tokens file exists in theme folder
  const stylesFound = existsSync(path.resolve(targetDir, 'theme/tokens.css')) ||
                      existsSync(path.resolve(targetDir, 'tokens.css')) ||
                      existsSync(path.resolve(targetDir, 'src/tokens.css'));
  if (stylesFound) {
    console.log(`${chalk.green('✓')} Design Tokens Registry source file: Discovered`);
  } else {
    console.log(`${chalk.yellow('!')} Design Tokens Registry source: Fallback token settings will be applied.`);
  }

  console.log(chalk.bold.blue('\n=========================================\n'));
}

async function detectFrameworks(targetDir: string) {
  const frameworks: string[] = [];
  try {
    const pkgPath = path.resolve(targetDir, 'package.json');
    if (existsSync(pkgPath)) {
      const pkg = JSON.parse(readFileSync(pkgPath, 'utf-8'));
      const deps = { ...pkg.dependencies, ...pkg.devDependencies };

      if (deps['next']) frameworks.push('Next.js');
      if (deps['react-native']) frameworks.push('React Native');
      else if (deps['react']) frameworks.push('React');
      if (deps['vue']) frameworks.push('Vue');
      if (deps['@angular/core']) frameworks.push('Angular');
      if (deps['vite']) frameworks.push('Vite');
      if (pkg.workspaces || existsSync(path.resolve(targetDir, 'pnpm-workspace.yaml'))) {
        frameworks.push('Monorepo');
      }
    }
  } catch {
    // Ignore
  }
  return frameworks.length > 0 ? frameworks : ['Standard Web Frontend'];
}

/**
 * config command
 */
export async function cmdConfig(projectPath: string, action: string, key?: string, value?: string) {
  const targetDir = path.resolve(projectPath);
  const configPath = path.resolve(targetDir, 'token-analyzer.config.json');

  if (action === 'reset') {
    if (existsSync(configPath)) {
      await fs.unlink(configPath);
    }
    await cmdInit(projectPath);
    return;
  }

  if (action === 'view') {
    if (!existsSync(configPath)) {
      console.log(chalk.red(`Configuration file not found. Run "token-analyzer init" first.`));
      process.exit(2);
    }
    const content = readFileSync(configPath, 'utf-8');
    console.log(chalk.bold.blue('\n--- Resolved Configuration ---'));
    console.log(content);
    return;
  }

  if (action === 'validate') {
    if (!existsSync(configPath)) {
      console.log(chalk.red(`Configuration file not found at: ${configPath}`));
      process.exit(2);
    }
    try {
      await loadConfig(configPath);
      console.log(chalk.green('✓ Configuration schema is valid.'));
    } catch (e: any) {
      console.log(chalk.red('✗ Configuration validation failed:'), e.message);
      process.exit(2);
    }
    return;
  }

  if (action === 'edit') {
    if (!key || !value) {
      console.log(chalk.red('Invalid arguments. Usage: token-analyzer config edit <key> <value>'));
      process.exit(2);
    }

    if (!existsSync(configPath)) {
      console.log(chalk.red('Configuration file not found. Run "token-analyzer init" first.'));
      process.exit(2);
    }

    try {
      const config = JSON.parse(readFileSync(configPath, 'utf-8'));
      
      // Simple nested key resolver (e.g. "report.output")
      const keys = key.split('.');
      let current = config;
      for (let i = 0; i < keys.length - 1; i++) {
        if (!current[keys[i]]) {
          current[keys[i]] = {};
        }
        current = current[keys[i]];
      }

      // Convert value format if it matches boolean or number
      let resolvedValue: any = value;
      if (value.toLowerCase() === 'true') resolvedValue = true;
      else if (value.toLowerCase() === 'false') resolvedValue = false;
      else if (!isNaN(Number(value))) resolvedValue = Number(value);

      current[keys[keys.length - 1]] = resolvedValue;

      writeFileSync(configPath, JSON.stringify(config, null, 2), 'utf-8');
      console.log(chalk.green(`✓ Set key "${key}" to: ${resolvedValue}`));
    } catch (e: any) {
      console.log(chalk.red('Failed to edit configuration:'), e.message);
      process.exit(2);
    }
  }
}

/**
 * history command
 */
export async function cmdHistory(projectPath: string, action: string, snap1?: string, snap2?: string) {
  const targetDir = path.resolve(projectPath);

  if (action === 'reset') {
    HistoryService.resetHistory(targetDir);
    return;
  }

  const snapshots = HistoryService.getSnapshots(targetDir);

  if (snapshots.length === 0) {
    console.log(chalk.yellow('No analysis history snapshots found. Run "token-analyzer analyze" to build history.'));
    return;
  }

  if (action === 'compare') {
    let s1 = snap1;
    let s2 = snap2;
    if (!s1 && snapshots.length >= 2) {
      s1 = String(snapshots[snapshots.length - 2].timestamp);
      s2 = String(snapshots[snapshots.length - 1].timestamp);
    }

    if (!s1 || !s2) {
      console.log(chalk.red('Compare requires two snapshot timestamps. Please make sure at least two historical snapshots exist.'));
      return;
    }

    const snapA = snapshots.find(s => String(s.timestamp) === s1);
    const snapB = snapshots.find(s => String(s.timestamp) === s2);

    if (!snapA || !snapB) {
      console.log(chalk.red('Could not locate one or both snapshots. Available:'), snapshots.map(s => s.timestamp));
      return;
    }

    console.log(chalk.bold.blue(`\n=== Comparison: Snapshot A vs Snapshot B ===`));
    console.log(`Snapshot A: ${new Date(snapA.timestamp).toLocaleString()}`);
    console.log(`Snapshot B: ${new Date(snapB.timestamp).toLocaleString()}\n`);

    const compareStat = (label: string, valA: number, valB: number) => {
      const diff = valB - valA;
      const diffText = diff === 0 ? '(=)' : diff > 0 ? chalk.red(`(+${diff})`) : chalk.green(`(${diff})`);
      console.log(`${label.padEnd(20)}: ${valA.toString().padEnd(6)} -> ${valB.toString().padEnd(6)} ${diffText}`);
    };

    compareStat('Total Tokens', snapA.summary.totalTokens, snapB.summary.totalTokens);
    compareStat('Used Tokens', snapA.summary.usedTokens, snapB.summary.usedTokens);
    compareStat('Unused Tokens', snapA.summary.unusedTokens, snapB.summary.unusedTokens);
    compareStat('Violations Count', snapA.summary.violationsCount, snapB.summary.violationsCount);

    const scoreDiff = snapB.summary.healthScore - snapA.summary.healthScore;
    const scoreDiffText = scoreDiff === 0 ? '' : scoreDiff > 0 ? chalk.green(` (+${scoreDiff}%)`) : chalk.red(` (${scoreDiff}%)`);
    console.log(`Health Score        : ${snapA.summary.healthScore}% -> ${snapB.summary.healthScore}%${scoreDiffText}`);
    console.log(chalk.bold.blue('===========================================\n'));
    return;
  }

  // Default: view trend list
  console.log(chalk.bold.blue('\n=== Design Token Analyzer History Trend ===\n'));
  console.log(`${'Date & Time'.padEnd(25)} | ${'Files'.padEnd(6)} | ${'Tokens'.padEnd(8)} | ${'Violations'.padEnd(10)} | ${'Health Score'}`);
  console.log('-'.repeat(68));

  snapshots.forEach((snap) => {
    const dateText = new Date(snap.timestamp).toLocaleString();
    const score = snap.summary.healthScore;
    const scoreColor = score >= 90 ? chalk.green : score >= 70 ? chalk.yellow : chalk.red;
    
    console.log(
      `${dateText.padEnd(25)} | ` +
      `${snap.summary.filesScanned.toString().padEnd(6)} | ` +
      `${snap.summary.totalTokens.toString().padEnd(8)} | ` +
      `${snap.summary.violationsCount.toString().padEnd(10)} | ` +
      `${scoreColor(`${score}%`)}`
    );
  });
  console.log(chalk.bold.blue('\n============================================\n'));
}

/**
 * plugins command
 */
export async function cmdPlugins(projectPath: string, action: string, pluginName?: string) {
  const targetDir = path.resolve(projectPath);

  if (action === 'list') {
    const list = PluginsService.getInstalledPlugins(targetDir);
    console.log(chalk.bold.blue('\n=== Installed Plugins list ===\n'));
    list.forEach((p) => {
      const statusText = p.enabled ? chalk.green('[Enabled]') : chalk.yellow('[Disabled]');
      console.log(`${chalk.bold(p.name)}@${p.version} ${statusText}`);
      console.log(`  Description: ${p.description}`);
      console.log(`  Rules:       ${p.rules.join(', ')}`);
      console.log('');
    });
    console.log(chalk.bold.blue('==============================\n'));
    return;
  }

  if (action === 'enable' || action === 'disable') {
    if (!pluginName) {
      console.log(chalk.red('Invalid arguments. Specify plugin name: token-analyzer plugins enable <plugin-name>'));
      process.exit(2);
    }
    const success = PluginsService.togglePlugin(targetDir, pluginName, action === 'enable');
    if (!success) {
      process.exit(2);
    }
    return;
  }

  if (action === 'info') {
    if (!pluginName) {
      console.log(chalk.red('Specify plugin name: token-analyzer plugins info <plugin-name>'));
      process.exit(2);
    }
    const list = PluginsService.getInstalledPlugins(targetDir);
    const item = list.find(p => p.name === pluginName);
    if (!item) {
      console.log(chalk.red(`Plugin "${pluginName}" not found.`));
      process.exit(2);
    }
    console.log(chalk.bold.blue(`\n=== Plugin Info: ${item.name} ===`));
    console.log(`Version:     ${item.version}`);
    console.log(`Description: ${item.description}`);
    console.log(`Rules Exposed:`);
    item.rules.forEach(r => console.log(`  - ${r}`));
    console.log(chalk.bold.blue('=================================\n'));
  }
}

export { runAnalysis };
