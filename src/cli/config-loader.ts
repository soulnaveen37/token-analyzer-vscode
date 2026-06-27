import fs from 'fs/promises';
import path from 'path';
import { z } from 'zod';
import { logger } from '../shared/utils/logger.js';

// Define severity type matching validation engine
const SeveritySchema = z.enum(['info', 'warning', 'error', 'critical']);

// Rule config schema: permits custom rule options alongside enabled/severity
export const RuleConfigSchema = z.object({
  enabled: z.boolean().default(true),
  severity: SeveritySchema.optional(),
  ignoreCssVariables: z.boolean().optional(),
  ignoreRgba: z.boolean().optional(),
  ignoreAlphaColors: z.boolean().optional(),
}).catchall(z.any()); // Support extra extensible fields for specific rules

// Canonical Configuration Schema
export const ConfigSchema = z.object({
  project: z.object({
    include: z.array(z.string()).default([
      '**/*.ts',
      '**/*.tsx',
      '**/*.js',
      '**/*.jsx',
      '**/*.css',
      '**/*.scss',
      '**/*.json',
    ]),
    exclude: z.array(z.string()).default(['dist', 'node_modules', 'coverage', '.next']),
  }).default({
    include: [
      '**/*.ts',
      '**/*.tsx',
      '**/*.js',
      '**/*.jsx',
      '**/*.css',
      '**/*.scss',
      '**/*.json',
    ],
    exclude: ['dist', 'node_modules', 'coverage', '.next'],
  }),
  rules: z.record(z.string(), RuleConfigSchema).default({}),
  report: z.object({
    formats: z.array(z.string()).default(['json', 'html', 'pdf']),
    output: z.string().default('./reports'),
  }).default({
    formats: ['json', 'html', 'pdf'],
    output: './reports',
  }),
  tokenPrefixes: z.array(z.string()).default([
    'bg', 'text', 'border', 'p', 'px', 'py', 'm', 'mx', 'my', 'rounded', 'gap', 'w', 'h', 'ring', 'stroke', 'fill'
  ]),
});

export type ConfigInput = z.input<typeof ConfigSchema>;
export type Config = z.infer<typeof ConfigSchema> & {
  // Backwards compatibility properties
  ignoredFolders: string[];
  ignoredFiles: string[];
  outputDir: string;
};

export const DEFAULT_CONFIG: Config = {
  project: {
    include: [
      '**/*.ts',
      '**/*.tsx',
      '**/*.js',
      '**/*.jsx',
      '**/*.css',
      '**/*.scss',
      '**/*.json',
    ],
    exclude: ['dist', 'node_modules', 'coverage', '.next', '.git', 'out', 'build'],
  },
  rules: {
    'unused-token': { enabled: true, severity: 'warning' },
    'duplicate-value': { enabled: true, severity: 'info' },
    'duplicate-token': { enabled: true, severity: 'info' }, // Alias mapping
    'hardcoded-color': { enabled: true, severity: 'error' },
    'hardcoded-spacing': { enabled: true, severity: 'warning' },
    'hardcoded-radius': { enabled: true, severity: 'warning' },
    'hardcoded-typography': { enabled: true, severity: 'warning' },
  },
  report: {
    formats: ['json', 'html', 'pdf'],
    output: './reports',
  },
  tokenPrefixes: [
    'bg', 'text', 'border', 'p', 'px', 'py', 'm', 'mx', 'my', 'rounded', 'gap', 'w', 'h', 'ring', 'stroke', 'fill'
  ],
  ignoredFolders: ['dist', 'node_modules', 'coverage', '.next', '.git', 'out', 'build'],
  ignoredFiles: [],
  outputDir: './reports',
};

export class ConfigLoader {
  private static cachedConfig: Config | null = null;

  /**
   * Clears cached configuration, useful for testing and CLI config swaps.
   */
  static clearCache(): void {
    this.cachedConfig = null;
  }

  /**
   * Validates and deep merges raw config content with global defaults.
   */
  static parseAndMerge(raw: unknown): Config {
    // Validate schema with Zod
    const parsed = ConfigSchema.parse(raw);

    // Deep merge rules
    const mergedRules: Record<string, Record<string, unknown>> = {};
    for (const [key, value] of Object.entries(DEFAULT_CONFIG.rules)) {
      mergedRules[key] = { ...value };
    }

    if (parsed.rules) {
      for (const [ruleId, ruleConfig] of Object.entries(parsed.rules)) {
        mergedRules[ruleId] = {
          ...(mergedRules[ruleId] ?? {}),
          ...ruleConfig,
        };
      }
    }

    const mergedProject = {
      include: parsed.project?.include ?? DEFAULT_CONFIG.project.include,
      exclude: parsed.project?.exclude ?? DEFAULT_CONFIG.project.exclude,
    };

    const mergedReport = {
      formats: parsed.report?.formats ?? DEFAULT_CONFIG.report.formats,
      output: parsed.report?.output ?? DEFAULT_CONFIG.report.output,
    };

    const mergedPrefixes = parsed.tokenPrefixes ?? DEFAULT_CONFIG.tokenPrefixes;

    return {
      project: mergedProject,
      rules: mergedRules as unknown as Config['rules'],
      report: mergedReport,
      tokenPrefixes: mergedPrefixes,
      // Support backwards compatibility fields
      ignoredFolders: mergedProject.exclude,
      ignoredFiles: [],
      outputDir: mergedReport.output,
    };
  }

  /**
   * Loads the configuration from the designated path, falling back to defaults if not found.
   */
  static async load(configPath?: string): Promise<Config> {
    if (this.cachedConfig && !configPath) {
      return this.cachedConfig;
    }

    const targetPath = configPath 
      ? path.resolve(configPath) 
      : path.resolve(process.cwd(), 'token-analyzer.config.json');

    try {
      const fileExists = await fs.access(targetPath).then(() => true).catch(() => false);
      if (!fileExists) {
        if (configPath) {
          logger.warn(`Specified configuration file not found at: ${targetPath}. Falling back to default settings.`);
        }
        // Load default config
        const config = { ...DEFAULT_CONFIG };
        if (!configPath) {
          this.cachedConfig = config;
        }
        return config;
      }

      const content = await fs.readFile(targetPath, 'utf-8');
      const raw = JSON.parse(content);

      const merged = this.parseAndMerge(raw);
      logger.debug(`Loaded configuration file from: ${targetPath}`);

      if (!configPath) {
        this.cachedConfig = merged;
      }
      return merged;
    } catch (err: unknown) {
      if (err instanceof z.ZodError) {
        logger.error(`Configuration schema validation failed for ${targetPath}:`, err);
        throw err;
      }
      logger.error(`Error reading configuration file at ${targetPath}. Using defaults.`, err as Error);
      const config = { ...DEFAULT_CONFIG };
      if (!configPath) {
        this.cachedConfig = config;
      }
      return config;
    }
  }
}

/**
 * Backward compatible entry point matching original exports.
 */
export async function loadConfig(configPath?: string): Promise<Config> {
  return ConfigLoader.load(configPath);
}

/**
 * Applies command-line rule overrides (e.g. ['hardcoded-color=off']) to the loaded Config.
 */
export function applyRuleOverrides(config: Config, ruleOverrides?: string[]): Config {
  if (!ruleOverrides || ruleOverrides.length === 0) {
    return config;
  }

  const updatedRules = { ...config.rules };

  for (const override of ruleOverrides) {
    const parts = override.split('=');
    if (parts.length !== 2) {
      continue;
    }
    const ruleId = parts[0].trim();
    const ruleVal = parts[1].trim().toLowerCase();

    // Map duplicate-token alias
    const targetRuleId = ruleId === 'duplicate-token' ? 'duplicate-value' : ruleId;

    if (ruleVal === 'off' || ruleVal === 'disabled' || ruleVal === 'false') {
      updatedRules[targetRuleId] = {
        ...(updatedRules[targetRuleId] ?? {}),
        enabled: false,
      };
      if (ruleId === 'duplicate-token' || ruleId === 'duplicate-value') {
        updatedRules['duplicate-value'] = { ...(updatedRules['duplicate-value'] ?? {}), enabled: false };
        updatedRules['duplicate-token'] = { ...(updatedRules['duplicate-token'] ?? {}), enabled: false };
      }
    } else {
      let severity: 'info' | 'warning' | 'error' | 'critical' | undefined;
      if (['info', 'warning', 'error', 'critical'].includes(ruleVal)) {
        severity = ruleVal as 'info' | 'warning' | 'error' | 'critical';
      }
      updatedRules[targetRuleId] = {
        ...(updatedRules[targetRuleId] ?? {}),
        enabled: true,
        ...(severity ? { severity } : {}),
      };
      if (ruleId === 'duplicate-token' || ruleId === 'duplicate-value') {
        updatedRules['duplicate-value'] = { ...(updatedRules['duplicate-value'] ?? {}), enabled: true, ...(severity ? { severity } : {}) };
        updatedRules['duplicate-token'] = { ...(updatedRules['duplicate-token'] ?? {}), enabled: true, ...(severity ? { severity } : {}) };
      }
    }
  }

  return {
    ...config,
    rules: updatedRules,
  };
}
