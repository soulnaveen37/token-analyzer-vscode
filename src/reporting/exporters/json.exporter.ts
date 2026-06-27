import { IReportExporter, ReportPayload } from '../types.js';
import { REPORT_SCHEMA_VERSION } from '../types.js';

/**
 * JsonExporter
 *
 * Serializes the entire ReportPayload into a single versioned JSON file.
 * The schema version field ensures consumers can handle format changes
 * gracefully across tool upgrades.
 *
 * Advantages of JSON:
 * - Machine-readable: CI/CD pipelines, other tools, and dashboards can consume it.
 * - Schema-versioned: backward-compatible upgrades are possible.
 * - Complete: contains every field from the analysis run.
 */
import fs from 'fs/promises';
import path from 'path';

export class JsonExporter implements IReportExporter {
  readonly format = 'json';

  async export(payload: ReportPayload, outputDir: string): Promise<string[]> {
    await fs.mkdir(outputDir, { recursive: true });

    const data = {
      $schema: `token-analyzer-report-v${REPORT_SCHEMA_VERSION}`,
      ...payload,
    };

    const filePath = path.join(outputDir, 'report.json');
    await fs.writeFile(filePath, JSON.stringify(data, null, 2), 'utf-8');

    // Also write a copy to the dashboard src folder so Vite hot-reloads
    try {
      const dashboardPath = path.resolve(
        path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Z]:)/, '$1')),
        '../../../dashboard/src/report.json',
      );
      await fs.writeFile(dashboardPath, JSON.stringify(payload, null, 2), 'utf-8');
    } catch {
      // Dashboard folder may not exist — silently skip
    }

    return [filePath];
  }
}
