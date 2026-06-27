import fs from 'fs/promises';
import path from 'path';
import { fileURLToPath } from 'url';
import { CssParser } from './parser/css-parser.js';
import { TokenRegistry } from './registry/token-registry.js';
import { ScannerService } from './scanner/scanner.service.js';
import { AnalyzerService } from './analyzer/analyzer.service.js';
import { ValidationEngine } from './validation/validation-engine.js';
import { logger } from './shared/utils/logger.js';

export async function main(): Promise<void> {
  logger.info('Initializing Design Token Analyzer...');

  const tokenRegistry = new TokenRegistry();
  const tokenParser = new CssParser();
  const scanner = new ScannerService();
  const analyzer = new AnalyzerService();

  const __dirname = fileURLToPath(new URL('.', import.meta.url));
  const fallbackTokensPath = path.resolve(__dirname, '../tokens.css');
  
  // Parse command line arguments
  const args = process.argv.slice(2);
  const isValidateMode = args.includes('--validate');
  const nonFlagArgs = args.filter((a) => !a.startsWith('--'));
  const targetDir = nonFlagArgs[0] ? path.resolve(nonFlagArgs[0]) : path.resolve(__dirname, '../sample-project');

  try {
    // 1. Scan target directory
    const scanResult = await scanner.scan({
      workspaceRoot: targetDir,
    });

    const filePaths = scanResult.files.map((f) => f.absolutePath);

    // 2. Load token definitions from target CSS files
    const cssFiles = scanResult.files.filter(f => f.extension === '.css' || f.extension === '.scss');
    
    if (cssFiles.length > 0) {
      logger.info(`Discovered ${cssFiles.length} styling definition files. Parsing variables...`);
      for (const cssFile of cssFiles) {
        try {
          const content = await fs.readFile(cssFile.absolutePath, 'utf-8');
          const tokens = await tokenParser.parse(cssFile.absolutePath, content);
          tokens.forEach((t) => {
            try {
              tokenRegistry.register(t);
            } catch {
              // Ignore duplicates
            }
          });
        } catch (err: unknown) {
          logger.warn(`Could not parse tokens from ${cssFile.relativePath}: ${(err as Error).message}`);
        }
      }
    }

    // Fallback if no tokens loaded
    if (tokenRegistry.size === 0) {
      try {
        logger.info(`No styling definition files found in target. Loading fallback definitions from: ${fallbackTokensPath}`);
        const tokenCssContent = await fs.readFile(fallbackTokensPath, 'utf-8');
        const parsedTokens = await tokenParser.parse(fallbackTokensPath, tokenCssContent);
        parsedTokens.forEach((t) => tokenRegistry.register(t));
      } catch {
        // Fallback file not present
      }
    }

    logger.info(`Total Design Tokens Registered: ${tokenRegistry.size}`);

    // 3. Analyze usages and raw violations
    logger.info(`Analyzing usages across discovered source files...`);
    const usageRegistry = await analyzer.analyze(filePaths, tokenRegistry);

    // 4. Always run the validation engine to generate the complete dataset for report.json
    const validationEngine = new ValidationEngine();
    const validationContext = {
      tokenRegistry,
      usageRegistry,
    };
    const violations = await validationEngine.validate(validationContext);

    if (isValidateMode) {
      // Print Validation Report to console
      logger.info('\n================ VALIDATION REPORT ================');
      
      const unusedCount = violations.filter(v => v.ruleName === 'Unused Token').length;
      const duplicateCount = violations.filter(v => v.ruleName === 'Duplicate Token Value').length;
      const colorCount = violations.filter(v => v.ruleName === 'Hardcoded Color').length;
      const spacingCount = violations.filter(v => v.ruleName === 'Hardcoded Spacing').length;
      const radiusCount = violations.filter(v => v.ruleName === 'Hardcoded Radius').length;
      const typographyCount = violations.filter(v => v.ruleName === 'Hardcoded Typography').length;

      logger.info('\n--- Validation Summary ---');
      logger.info(`Unused Tokens:        ${unusedCount}`);
      logger.info(`Duplicate Values:     ${duplicateCount}`);
      logger.info(`Hardcoded Colors:     ${colorCount}`);
      logger.info(`Hardcoded Spacing:    ${spacingCount}`);
      logger.info(`Hardcoded Radius:     ${radiusCount}`);
      logger.info(`Hardcoded Typography: ${typographyCount}`);
      logger.info(`-------------------------`);
      logger.info(`Total Violations:     ${violations.length}`);

      if (violations.length > 0) {
        logger.info('\n--- Violation Details ---');
        violations.forEach((v) => {
          const location = v.filePath ? `${path.basename(v.filePath)}:${v.line ?? 0}:${v.column ?? 0}` : 'Unknown';
          const comp = v.component ? `<${v.component}>` : 'Global';
          
          logger.warn(`Rule: [${v.ruleName}] (${v.severity.toUpperCase()})`);
          logger.warn(`  File:        ${location} (${comp})`);
          logger.warn(`  Value:       "${v.currentValue ?? ''}"`);
          if (v.expectedToken) {
            logger.warn(`  Suggested:   Use token "${v.expectedToken}" (Suggestion: "${v.suggestion ?? ''}")`);
          } else {
            logger.warn(`  Suggestion:  ${v.suggestion ?? 'No suggestions'}`);
          }
          logger.warn(`  Message:     ${v.message}\n`);
        });
      }
      logger.info('===================================================');

    } else {
      // Print default standard scan report to console
      logger.info('\n--- ANALYSIS RESULTS ---');
      logger.info(`Found Tokens: ${tokenRegistry.size}`);
      
      const tokenReports = usageRegistry.getTokenReports();
      logger.info(`Used Tokens: ${tokenReports.length}`);

      tokenReports.forEach((report) => {
        logger.info(`\nToken: "${report.tokenName}"`);
        logger.info(`  Used In Components: ${report.components.join(', ')}`);
        logger.info(`  Used In Files: ${report.files.map((f) => path.basename(f)).join(', ')}`);
        logger.info(`  Usage Count: ${report.usageCount}`);
      });

      logger.info('\n--- COMPONENT-BASED USAGES ---');
      const componentReports = usageRegistry.getComponentReports();
      componentReports.forEach((report) => {
        logger.info(`Component: "${report.componentName}"`);
        logger.info(`  Tokens Used: ${report.tokens.join(', ')}`);
        logger.info(`  Usage Count: ${report.usageCount}`);
      });
    }

    // 5. Serialize and write the complete report.json
    const tokenReports = usageRegistry.getTokenReports();
    const componentReports = usageRegistry.getComponentReports();
    
    const reportData = {
      timestamp: new Date().toISOString(),
      targetDirectory: targetDir,
      summary: {
        totalTokens: tokenRegistry.size,
        usedTokens: tokenReports.length,
        unusedTokens: violations.filter(v => v.ruleName === 'Unused Token').length,
        duplicateValues: tokenRegistry.getDuplicateValues().length,
        hardcodedColors: violations.filter(v => v.ruleName === 'Hardcoded Color').length,
        hardcodedSpacing: violations.filter(v => v.ruleName === 'Hardcoded Spacing').length,
        hardcodedRadius: violations.filter(v => v.ruleName === 'Hardcoded Radius').length,
        hardcodedTypography: violations.filter(v => v.ruleName === 'Hardcoded Typography').length,
        filesScanned: scanResult.files.length,
        componentsScanned: componentReports.length,
        totalViolations: violations.length
      },
      tokens: tokenRegistry.getAll(),
      usages: usageRegistry.getAll(),
      violations: violations.filter(v => v.ruleName.startsWith('Hardcoded')),
      unusedTokens: violations.filter(v => v.ruleName === 'Unused Token'),
      duplicateValues: tokenRegistry.getDuplicateValues()
    };

    const reportPath = path.resolve(__dirname, '../report.json');
    await fs.writeFile(reportPath, JSON.stringify(reportData, null, 2), 'utf-8');
    logger.info(`Saved database analyzer report to: ${reportPath}`);

    try {
      const dashboardReportPath = path.resolve(__dirname, '../dashboard/src/report.json');
      await fs.writeFile(dashboardReportPath, JSON.stringify(reportData, null, 2), 'utf-8');
      logger.info(`Saved dashboard report cache copy to: ${dashboardReportPath}`);
    } catch {
      // Ignore if dashboard folder does not exist
    }

  } catch (err: unknown) {
    logger.error('Analysis execution failed', err as Error);
  }
}

// Execute main if run directly
const entryPath = fileURLToPath(import.meta.url).replace(/\\/g, '/');
const execPath = process.argv[1] ? process.argv[1].replace(/\\/g, '/') : '';

if (entryPath === execPath) {
  main().catch((err) => {
    logger.error('Unhandled runtime exception', err as Error);
  });
}
