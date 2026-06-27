import postcss, { Declaration } from 'postcss';
import { TokenRegistry } from '../../registry/token-registry.js';
import { TokenUsage, HardcodedViolation, AnalysisResult } from '../types.js';
import { UsageVisitor } from './base-visitor.js';

export class CssUsageVisitor implements UsageVisitor {
  private readonly varRegex = /var\(--([a-zA-Z0-9_-]+)\)/g;
  
  // Flag raw hex, rgb/hsl functions, and absolute unit sizes
  private readonly hardcodedRegex = /#([0-9a-fA-F]{3,8})\b|\b(rgb|hsl)a?\(|\b\d+(px|rem|em|vh|vw)\b/;
  
  // Track layout & style properties where tokens should be used
  private readonly checkProperties = [
    'background', 'background-color', 'color', 'border', 'border-color',
    'padding', 'padding-top', 'padding-bottom', 'padding-left', 'padding-right',
    'margin', 'margin-top', 'margin-bottom', 'margin-left', 'margin-right',
    'gap', 'border-radius', 'font-size', 'width', 'height', 'opacity'
  ];

  async visit(filePath: string, content: string, registry: TokenRegistry): Promise<AnalysisResult> {
    const usages: TokenUsage[] = [];
    const violations: HardcodedViolation[] = [];

    try {
      const root = postcss.parse(content, { from: filePath });

      root.walkDecls((decl: Declaration) => {
        const val = decl.value;
        const prop = decl.prop.toLowerCase();
        
        // Skip CSS Custom Property declarations themselves (token definitions)
        if (prop.startsWith('--')) {
          return;
        }

        let hasToken = false;
        
        // Reset regex state
        this.varRegex.lastIndex = 0;
        let match;
        while ((match = this.varRegex.exec(val)) !== null) {
          const tokenName = match[1];

          if (registry.get(tokenName)) {
            hasToken = true;
            const startLine = decl.source?.start?.line ?? 1;
            const startCol = decl.source?.start?.column ?? 1;

            usages.push({
              tokenName,
              component: 'Global',
              filePath,
              line: startLine,
              column: startCol,
              property: decl.prop,
              usageType: 'css',
              source: decl.toString(),
            });
          }
        }

        // If no token was matched, check if it contains a hardcoded value on checked properties
        if (!hasToken && this.checkProperties.includes(prop)) {
          if (this.hardcodedRegex.test(val)) {
            const startLine = decl.source?.start?.line ?? 1;
            const startCol = decl.source?.start?.column ?? 1;

            violations.push({
              component: 'Global',
              filePath,
              line: startLine,
              column: startCol,
              property: decl.prop,
              value: val,
              source: decl.toString(),
              violationType: 'css'
            });
          }
        }
      });
    } catch {
      // Resilient to syntax errors
    }

    return { usages, violations };
  }
}
