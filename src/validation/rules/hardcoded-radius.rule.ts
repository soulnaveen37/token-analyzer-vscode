import { ValidationRule, ValidationContext, ValidationResult } from '../types.js';

export class HardcodedRadiusRule implements ValidationRule {
  readonly id = 'hardcoded-radius';
  readonly name = 'Hardcoded Radius';
  readonly description = 'Detects raw border-radius specifications and recommends design tokens';
  readonly defaultSeverity = 'error';

  async run(context: ValidationContext): Promise<ValidationResult[]> {
    const results: ValidationResult[] = [];
    const violations = context.usageRegistry.getViolations();
    const radiusTokens = context.tokenRegistry.getByCategory('radius');

    // Filter violations representing border-radius values
    const radiusViolations = violations.filter((v) => {
      const prop = v.property.toLowerCase();
      const val = v.value.toLowerCase();

      // CSS properties
      const isRadiusProp = ['border-radius', 'border-top-left-radius', 'border-top-right-radius', 'border-bottom-left-radius', 'border-bottom-right-radius'].includes(prop);

      // Tailwind spacing classes
      const isTailwindRadius = v.violationType === 'tailwind' && val.startsWith('rounded-');

      return isRadiusProp || isTailwindRadius;
    });

    for (const v of radiusViolations) {
      const rawVal = v.value;
      const normalizedVal = this.normalizeRadius(rawVal);

      // Search for a matching token value
      const matchingToken = radiusTokens.find((token) => {
        return this.normalizeRadius(token.value) === normalizedVal;
      });

      if (matchingToken) {
        let expectedSyntax = `var(--${matchingToken.name})`;
        if (v.violationType === 'tailwind') {
          const prefix = rawVal.split('[')[0]; // e.g. "rounded-"
          expectedSyntax = `${prefix}[var(--${matchingToken.name})]`;
        }

        results.push({
          ruleName: this.name,
          severity: this.defaultSeverity, // Error since matching token exists
          category: 'radius',
          message: `Hardcoded border-radius "${rawVal}" used instead of token. Matching token "${matchingToken.name}" found.`,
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
          category: 'radius',
          message: `Hardcoded border-radius "${rawVal}" used. No matching design token found in registry.`,
          suggestion: `Consider creating a design token for "${rawVal}" in your radius configurations`,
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
   * Normalizes radius expressions
   */
  private normalizeRadius(radius: string): string {
    let clean = radius.trim().toLowerCase();

    // Extract value from Tailwind: e.g. rounded-[8px] -> 8px
    const bracketMatch = clean.match(/-\[(.+?)\]/);
    if (bracketMatch) {
      clean = bracketMatch[1];
    }

    return clean;
  }
}
