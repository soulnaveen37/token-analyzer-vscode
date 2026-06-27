import { describe, it, expect, beforeEach } from 'vitest';
import { ConfigLoader, applyRuleOverrides } from '../../src/cli/config-loader.js';
import { z } from 'zod';

describe('ConfigLoader Schema Validation and Merging', () => {
  beforeEach(() => {
    ConfigLoader.clearCache();
  });

  it('should load default configuration when file is missing', async () => {
    const config = await ConfigLoader.load('nonexistent-config-analyzer.json');
    expect(config.project.include).toContain('**/*.ts');
    expect(config.project.exclude).toContain('node_modules');
    expect(config.rules['unused-token'].enabled).toBe(true);
    expect(config.rules['unused-token'].severity).toBe('warning');
    expect(config.report.formats).toContain('json');
    expect(config.report.output).toBe('./reports');
  });

  it('should validate valid configuration successfully', () => {
    const raw = {
      project: {
        include: ['src/**/*.tsx'],
        exclude: ['temp-folder']
      },
      rules: {
        'unused-token': {
          enabled: false,
          severity: 'error'
        },
        'hardcoded-color': {
          enabled: true,
          severity: 'warning',
          ignoreCssVariables: true,
          ignoreRgba: false
        }
      },
      report: {
        formats: ['csv'],
        output: './custom-output'
      }
    };

    const config = ConfigLoader.parseAndMerge(raw);
    expect(config.project.include).toEqual(['src/**/*.tsx']);
    expect(config.project.exclude).toEqual(['temp-folder']);
    expect(config.rules['unused-token'].enabled).toBe(false);
    expect(config.rules['unused-token'].severity).toBe('error');
    expect(config.rules['hardcoded-color'].enabled).toBe(true);
    expect(config.rules['hardcoded-color'].severity).toBe('warning');
    expect(config.rules['hardcoded-color'].ignoreCssVariables).toBe(true);
    expect(config.rules['hardcoded-color'].ignoreRgba).toBe(false);
    expect(config.report.formats).toEqual(['csv']);
    expect(config.report.output).toBe('./custom-output');
  });

  it('should throw an error when validation fails on invalid types', () => {
    const raw = {
      project: {
        include: 'not-an-array' // Should be an array
      }
    };

    expect(() => ConfigLoader.parseAndMerge(raw)).toThrow(z.ZodError);
  });

  it('should throw an error when validation fails on unknown severity', () => {
    const raw = {
      rules: {
        'unused-token': {
          enabled: true,
          severity: 'super-critical' // Invalid enum value
        }
      }
    };

    expect(() => ConfigLoader.parseAndMerge(raw)).toThrow(z.ZodError);
  });

  it('should merge rule custom options and maintain defaults for other rules', () => {
    const raw = {
      rules: {
        'hardcoded-color': {
          ignoreCssVariables: true
        }
      }
    };

    const config = ConfigLoader.parseAndMerge(raw);
    expect(config.rules['hardcoded-color'].ignoreCssVariables).toBe(true);
    expect(config.rules['hardcoded-color'].enabled).toBe(true); // From default
    expect(config.rules['hardcoded-color'].severity).toBe('error'); // From default
    expect(config.rules['unused-token'].enabled).toBe(true); // Unaltered default
  });

  it('should parse CLI overrides and merge them with high precedence', () => {
    const baseConfig = ConfigLoader.parseAndMerge({
      rules: {
        'hardcoded-color': {
          enabled: true,
          severity: 'error'
        },
        'unused-token': {
          enabled: true,
          severity: 'warning'
        }
      }
    });

    const cliOverrides = [
      'hardcoded-color=off',
      'unused-token=error',
      'duplicate-token=info'
    ];

    const finalConfig = applyRuleOverrides(baseConfig, cliOverrides);

    expect(finalConfig.rules['hardcoded-color'].enabled).toBe(false);
    expect(finalConfig.rules['unused-token'].enabled).toBe(true);
    expect(finalConfig.rules['unused-token'].severity).toBe('error');
    expect(finalConfig.rules['duplicate-token'].enabled).toBe(true);
    expect(finalConfig.rules['duplicate-token'].severity).toBe('info');
    expect(finalConfig.rules['duplicate-value'].enabled).toBe(true);
    expect(finalConfig.rules['duplicate-value'].severity).toBe('info');
  });
});
