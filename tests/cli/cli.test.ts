import { describe, it, expect, beforeEach } from 'vitest';
import path from 'path';
import fs from 'fs/promises';
import { existsSync } from 'fs';
import { fileURLToPath } from 'url';
import { loadConfig } from '../../src/cli/config-loader.js';
import { formatCsv } from '../../src/cli/formatters/csv.js';
import { formatHtml } from '../../src/cli/formatters/html.js';
import { runAnalysis, cmdInit, cmdDoctor, cmdConfig } from '../../src/cli/commands/index.js';
import { HistoryService } from '../../src/cli/services/history.service.js';
import { PluginsService } from '../../src/cli/services/plugins.service.js';

const __dirname = fileURLToPath(new URL('.', import.meta.url));

describe('CLI Framework & Utilities', () => {
  const sampleProjectPath = path.resolve(__dirname, '../../sample-project');

  it('should load default configuration settings if config file missing', async () => {
    const config = await loadConfig('nonexistent-config.json');
    
    expect(config.ignoredFolders).toContain('node_modules');
    expect(config.ignoredFolders).toContain('.git');
    expect(config.rules['unused-token'].enabled).toBe(true);
    expect(config.tokenPrefixes).toContain('bg');
  });

  it('should run scanner and parse workspace files successfully via runAnalysis orchestrator', async () => {
    const { scanResult, tokenRegistry, usageRegistry } = await runAnalysis(sampleProjectPath);
    
    expect(scanResult.files.length).toBeGreaterThan(0);
    expect(tokenRegistry.size).toBeGreaterThan(0);
    expect(usageRegistry).toBeDefined();
  });

  it('should compile list details in CSV formatted string', () => {
    const reportData = {
      summary: { totalViolations: 2, unusedTokens: 1 },
      violations: [
        {
          ruleName: 'Hardcoded Color',
          severity: 'error',
          component: 'Button',
          filePath: 'Button.tsx',
          line: 4,
          column: 4,
          message: 'Hardcoded color #464646 used',
          currentValue: '#464646',
          suggestion: 'Use bg-4'
        }
      ],
      unusedTokens: [
        {
          category: 'color',
          message: 'Token bg-9 is never used',
          currentValue: '#232323',
          filePath: 'tokens.css',
          line: 1
        }
      ]
    };

    const csv = formatCsv(reportData);
    expect(csv).toContain('Hardcoded Violation');
    expect(csv).toContain('Hardcoded Color');
    expect(csv).toContain('Unused Token');
  });

  it('should generate diagnostics view in HTML formatted string', () => {
    const reportData = {
      summary: {
        totalViolations: 1,
        unusedTokens: 1,
        duplicateValues: 1,
        filesScanned: 2,
        componentsScanned: 1,
        totalTokens: 4,
        usedTokens: 2
      },
      violations: [
        {
          ruleName: 'Hardcoded Color',
          severity: 'error',
          component: 'Button',
          filePath: 'Button.tsx',
          line: 4,
          column: 4,
          message: 'Hardcoded color #464646 used',
          currentValue: '#464646',
          suggestion: 'Use bg-4'
        }
      ],
      unusedTokens: [
        {
          category: 'color',
          message: 'Token bg-9 is never used',
          currentValue: '#232323',
          filePath: 'tokens.css',
          line: 1
        }
      ],
      duplicateValues: [
        {
          value: '#0066FF',
          tokens: ['primary', 'brand-blue']
        }
      ]
    };

    const html = formatHtml(reportData);
    expect(html).toContain('Design Token Compliance Diagnostics');
    expect(html).toContain('98%');
    expect(html).toContain('Hardcoded Color');
  });
  describe('HistoryService', () => {
    const testProj = path.resolve(__dirname, '../../temp-history-test');

    beforeEach(async () => {
      await fs.mkdir(testProj, { recursive: true }).catch(() => {});
    });

    it('should save analysis snapshots and read them chronologically', async () => {
      const snap = {
        summary: {
          totalTokens: 10,
          usedTokens: 8,
          unusedTokens: 2,
          violationsCount: 3,
          healthScore: 85,
          filesScanned: 5,
        },
        violations: [],
      };

      const path1 = await HistoryService.saveSnapshot(testProj, snap);
      expect(path1).toBeDefined();

      const snapshots = HistoryService.getSnapshots(testProj);
      expect(snapshots.length).toBe(1);
      expect(snapshots[0].summary.healthScore).toBe(85);

      HistoryService.resetHistory(testProj);
      expect(HistoryService.getSnapshots(testProj).length).toBe(0);
      await fs.rm(testProj, { recursive: true, force: true }).catch(() => {});
    });
  });

  describe('PluginsService', () => {
    const testProj = path.resolve(__dirname, '../../temp-plugins-test');

    beforeEach(async () => {
      await fs.mkdir(testProj, { recursive: true }).catch(() => {});
    });

    it('should fall back to default plugins if none are installed in node_modules', () => {
      const plugins = PluginsService.getInstalledPlugins(testProj);
      expect(plugins.length).toBeGreaterThan(0);
      expect(plugins[0].name).toContain('tailwind');
    });

    it('should enable and disable plugins in config files', async () => {
      const configPath = path.resolve(testProj, 'token-analyzer.config.json');
      await fs.writeFile(configPath, '{}', 'utf-8');

      const success = PluginsService.togglePlugin(testProj, 'token-analyzer-plugin-tailwind', true);
      expect(success).toBe(true);

      const plugins = PluginsService.getInstalledPlugins(testProj);
      const tailwindPlugin = plugins.find(p => p.name === 'token-analyzer-plugin-tailwind');
      expect(tailwindPlugin?.enabled).toBe(true);

      await fs.rm(testProj, { recursive: true, force: true }).catch(() => {});
    });
  });

  describe('Additional CLI Commands Integration', () => {
    const testProj = path.resolve(__dirname, '../../temp-commands-test');

    beforeEach(async () => {
      await fs.mkdir(testProj, { recursive: true }).catch(() => {});
    });

    it('should initialize local configurations in project directories', async () => {
      const configPath = path.resolve(testProj, 'token-analyzer.config.json');
      await cmdInit(testProj);
      
      expect(existsSync(configPath)).toBe(true);
      const content = JSON.parse(await fs.readFile(configPath, 'utf-8'));
      expect(content.tokenPrefixes).toContain('bg');
      await fs.rm(testProj, { recursive: true, force: true }).catch(() => {});
    });

    it('should validate and execute config modifications via cmdConfig edit', async () => {
      await cmdInit(testProj);
      await cmdConfig(testProj, 'edit', 'report.output', './custom-reports');
      
      const configPath = path.resolve(testProj, 'token-analyzer.config.json');
      const content = JSON.parse(await fs.readFile(configPath, 'utf-8'));
      expect(content.report.output).toBe('./custom-reports');
      await fs.rm(testProj, { recursive: true, force: true }).catch(() => {});
    });

    it('should check node and configuration integrity via cmdDoctor', async () => {
      // Execute cmdDoctor and verify it does not throw
      await expect(cmdDoctor(testProj)).resolves.not.toThrow();
      await fs.rm(testProj, { recursive: true, force: true }).catch(() => {});
    });
  });
});

