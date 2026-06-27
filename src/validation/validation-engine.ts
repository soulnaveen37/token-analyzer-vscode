import { logger } from '../shared/utils/logger.js';
import { UnusedTokenRule } from './rules/unused-token.rule.js';
import { DuplicateValueRule } from './rules/duplicate-value.rule.js';
import { HardcodedColorRule } from './rules/hardcoded-color.rule.js';
import { HardcodedSpacingRule } from './rules/hardcoded-spacing.rule.js';
import { HardcodedRadiusRule } from './rules/hardcoded-radius.rule.js';
import { HardcodedTypographyRule } from './rules/hardcoded-typography.rule.js';
import { Config } from '../cli/config-loader.js';
import {
  ValidationRule,
  ValidationContext,
  ValidationResult,
  ValidationEngineConfig,
} from './types.js';

export class ValidationEngine {
  private rules: ValidationRule[] = [
    new UnusedTokenRule(),
    new DuplicateValueRule(),
    new HardcodedColorRule(),
    new HardcodedSpacingRule(),
    new HardcodedRadiusRule(),
    new HardcodedTypographyRule(),
  ];

  private config: Config | ValidationEngineConfig = {
    rules: {
      'unused-token': { enabled: true },
      'duplicate-value': { enabled: true },
      'hardcoded-color': { enabled: true },
      'hardcoded-spacing': { enabled: true },
      'hardcoded-radius': { enabled: true },
      'hardcoded-typography': { enabled: true },
    },
  };

  constructor(config?: Config | ValidationEngineConfig) {
    if (config) {
      this.config = config;
    }
  }

  /**
   * Runs all enabled validation rules on the given context.
   */
  async validate(context: ValidationContext): Promise<ValidationResult[]> {
    const startTime = performance.now();
    const results: ValidationResult[] = [];

    logger.info('Executing validation rules...');

    const activeConfig = context.config || this.config;

    for (const rule of this.rules) {
      let ruleConfig = activeConfig?.rules?.[rule.id];
      if (rule.id === 'duplicate-value' && !ruleConfig) {
        ruleConfig = activeConfig?.rules?.['duplicate-token'];
      }

      const isEnabled = ruleConfig ? ruleConfig.enabled : true;

      if (!isEnabled) {
        logger.debug(`Rule "${rule.id}" is disabled. Skipping.`);
        continue;
      }

      try {
        const ruleStartTime = performance.now();
        const ruleResults = await rule.run({
          ...context,
          config: activeConfig as Config,
        });
        const ruleTime = performance.now() - ruleStartTime;

        logger.debug(`Executed rule "${rule.id}" in ${ruleTime.toFixed(2)}ms. Found ${ruleResults.length} violations.`);
        
        // Override severity if defined in configuration
        if (ruleConfig?.severity) {
          ruleResults.forEach((r) => {
            r.severity = ruleConfig.severity!;
          });
        }

        results.push(...ruleResults);
      } catch (err: unknown) {
        logger.error(`Failed to execute validation rule "${rule.id}"`, err as Error);
      }
    }

    const totalTime = performance.now() - startTime;
    logger.info(`Validation complete. Ran ${this.rules.length} rules. Found ${results.length} violations in ${totalTime.toFixed(2)}ms.`);

    return results;
  }
}
