import { ValidationRule, ValidationContext, ValidationResult } from '../types.js';

export class DuplicateValueRule implements ValidationRule {
  readonly id = 'duplicate-value';
  readonly name = 'Duplicate Token Value';
  readonly description = 'Flags different design tokens that share identical style values';
  readonly defaultSeverity = 'info';

  async run(context: ValidationContext): Promise<ValidationResult[]> {
    const results: ValidationResult[] = [];
    const duplicateGroups = context.tokenRegistry.getDuplicateValues();

    for (const group of duplicateGroups) {
      // Find the first token definitions to extract category and file location
      const firstTokenName = group.tokens[0];
      const tokenObj = context.tokenRegistry.get(firstTokenName);
      const category = tokenObj?.category ?? 'unknown';
      const file = tokenObj?.sourceFile ?? 'unknown';

      results.push({
        ruleName: this.name,
        severity: this.defaultSeverity,
        category,
        message: `Duplicate style value "${group.value}" is shared by multiple tokens: ${group.tokens.join(', ')}`,
        suggestion: `Consider refactoring or aliasing these tokens to consolidate definitions`,
        filePath: file,
        currentValue: group.value,
      });
    }

    return results;
  }
}
