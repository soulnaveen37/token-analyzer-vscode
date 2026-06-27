import { ValidationRule, ValidationContext, ValidationResult } from '../types.js';

export class HardcodedSpacingRule implements ValidationRule {
  readonly id = 'hardcoded-spacing';
  readonly name = 'Hardcoded Spacing';
  readonly description = 'Detects raw spacing dimensions (margin, padding, gap) and recommends design tokens';
  readonly defaultSeverity = 'error';

  async run(context: ValidationContext): Promise<ValidationResult[]> {
    const results: ValidationResult[] = [];
    const violations = context.usageRegistry.getViolations();
    const spacingTokens = context.tokenRegistry.getByCategory('spacing');

    // Filter violations representing spacing values
    const spacingViolations = violations.filter((v) => {
      const prop = v.property.toLowerCase();
      const val = v.value.toLowerCase();

      // CSS properties
      const isSpacingProp = [
        'margin', 'margin-top', 'margin-bottom', 'margin-left', 'margin-right',
        'padding', 'padding-top', 'padding-bottom', 'padding-left', 'padding-right',
        'gap', 'row-gap', 'column-gap'
      ].includes(prop);

      // Tailwind spacing classes
      const isTailwindSpacing = v.violationType === 'tailwind' && (
        val.startsWith('p-') || val.startsWith('px-') || val.startsWith('py-') ||
        val.startsWith('m-') || val.startsWith('mx-') || val.startsWith('my-') ||
        val.startsWith('gap-')
      );

      return isSpacingProp || isTailwindSpacing;
    });

    for (const v of spacingViolations) {
      const rawVal = v.value;
      const normalizedVal = this.normalizeSpacing(rawVal);

      // Search for a matching token value
      const matchingToken = spacingTokens.find((token) => {
        return this.normalizeSpacing(token.value) === normalizedVal;
      });

      if (matchingToken) {
        let expectedSyntax = `var(--${matchingToken.name})`;
        if (v.violationType === 'tailwind') {
          const prefix = rawVal.split('[')[0]; // e.g. "p-" or "px-"
          expectedSyntax = `${prefix}[var(--${matchingToken.name})]`;
        }

        results.push({
          ruleName: this.name,
          severity: this.defaultSeverity, // Error since matching token exists
          category: 'spacing',
          message: `Hardcoded spacing "${rawVal}" used instead of token. Matching token "${matchingToken.name}" found.`,
          suggestion: `Replace "${rawVal}" with "${expectedSyntax}"`,
          filePath: v.filePath,
          line: v.line,
          column: v.column,
          component: v.component,
          currentValue: rawVal,
          expectedToken: matchingToken.name,
        });
      } else {
        results.push({
          ruleName: this.name,
          severity: 'warning', // Warning since no token exists yet
          category: 'spacing',
          message: `Hardcoded spacing "${rawVal}" used. No matching design token found in registry.`,
          suggestion: `Consider creating a design token for "${rawVal}" in your spacing system`,
          filePath: v.filePath,
          line: v.line,
          column: v.column,
          component: v.component,
          currentValue: rawVal,
        });
      }
    }

    return results;
  }

  /**
   * Normalizes spacing expressions (e.g. extracts unit value from tailwind brackets)
   */
  private normalizeSpacing(spacing: string): string {
    let clean = spacing.trim().toLowerCase();

    // Extract value from Tailwind: e.g. p-[16px] -> 16px
    const bracketMatch = clean.match(/-\[(.+?)\]/);
    if (bracketMatch) {
      clean = bracketMatch[1];
    }

    return clean;
  }
}
