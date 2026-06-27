import fs from 'fs/promises';
import path from 'path';
import { IReportExporter, ReportPayload, ReportConfig } from './types.js';
import { JsonExporter } from './exporters/json.exporter.js';
import { CsvExporter } from './exporters/csv.exporter.js';
import { HtmlExporter } from './exporters/html.exporter.js';
import { MarkdownExporter } from './exporters/markdown.exporter.js';
import { PdfExporter } from './exporters/pdf.exporter.js';
import { logger } from '../shared/utils/logger.js';

/**
 * ReportManager
 *
 * Orchestrator: receives a ReportPayload and a list of requested formats,
 * selects the correct IReportExporter strategies, runs them in sequence,
 * and returns all generated file paths.
 *
 * This follows the Strategy Pattern + Registry Pattern:
 *  - Each exporter is registered by its format string key.
 *  - New formats can be added by registering a new IReportExporter.
 *  - Zero changes to existing code are required.
 */
export class ReportManager {
  private exporters: Map<string, IReportExporter> = new Map();

  constructor() {
    // Register all built-in export strategies
    this.register(new JsonExporter());
    this.register(new CsvExporter());
    this.register(new HtmlExporter());
    this.register(new MarkdownExporter());
    this.register(new PdfExporter());
  }

  /** Register a custom exporter strategy. */
  register(exporter: IReportExporter): void {
    this.exporters.set(exporter.format.toLowerCase(), exporter);
  }

  /**
   * Run the requested exporters and write output to the configured directory.
   * Returns an array of all generated file paths.
   */
  async export(payload: ReportPayload, config: ReportConfig): Promise<string[]> {
    const outputDir = path.resolve(config.outputDir);
    await fs.mkdir(outputDir, { recursive: true });

    const allCreated: string[] = [];
    const start = Date.now();

    // Normalize format list
    const formats = config.formats.map((f) => f.toLowerCase().trim());

    // PDF must come after HTML (reuses its output)
    const ordered = [...formats.filter((f) => f !== 'pdf'), ...formats.filter((f) => f === 'pdf')];

    for (const format of ordered) {
      const exporter = this.exporters.get(format);
      if (!exporter) {
        logger.warn(`Unknown export format "${format}". Supported: ${[...this.exporters.keys()].join(', ')}`);
        continue;
      }

      logger.info(`Exporting ${format.toUpperCase()} report...`);
      const formatStart = Date.now();

      try {
        const files = await exporter.export(payload, outputDir);
        allCreated.push(...files);
        const elapsed = Date.now() - formatStart;
        files.forEach((f) => logger.info(`  ✓ ${path.relative(process.cwd(), f)} (${elapsed}ms)`));
      } catch (err: unknown) {
        logger.error(`Failed to export ${format} report`, err as Error);
      }
    }

    const totalMs = Date.now() - start;
    logger.info(`Export complete. Generated ${allCreated.length} file(s) in ${totalMs}ms`);

    return allCreated;
  }

  /** Returns all registered format identifiers. */
  get supportedFormats(): string[] {
    return [...this.exporters.keys()];
  }
}
