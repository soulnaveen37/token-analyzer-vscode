import { ValidationRule, ValidationContext, ValidationResult } from '../types.js';

export class HardcodedTypographyRule implements ValidationRule {
  readonly id = 'hardcoded-typography';
  readonly name = 'Hardcoded Typography';
  readonly description = 'Detects raw typography specifications (font-size, font-weight, line-height) and recommends design tokens';
  readonly defaultSeverity = 'error';

  async run(context: ValidationContext): Promise<ValidationResult[]> {
    const results: ValidationResult[] = [];
    const violations = context.usageRegistry.getViolations();
    const typographyTokens = context.tokenRegistry.getByCategory('typography');

    // Filter violations representing typography values
    const typographyViolations = violations.filter((v) => {
      const prop = v.property.toLowerCase();
      const val = v.value.toLowerCase();

      // CSS properties
      const isTypographyProp = ['font-size', 'font-weight', 'line-height', 'letter-spacing', 'font-family'].includes(prop);

      // Tailwind spacing classes
      const isTailwindTypography = v.violationType === 'tailwind' && (val.startsWith('text-') || val.startsWith('font-') || val.startsWith('leading-'));

      return isTypographyProp || isTailwindTypography;
    });

    for (const v of typographyViolations) {
      const rawVal = v.value;
      const normalizedVal = this.normalizeTypography(rawVal);

      // Search for a matching token value
      const matchingToken = typographyTokens.find((token) => {
        return this.normalizeTypography(token.value) === normalizedVal;
      });

      if (matchingToken) {
        let expectedSyntax = `var(--${matchingToken.name})`;
        if (v.violationType === 'tailwind') {
          const prefix = rawVal.split('[')[0]; // e.g. "text-" or "font-"
          expectedSyntax = `${prefix}[var(--${matchingToken.name})]`;
        }

        results.push({
          ruleName: this.name,
          severity: this.defaultSeverity, // Error since matching token exists
          category: 'typography',
          message: `Hardcoded typography "${rawVal}" used instead of token. Matching token "${matchingToken.name}" found.`,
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
          category: 'typography',
          message: `Hardcoded typography "${rawVal}" used. No matching design token found in registry.`,
          suggestion: `Consider creating a design token for "${rawVal}" in your typography scale`,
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
   * Normalizes typography expressions
   */
  private normalizeTypography(typography: string): string {
    let clean = typography.trim().toLowerCase();

    // Extract value from Tailwind: e.g. text-[14px] -> 14px
    const bracketMatch = clean.match(/-\[(.+?)\]/);
    if (bracketMatch) {
      clean = bracketMatch[1];
    }

    return clean;
  }
}
