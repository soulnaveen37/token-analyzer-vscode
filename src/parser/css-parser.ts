import postcss, { Declaration } from 'postcss';
import { DesignTokenDefinition, TokenCategory } from '../registry/types.js';
import { TokenParser } from './base-parser.js';

export class CssParser implements TokenParser {
  /**
   * Parses CSS source string and extracts CSS custom properties (variables) as design tokens.
   */
  async parse(filePath: string, content: string): Promise<DesignTokenDefinition[]> {
    const tokens: DesignTokenDefinition[] = [];

    // Parse CSS using PostCSS parser
    const root = postcss.parse(content, { from: filePath });

    // Walk all declaration nodes
    root.walkDecls((decl: Declaration) => {
      // Check if property is a CSS custom property (variable) starting with '--'
      if (decl.prop.startsWith('--')) {
        const rawName = decl.prop;
        // Strip the leading '--' prefix as per requirements
        const normalizedName = rawName.slice(2);
        const value = decl.value;

        const startLine = decl.source?.start?.line ?? 1;
        const startCol = decl.source?.start?.column ?? 1;

        const category = this.inferCategory(normalizedName, value);

        tokens.push({
          name: normalizedName,
          value,
          category,
          sourceFile: filePath,
          lineNumber: startLine,
          columnNumber: startCol,
          tokenType: 'css',
          originalDeclaration: decl.toString(),
        });
      }
    });

    return tokens;
  }

  /**
   * Helper to categorize tokens based on name patterns and values.
   */
  private inferCategory(name: string, value: string): TokenCategory {
    const lowerName = name.toLowerCase();
    const lowerValue = value.toLowerCase();

    // Check color patterns
    const hexRegex = /^#([0-9a-f]{3,8})$/;
    const colorFuncRegex = /^(rgb|hsl|rgba|hsla)\(/;
    const namedColors = ['transparent', 'inherit', 'currentColor', 'black', 'white'];

    if (
      lowerName.includes('color') ||
      lowerName.includes('bg') ||
      lowerName.includes('text') ||
      hexRegex.test(lowerValue) ||
      colorFuncRegex.test(lowerValue) ||
      namedColors.includes(lowerValue)
    ) {
      return 'color';
    }

    // Check spacing patterns
    if (
      lowerName.includes('spacing') ||
      lowerName.includes('gap') ||
      lowerName.includes('margin') ||
      lowerName.includes('padding') ||
      lowerName.includes('space')
    ) {
      return 'spacing';
    }

    // Check typography patterns
    if (
      lowerName.includes('font') ||
      lowerName.includes('line-height') ||
      lowerName.includes('typography') ||
      lowerName.includes('font-size')
    ) {
      return 'typography';
    }

    // Check radius patterns
    if (lowerName.includes('radius') || lowerName.includes('rounded')) {
      return 'radius';
    }

    // Check shadow patterns
    if (lowerName.includes('shadow') || lowerName.includes('elevation')) {
      return 'shadow';
    }

    // Check border patterns
    if (lowerName.includes('border')) {
      return 'border';
    }

    // Check opacity patterns
    if (lowerName.includes('opacity')) {
      return 'opacity';
    }

    // Check animation patterns
    if (
      lowerName.includes('animation') ||
      lowerName.includes('transition') ||
      lowerName.includes('duration') ||
      lowerName.includes('delay')
    ) {
      return 'animation';
    }

    return 'unknown';
  }
}
