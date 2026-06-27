import { ValidationRule, ValidationContext, ValidationResult } from '../types.js';

export class UnusedTokenRule implements ValidationRule {
  readonly id = 'unused-token';
  readonly name = 'Unused Token';
  readonly description = 'Flags registered design tokens that are not referenced in the project codebase';
  readonly defaultSeverity = 'warning';

  async run(context: ValidationContext): Promise<ValidationResult[]> {
    const results: ValidationResult[] = [];
    const tokens = context.tokenRegistry.getAll();

    for (const token of tokens) {
      const usages = context.usageRegistry.getUsagesByToken(token.name);
      
      if (usages.length === 0) {
        results.push({
          ruleName: this.name,
          severity: this.defaultSeverity,
          category: token.category,
          message: `Design token "${token.name}" is defined but never used`,
          suggestion: `Consider removing the token if it is obsolete`,
          filePath: token.sourceFile,
          line: token.lineNumber,
          column: token.columnNumber,
          tokenName: token.name,
          currentValue: token.value,
        });
      }
    }

    return results;
  }
}
