import { DesignTokenDefinition, DuplicateValueGroup } from '../registry/types.js';
import { TokenUsage, HardcodedViolation, ComponentUsageReport } from '../analyzer/types.js';
import { ValidationResult } from '../validation/types.js';

/**
 * Schema version for backward-compatible versioning.
 * Increment the minor version when new fields are added.
 * Increment the major version on breaking changes.
 */
export const REPORT_SCHEMA_VERSION = '1.0.0';

/**
 * Executive summary statistics — one-page overview of the analysis run.
 */
export interface ReportSummary {
  totalTokens: number;
  usedTokens: number;
  unusedTokens: number;
  duplicateValues: number;
  hardcodedColors: number;
  hardcodedSpacing: number;
  hardcodedRadius: number;
  hardcodedTypography: number;
  filesScanned: number;
  componentsScanned: number;
  totalViolations: number;
  healthScore: number; // 0–100 composite compliance rating
}

/**
 * Metadata about the analysis run itself.
 */
export interface ReportMetadata {
  schemaVersion: string;
  analyzerVersion: string;
  generatedAt: string;     // ISO 8601 timestamp
  targetDirectory: string;
  durationMs: number;
}

/**
 * The canonical, normalized payload all exporters consume.
 * ReportBuilder produces this. Exporters only ever read from this.
 */
export interface ReportPayload {
  metadata: ReportMetadata;
  summary: ReportSummary;
  tokens: DesignTokenDefinition[];
  usages: TokenUsage[];
  hardcodedViolations: HardcodedViolation[];
  unusedTokens: ValidationResult[];
  duplicateValues: DuplicateValueGroup[];
  allValidationResults: ValidationResult[];
  components: (ComponentUsageReport & { filePath: string })[];
  tailwindClasses?: { className: string; filePath: string; line: number; component: string }[];
  componentInstances?: { name: string; filePath: string; line: number; props: Record<string, string> }[];
}

/**
 * Strategy interface every exporter must implement.
 * Adding a new format = create a new class, no existing code changes.
 */
export interface IReportExporter {
  /** Short lowercase identifier, e.g. "json", "csv", "html", "md", "pdf" */
  readonly format: string;

  /**
   * Serialize the payload and write files to outputDir.
   * Returns the list of absolute file paths that were created.
   */
  export(payload: ReportPayload, outputDir: string): Promise<string[]>;
}

/**
 * Configuration passed to ReportManager.
 */
export interface ReportConfig {
  formats: string[];       // e.g. ["json", "html", "csv"]
  outputDir: string;
  targetDirectory: string;
  durationMs?: number;
}
