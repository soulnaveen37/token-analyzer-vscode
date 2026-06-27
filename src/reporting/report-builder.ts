import { TokenRegistry } from '../registry/token-registry.js';
import { UsageRegistry } from '../analyzer/usage-registry.js';
import { ValidationResult } from '../validation/types.js';
import { ComponentUsageReport } from '../analyzer/types.js';
import {
  ReportPayload,
  ReportMetadata,
  ReportSummary,
  REPORT_SCHEMA_VERSION,
} from './types.js';

const ANALYZER_VERSION = '1.0.0';

/**
 * ReportBuilder
 *
 * Single Responsibility: Transform raw analyzer objects into a normalized
 * ReportPayload. This is the ONLY place that touches TokenRegistry and
 * UsageRegistry directly. Exporters receive the clean payload and never
 * depend on analyzer internals.
 *
 * This follows the Builder Pattern — it knows how to assemble complex data
 * into a single coherent output object.
 */
export class ReportBuilder {
  build(
    tokenRegistry: TokenRegistry,
    usageRegistry: UsageRegistry,
    validationResults: ValidationResult[],
    targetDirectory: string,
    durationMs = 0,
  ): ReportPayload {
    const tokens = tokenRegistry.getAll();
    const usages = usageRegistry.getAll();
    const rawComponents = usageRegistry.getComponentReports();
    const hardcodedViolations = usageRegistry.getViolations();
    const duplicateValues = tokenRegistry.getDuplicateValues();

    // Enrich components with a filePath (from first usage of that component)
    const components: (ComponentUsageReport & { filePath: string })[] = rawComponents.map((c) => {
      const firstUsage = usages.find((u) => u.component === c.componentName);
      return { ...c, filePath: firstUsage?.filePath ?? '' };
    });

    // Partition validation results by rule category
    const unusedTokens = validationResults.filter(
      (v) => v.ruleName === 'Unused Token',
    );

    // Compute health score:
    // Start at 100, deduct 2 pts per hardcoded violation, 1 pt per unused token
    const hardcodedCount = hardcodedViolations.length;
    const unusedCount = unusedTokens.length;
    const healthScore = Math.max(
      0,
      Math.min(100, Math.round(100 - hardcodedCount * 2 - unusedCount * 1)),
    );

    // Unique used token names from usages
    const usedTokenNames = new Set(usages.map((u) => u.tokenName));

    const summary: ReportSummary = {
      totalTokens: tokens.length,
      usedTokens: usedTokenNames.size,
      unusedTokens: unusedCount,
      duplicateValues: duplicateValues.length,
      hardcodedColors: validationResults.filter((v) => v.ruleName === 'Hardcoded Color').length,
      hardcodedSpacing: validationResults.filter((v) => v.ruleName === 'Hardcoded Spacing').length,
      hardcodedRadius: validationResults.filter((v) => v.ruleName === 'Hardcoded Radius').length,
      hardcodedTypography: validationResults.filter((v) => v.ruleName === 'Hardcoded Typography').length,
      filesScanned: 0, // populated externally via ScannerResult
      componentsScanned: components.length,
      totalViolations: validationResults.length,
      healthScore,
    };

    const metadata: ReportMetadata = {
      schemaVersion: REPORT_SCHEMA_VERSION,
      analyzerVersion: ANALYZER_VERSION,
      generatedAt: new Date().toISOString(),
      targetDirectory,
      durationMs,
    };

    const tailwindClasses = usageRegistry.getTailwindClasses();
    const componentInstances = usageRegistry.getComponentInstances();

    return {
      metadata,
      summary,
      tokens,
      usages,
      hardcodedViolations,
      unusedTokens,
      duplicateValues,
      allValidationResults: validationResults,
      components,
      tailwindClasses,
      componentInstances,
    };
  }

  /** Patch filesScanned after the ScannerResult is available */
  patchFilesScanned(payload: ReportPayload, count: number): ReportPayload {
    return {
      ...payload,
      summary: { ...payload.summary, filesScanned: count },
    };
  }
}
