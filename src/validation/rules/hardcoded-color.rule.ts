import { ValidationRule, ValidationContext, ValidationResult } from '../types.js';

export class HardcodedColorRule implements ValidationRule {
  readonly id = 'hardcoded-color';
  readonly name = 'Hardcoded Color';
  readonly description = 'Detects raw hex/rgb/hsl color values and recommends matching design tokens';
  readonly defaultSeverity = 'error';

  async run(context: ValidationContext): Promise<ValidationResult[]> {
    const results: ValidationResult[] = [];
    const violations = context.usageRegistry.getViolations();
    const colorTokens = context.tokenRegistry.getByCategory('color');

    // Filter violations that represent color values
    const colorViolations = violations.filter((v) => {
      const prop = v.property.toLowerCase();
      const val = v.value.toLowerCase();
      
      // Inline styles/CSS color properties
      const isColorProp = ['color', 'background', 'background-color', 'border-color', 'fill', 'stroke'].includes(prop);
      
      // Tailwind color prefixes
      const isTailwindColor = v.violationType === 'tailwind' && (val.startsWith('bg-') || val.startsWith('text-') || val.startsWith('border-'));
      
      // Hex/rgb/hsl formats
      const isHexColor = val.startsWith('#');
      const isColorFn = val.startsWith('rgb') || val.startsWith('hsl');

      return isColorProp || isTailwindColor || isHexColor || isColorFn;
    });

    // Retrieve rule options from configuration
    const ruleConfig = context.config?.rules?.['hardcoded-color'];
    const ignoreCssVariables = ruleConfig?.ignoreCssVariables ?? false;
    const ignoreRgba = ruleConfig?.ignoreRgba ?? false;
    const ignoreAlphaColors = ruleConfig?.ignoreAlphaColors ?? false;

    // Filter color violations based on rules options
    const filteredViolations = colorViolations.filter((v) => {
      const val = v.value.toLowerCase().trim();

      if (ignoreCssVariables && (val.includes('var(--') || val.includes('--'))) {
        return false;
      }

      if (ignoreRgba && val.includes('rgba')) {
        return false;
      }

      if (ignoreAlphaColors) {
        // rgba() or hsla() functions
        if (val.includes('rgba(') || val.includes('hsla(')) {
          return false;
        }
        // Modern slash-alpha syntax: e.g. rgb(255 0 0 / 0.5)
        if ((val.includes('rgb(') || val.includes('hsl(')) && val.includes('/')) {
          return false;
        }
        // Hex with alpha channel: #RGBA (5 chars) or #RRGGBBAA (9 chars)
        if (val.startsWith('#') && (val.length === 5 || val.length === 9)) {
          return false;
        }
      }

      return true;
    });

    for (const v of filteredViolations) {
      const rawVal = v.value;
      const normalizedVal = this.normalizeColor(rawVal);

      // Search for a matching token value
      const matchingToken = colorTokens.find((token) => {
        return this.normalizeColor(token.value) === normalizedVal;
      });

      if (matchingToken) {
        let expectedSyntax = `var(--${matchingToken.name})`;
        if (v.violationType === 'tailwind') {
          // E.g. bg-[#000000] -> bg-[var(--brand-color)]
          const prefix = rawVal.split('[')[0]; // e.g. "bg-"
          expectedSyntax = `${prefix}[var(--${matchingToken.name})]`;
        }

        results.push({
          ruleName: this.name,
          severity: this.defaultSeverity, // Error since matching token exists
          category: 'color',
          message: `Hardcoded color "${rawVal}" used instead of token. Matching token "${matchingToken.name}" found.`,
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
          category: 'color',
          message: `Hardcoded color "${rawVal}" used. No matching design token found in registry.`,
          suggestion: `Consider creating a design token for "${rawVal}" in your tokens repository`,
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
   * Helper to normalize colors for matching (e.g. hex codes, casing, spacing)
   */
  private normalizeColor(color: string): string {
    let clean = color.trim().toLowerCase();
    
    // Extract hex from Tailwind brackets: e.g. bg-[#000] -> #000
    const bracketMatch = clean.match(/-\[(#[0-9a-fA-F]{3,8})\]/);
    if (bracketMatch) {
      clean = bracketMatch[1].toLowerCase();
    }

    // Expand short hex: e.g. #fff -> #ffffff
    if (clean.startsWith('#')) {
      if (clean.length === 4) {
        return '#' + clean[1] + clean[1] + clean[2] + clean[2] + clean[3] + clean[3];
      }
      return clean;
    }

    // Remove spacing in function values: e.g. rgb(0, 0, 0) -> rgb(0,0,0)
    return clean.replace(/\s+/g, '');
  }
}
