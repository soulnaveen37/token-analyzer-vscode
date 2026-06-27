import { describe, it, expect, beforeEach } from 'vitest';
import path from 'path';
import { fileURLToPath } from 'url';
import { TokenRegistry } from '../../src/registry/token-registry.js';
import { UsageRegistry } from '../../src/analyzer/usage-registry.js';
import { ValidationResult } from '../../src/validation/types.js';
import { ReportBuilder } from '../../src/reporting/report-builder.js';
import { ReportManager } from '../../src/reporting/report-manager.js';
import { JsonExporter } from '../../src/reporting/exporters/json.exporter.js';
import { CsvExporter } from '../../src/reporting/exporters/csv.exporter.js';
import { HtmlExporter } from '../../src/reporting/exporters/html.exporter.js';
import { MarkdownExporter } from '../../src/reporting/exporters/markdown.exporter.js';
import { REPORT_SCHEMA_VERSION } from '../../src/reporting/types.js';
import fs from 'fs/promises';
import os from 'os';

const __dirname = fileURLToPath(new URL('.', import.meta.url));

/**
 * Helper: build a minimal populated ReportPayload for testing.
 */
function buildTestPayload() {
  const registry = new TokenRegistry();
  registry.register({
    name: 'primary',
    value: '#0066FF',
    category: 'color',
    sourceFile: '/tokens.css',
    lineNumber: 1,
    columnNumber: 1,
    tokenType: 'css',
    originalDeclaration: '--primary: #0066FF',
  });
  registry.register({
    name: 'spacing-4',
    value: '1rem',
    category: 'spacing',
    sourceFile: '/tokens.css',
    lineNumber: 2,
    columnNumber: 1,
    tokenType: 'css',
    originalDeclaration: '--spacing-4: 1rem',
  });

  const usageRegistry = new UsageRegistry();
  usageRegistry.register({
    tokenName: 'primary',
    filePath: '/Button.tsx',
    line: 10,
    column: 3,
    component: 'Button',
    property: 'color',
    usageType: 'css',
    source: 'color: var(--primary)',
  });
  usageRegistry.registerViolation({
    component: 'Card',
    filePath: '/Card.tsx',
    line: 5,
    column: 8,
    property: 'color',
    value: '#ff0000',
    source: 'color: #ff0000',
    violationType: 'inline-style'
  });

  const violations: ValidationResult[] = [
    {
      ruleName: 'Hardcoded Color',
      severity: 'error',
      category: 'color',
      message: 'Hardcoded color #ff0000 detected',
      currentValue: '#ff0000',
      filePath: '/Card.tsx',
      line: 5,
      column: 8,
      component: 'Card',
      suggestion: 'Use var(--primary)',
    },
    {
      ruleName: 'Unused Token',
      severity: 'warning',
      category: 'spacing',
      message: 'Token spacing-4 is never used',
      tokenName: 'spacing-4',
      suggestion: 'Remove or use this token',
    },
  ];

  const builder = new ReportBuilder();
  let payload = builder.build(registry, usageRegistry, violations, '/test-project', 42);
  payload = builder.patchFilesScanned(payload, 10);
  return payload;
}

describe('ReportBuilder', () => {
  it('should build a valid ReportPayload with correct summary stats', () => {
    const payload = buildTestPayload();

    expect(payload.metadata.schemaVersion).toBe(REPORT_SCHEMA_VERSION);
    expect(payload.metadata.targetDirectory).toBe('/test-project');
    expect(payload.metadata.durationMs).toBe(42);
    expect(payload.summary.totalTokens).toBe(2);
    expect(payload.summary.usedTokens).toBe(1);
    expect(payload.summary.unusedTokens).toBe(1);
    expect(payload.summary.hardcodedColors).toBe(1);
    expect(payload.summary.filesScanned).toBe(10);
    expect(payload.summary.healthScore).toBeGreaterThan(0);
    expect(payload.summary.healthScore).toBeLessThanOrEqual(100);
  });

  it('should correctly partition validation results into unused tokens and hardcoded violations', () => {
    const payload = buildTestPayload();

    expect(payload.unusedTokens).toHaveLength(1);
    expect(payload.unusedTokens[0].ruleName).toBe('Unused Token');
    expect(payload.hardcodedViolations).toHaveLength(1);
    expect(payload.hardcodedViolations[0].value).toBe('#ff0000');
  });
});

describe('JsonExporter', () => {
  it('should produce a valid JSON file with schema version field', async () => {
    const payload = buildTestPayload();
    const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'ta-json-'));

    const exporter = new JsonExporter();
    const files = await exporter.export(payload, tmpDir);

    expect(files).toHaveLength(1);
    expect(files[0]).toMatch(/report\.json$/);

    const content = await fs.readFile(files[0], 'utf-8');
    const parsed = JSON.parse(content);
    expect(parsed.$schema).toContain(REPORT_SCHEMA_VERSION);
    expect(parsed.summary.totalTokens).toBe(2);
  });
});

describe('CsvExporter', () => {
  it('should produce 5 CSV files with correct headers', async () => {
    const payload = buildTestPayload();
    const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'ta-csv-'));

    const exporter = new CsvExporter();
    const files = await exporter.export(payload, tmpDir);

    expect(files).toHaveLength(5);
    const fileNames = files.map((f) => path.basename(f));
    expect(fileNames).toContain('summary.csv');
    expect(fileNames).toContain('tokens.csv');
    expect(fileNames).toContain('validation.csv');
    expect(fileNames).toContain('components.csv');
    expect(fileNames).toContain('usages.csv');

    // Check that tokens.csv has header row
    const tokensCsv = await fs.readFile(files.find((f) => f.endsWith('tokens.csv'))!, 'utf-8');
    expect(tokensCsv).toContain('Name');
    expect(tokensCsv).toContain('primary');
  });
});

describe('HtmlExporter', () => {
  it('should produce a valid standalone HTML file with chart script and summary section', async () => {
    const payload = buildTestPayload();
    const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'ta-html-'));

    const exporter = new HtmlExporter();
    const files = await exporter.export(payload, tmpDir);

    expect(files).toHaveLength(1);
    expect(files[0]).toMatch(/report\.html$/);

    const html = await fs.readFile(files[0], 'utf-8');
    expect(html).toContain('Design System Compliance Report');
    expect(html).toContain('chart.js');
    expect(html).toContain('Token Coverage');
    expect(html).toContain('Health Score');
    expect(html).toContain('--primary');
  });
});

describe('MarkdownExporter', () => {
  it('should produce a Markdown file with summary table and violation sections', async () => {
    const payload = buildTestPayload();
    const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'ta-md-'));

    const exporter = new MarkdownExporter();
    const files = await exporter.export(payload, tmpDir);

    expect(files).toHaveLength(1);
    expect(files[0]).toMatch(/report\.md$/);

    const md = await fs.readFile(files[0], 'utf-8');
    expect(md).toContain('# Design System Compliance Report');
    expect(md).toContain('Health Score');
    expect(md).toContain('| Total Tokens |');
    expect(md).toContain('--primary');
    expect(md).toContain('Unused Token');
    expect(md).toContain('Hardcoded Style Violations');
  });
});

describe('ReportManager', () => {
  it('should route to all requested exporters and return all generated file paths', async () => {
    const payload = buildTestPayload();
    const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'ta-mgr-'));

    const manager = new ReportManager();
    const files = await manager.export(payload, {
      formats: ['json', 'csv', 'html', 'md'],
      outputDir: tmpDir,
      targetDirectory: '/test-project',
    });

    // json=1, csv=5, html=1, md=1 = 8 files
    expect(files.length).toBeGreaterThanOrEqual(8);

    const fileNames = files.map((f) => path.basename(f));
    expect(fileNames).toContain('report.json');
    expect(fileNames).toContain('report.html');
    expect(fileNames).toContain('report.md');
    expect(fileNames).toContain('tokens.csv');
  });

  it('should skip unknown formats and log a warning (not throw)', async () => {
    const payload = buildTestPayload();
    const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'ta-mgr2-'));

    const manager = new ReportManager();
    const files = await manager.export(payload, {
      formats: ['json', 'xml'],  // xml is unknown
      outputDir: tmpDir,
      targetDirectory: '/test-project',
    });

    // Only json should succeed
    expect(files.some((f) => f.endsWith('report.json'))).toBe(true);
    expect(files.every((f) => !f.endsWith('.xml'))).toBe(true);
  });

  it('should list all supported formats via supportedFormats getter', () => {
    const manager = new ReportManager();
    const formats = manager.supportedFormats;
    expect(formats).toContain('json');
    expect(formats).toContain('csv');
    expect(formats).toContain('html');
    expect(formats).toContain('md');
    expect(formats).toContain('pdf');
  });
});
