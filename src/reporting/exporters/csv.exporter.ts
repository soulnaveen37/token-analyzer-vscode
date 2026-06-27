import fs from 'fs/promises';
import path from 'path';
import { IReportExporter, ReportPayload } from '../types.js';

/**
 * CsvExporter
 *
 * Generates FIVE separate CSV files, each scoped to a specific data domain.
 * CSV is the lingua franca of business and QA teams — it opens in Excel/Sheets
 * with zero configuration and enables pivot tables, filtering, and charting
 * without any code.
 *
 * Files produced:
 *   summary.csv       — one-row executive snapshot
 *   tokens.csv        — all registered design tokens
 *   validation.csv    — all violations (hardcoded values + unused tokens)
 *   components.csv    — per-component token usage
 *   usages.csv        — individual line-level token references
 */
export class CsvExporter implements IReportExporter {
  readonly format = 'csv';

  async export(payload: ReportPayload, outputDir: string): Promise<string[]> {
    await fs.mkdir(outputDir, { recursive: true });
    const created: string[] = [];

    // ── 1. summary.csv ──────────────────────────────────────────────────────
    const summaryPath = path.join(outputDir, 'summary.csv');
    await fs.writeFile(summaryPath, this.buildSummaryCsv(payload), 'utf-8');
    created.push(summaryPath);

    // ── 2. tokens.csv ───────────────────────────────────────────────────────
    const tokensPath = path.join(outputDir, 'tokens.csv');
    await fs.writeFile(tokensPath, this.buildTokensCsv(payload), 'utf-8');
    created.push(tokensPath);

    // ── 3. validation.csv ───────────────────────────────────────────────────
    const validationPath = path.join(outputDir, 'validation.csv');
    await fs.writeFile(validationPath, this.buildValidationCsv(payload), 'utf-8');
    created.push(validationPath);

    // ── 4. components.csv ───────────────────────────────────────────────────
    const componentsPath = path.join(outputDir, 'components.csv');
    await fs.writeFile(componentsPath, this.buildComponentsCsv(payload), 'utf-8');
    created.push(componentsPath);

    // ── 5. usages.csv ───────────────────────────────────────────────────────
    const usagesPath = path.join(outputDir, 'usages.csv');
    await fs.writeFile(usagesPath, this.buildUsagesCsv(payload), 'utf-8');
    created.push(usagesPath);

    return created;
  }

  // ── Helpers ───────────────────────────────────────────────────────────────

  private esc(val: unknown): string {
    if (val === null || val === undefined) return '""';
    return `"${String(val).replace(/"/g, '""')}"`;
  }

  private rows(headers: string[], data: string[][]): string {
    const lines = [headers.map(this.esc).join(',')];
    data.forEach((row) => lines.push(row.map(this.esc).join(',')));
    return lines.join('\n');
  }

  private buildSummaryCsv(p: ReportPayload): string {
    const s = p.summary;
    return this.rows(
      ['Metric', 'Value'],
      [
        ['Generated At', p.metadata.generatedAt],
        ['Target Directory', p.metadata.targetDirectory],
        ['Health Score', `${s.healthScore}%`],
        ['Files Scanned', String(s.filesScanned)],
        ['Total Tokens', String(s.totalTokens)],
        ['Used Tokens', String(s.usedTokens)],
        ['Unused Tokens', String(s.unusedTokens)],
        ['Duplicate Values', String(s.duplicateValues)],
        ['Hardcoded Colors', String(s.hardcodedColors)],
        ['Hardcoded Spacing', String(s.hardcodedSpacing)],
        ['Hardcoded Radius', String(s.hardcodedRadius)],
        ['Hardcoded Typography', String(s.hardcodedTypography)],
        ['Total Violations', String(s.totalViolations)],
        ['Components Scanned', String(s.componentsScanned)],
      ],
    );
  }

  private buildTokensCsv(p: ReportPayload): string {
    return this.rows(
      ['Name', 'Value', 'Category', 'Source File', 'Line', 'Column', 'Token Type', 'Original Declaration'],
      p.tokens.map((t) => [
        t.name,
        t.value,
        t.category,
        t.sourceFile,
        String(t.lineNumber),
        String(t.columnNumber),
        t.tokenType,
        t.originalDeclaration,
      ]),
    );
  }

  private buildValidationCsv(p: ReportPayload): string {
    return this.rows(
      ['Rule Name', 'Severity', 'Category', 'Component', 'File', 'Line', 'Column', 'Current Value', 'Message', 'Suggestion'],
      p.allValidationResults.map((v) => [
        v.ruleName,
        v.severity,
        v.category,
        v.component ?? '',
        v.filePath ? path.basename(v.filePath) : '',
        String(v.line ?? ''),
        String(v.column ?? ''),
        v.currentValue ?? '',
        v.message,
        v.suggestion ?? '',
      ]),
    );
  }

  private buildComponentsCsv(p: ReportPayload): string {
    return this.rows(
      ['Component Name', 'File', 'Tokens Used', 'Usage Count'],
      p.components.map((c) => [
        c.componentName,
        c.filePath ?? '',
        c.tokens.join(' | '),
        String(c.usageCount),
      ]),
    );
  }

  private buildUsagesCsv(p: ReportPayload): string {
    return this.rows(
      ['Token Name', 'Component', 'File', 'Line', 'Column', 'Property', 'Usage Type', 'Source'],
      p.usages.map((u) => [
        u.tokenName,
        u.component,
        u.filePath,
        String(u.line),
        String(u.column),
        u.property,
        u.usageType,
        u.source,
      ]),
    );
  }
}
