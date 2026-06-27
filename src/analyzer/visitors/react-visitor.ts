/* eslint-disable @typescript-eslint/no-explicit-any, @typescript-eslint/no-this-alias */
import * as parser from '@babel/parser';
import _traverse from '@babel/traverse';
import { TokenRegistry } from '../../registry/token-registry.js';
import { TokenUsage, HardcodedViolation, AnalysisResult, UsageType } from '../types.js';
import { UsageVisitor } from './base-visitor.js';

const traverse = (_traverse as any).default || _traverse;

export class ReactUsageVisitor implements UsageVisitor {
  private readonly varRegex = /var\(--([a-zA-Z0-9_-]+)\)/g;
  
  // Matches Tailwind arbitrary values like bg-[#000] or p-[16px] that don't use var(--
  private readonly tailwindArbitraryHardcoded = /-\[(#(?:[0-9a-fA-F]{3,8})|\d+(?:px|rem|em))\]/;
  
  // Matches simple Tailwind standard dimensions like px-4, m-2, w-12 (to flag as simple layout violations)
  private readonly tailwindSimpleHardcoded = /\b(p|px|py|pt|pb|pl|pr|m|mx|my|mt|mb|ml|mr|gap|w|h|rounded)-([a-zA-Z0-9]+)\b/;

  // Tailwind prefixes used to match token usages like bg-sidebar
  private readonly tailwindPrefixRegex = /^(bg|text|border|p|px|py|pt|pb|pl|pr|m|mx|my|mt|mb|ml|mr|rounded|gap|w|h|ring|stroke|fill)-([a-zA-Z0-9_-]+)$/;

  async visit(filePath: string, content: string, registry: TokenRegistry): Promise<AnalysisResult> {
    const usages: TokenUsage[] = [];
    const violations: HardcodedViolation[] = [];
    const tailwindClasses: any[] = [];
    const componentInstances: any[] = [];
    const varRegex = this.varRegex;
    const self = this;

    try {
      const ast = parser.parse(content, {
        sourceType: 'module',
        plugins: ['typescript', 'jsx'],
      });

      let currentComponent = 'Unknown';

      traverse(ast, {
        // Track current component
        enter(path: any) {
          if (path.isFunctionDeclaration() || path.isClassDeclaration()) {
            if (path.node.id?.name) {
              currentComponent = path.node.id.name;
            }
          } else if (path.isVariableDeclarator()) {
            const init = path.node.init;
            if (
              init &&
              (init.type === 'ArrowFunctionExpression' || init.type === 'FunctionExpression')
            ) {
              if (path.node.id?.name) {
                currentComponent = path.node.id.name;
              }
            }
          }
        },

        // Capture custom React component instances and their props (height, width, etc.)
        JSXOpeningElement(path: any) {
          const name = path.node.name?.name;
          if (name && /^[A-Z]/.test(name)) {
            const props: Record<string, string> = {};
            path.node.attributes.forEach((attr: any) => {
              if (attr.type === 'JSXAttribute') {
                const attrName = attr.name?.name;
                let val = 'true';
                if (attr.value) {
                  if (attr.value.type === 'StringLiteral') {
                    val = attr.value.value;
                  } else if (attr.value.type === 'JSXExpressionContainer') {
                    const expr = attr.value.expression;
                    if (expr.type === 'NumericLiteral') {
                      val = String(expr.value);
                    } else if (expr.type === 'StringLiteral') {
                      val = expr.value;
                    } else if (expr.type === 'Identifier') {
                      val = `{${expr.name}}`;
                    } else {
                      val = '{expression}';
                    }
                  }
                }
                if (attrName) {
                  props[attrName] = val;
                }
              }
            });

            componentInstances.push({
              name,
              filePath,
              line: path.node.loc?.start?.line ?? 1,
              props
            });
          }
        },

        // Parse JSX attributes to check for inline styles
        JSXAttribute(path: any) {
          const propName = path.node.name?.name;
          
          if (propName === 'style') {
            const valueNode = path.node.value;
            if (valueNode?.type === 'JSXExpressionContainer' && valueNode.expression?.type === 'ObjectExpression') {
              valueNode.expression.properties.forEach((property: any) => {
                if (property.type === 'ObjectProperty') {
                  const key = property.key?.name || property.key?.value || 'unknown';
                  const valNode = property.value;
                  let rawVal = '';

                  if (valNode.type === 'StringLiteral') {
                    rawVal = valNode.value;
                  } else if (valNode.type === 'NumericLiteral') {
                    rawVal = String(valNode.value);
                  }

                  if (rawVal && !rawVal.includes('var(--')) {
                    const startLine = valNode.loc?.start?.line ?? 1;
                    const startCol = valNode.loc?.start?.column ?? 1;

                    violations.push({
                      component: currentComponent,
                      filePath,
                      line: startLine,
                      column: startCol,
                      property: key,
                      value: rawVal,
                      source: `${key}: ${rawVal}`,
                      violationType: 'inline-style'
                    });
                  }
                }
              });
            }
          }
        },

        // Check String Literals
        StringLiteral(path: any) {
          const value = path.node.value;
          let match;
          varRegex.lastIndex = 0;

          // 1. Look for raw CSS variables usages (e.g. var(--primary))
          while ((match = varRegex.exec(value)) !== null) {
            const tokenName = match[1];

            if (registry.get(tokenName)) {
              let usageType: UsageType = 'js-literal';
              let property = 'string';

              const jsxAttr = path.findParent((p: any) => p.isJSXAttribute());
              if (jsxAttr) {
                property = jsxAttr.node.name?.name ?? 'className';
                if (property === 'className' || property === 'class') {
                  usageType = 'tailwind';
                } else if (property === 'style') {
                  usageType = 'inline-style';
                }
              }

              usages.push({
                tokenName,
                component: currentComponent,
                filePath,
                line: path.node.loc?.start?.line ?? 1,
                column: path.node.loc?.start?.column ?? 1,
                property,
                usageType,
                source: value,
              });
            }
          }

          // 2. Look for Tailwind utility classes matching registered token names (e.g. bg-sidebar)
          const jsxAttr = path.findParent((p: any) => p.isJSXAttribute());
          const attrName = jsxAttr?.node.name?.name;
          if (attrName === 'className' || attrName === 'class') {
            self.checkClassNameString(
              value,
              path,
              registry,
              usages,
              violations,
              currentComponent,
              filePath,
              attrName,
              tailwindClasses
            );
          }
        },

        // Detect usages in template literals
        TemplateElement(path: any) {
          const value = path.node.value.raw;
          let match;
          varRegex.lastIndex = 0;

          while ((match = varRegex.exec(value)) !== null) {
            const tokenName = match[1];

            if (registry.get(tokenName)) {
              let usageType: UsageType = 'js-literal';
              let property = 'template-literal';

              const jsxAttr = path.findParent((p: any) => p.isJSXAttribute());
              if (jsxAttr) {
                property = jsxAttr.node.name?.name ?? 'className';
                if (property === 'className' || property === 'class') {
                  usageType = 'tailwind';
                } else if (property === 'style') {
                  usageType = 'inline-style';
                }
              }

              usages.push({
                tokenName,
                component: currentComponent,
                filePath,
                line: path.node.loc?.start?.line ?? 1,
                column: path.node.loc?.start?.column ?? 1,
                property,
                usageType,
                source: value,
              });
            }
          }

          // Also check for Tailwind class pattern match in templates
          const jsxAttr = path.findParent((p: any) => p.isJSXAttribute());
          const attrName = jsxAttr?.node.name?.name;
          if (attrName === 'className' || attrName === 'class') {
            self.checkClassNameString(
              value,
              path,
              registry,
              usages,
              violations,
              currentComponent,
              filePath,
              attrName,
              tailwindClasses
            );
          }
        },
      });
    } catch {
      // Resilient to parser failures
    }

    return { usages, violations, tailwindClasses, componentInstances };
  }

  /**
   * Helper to parse class string name mappings
   */
  private checkClassNameString(
    value: string,
    path: any,
    registry: TokenRegistry,
    usages: TokenUsage[],
    violations: HardcodedViolation[],
    currentComponent: string,
    filePath: string,
    attrName: string,
    tailwindClasses: any[]
  ): void {
    const classes = value.split(/\s+/);
    const prefixRegex = this.tailwindPrefixRegex;
    const tailwindArbitraryHardcoded = this.tailwindArbitraryHardcoded;
    const tailwindSimpleHardcoded = this.tailwindSimpleHardcoded;

    classes.forEach((cls: string) => {
      if (cls.includes('var(--')) return;

      // 1. Check if class name references a registered token (e.g. bg-sidebar -> sidebar)
      const tokenMatch = cls.match(prefixRegex);
      if (tokenMatch) {
        const tokenName = tokenMatch[2];
        if (registry.get(tokenName)) {
          usages.push({
            tokenName,
            component: currentComponent,
            filePath,
            line: path.node.loc?.start?.line ?? 1,
            column: path.node.loc?.start?.column ?? 1,
            property: attrName,
            usageType: 'tailwind',
            source: cls,
          });
          return;
        }
      }

      // 2. Otherwise flag as hardcoded violation if matching patterns
      if (tailwindArbitraryHardcoded.test(cls) || tailwindSimpleHardcoded.test(cls)) {
        violations.push({
          component: currentComponent,
          filePath,
          line: path.node.loc?.start?.line ?? 1,
          column: path.node.loc?.start?.column ?? 1,
          property: attrName,
          value: cls,
          source: value,
          violationType: 'tailwind'
        });
        return;
      }

      // 3. Log standard Tailwind utility classes (like p-4, gap-4, text-sm, bg-red, etc.)
      if (!cls.includes('[') && !cls.includes('var(') && cls.trim().length > 0) {
        const tailwindUtilityPattern = /^(p|px|py|pt|pb|pl|pr|m|mx|my|mt|mb|ml|mr|gap|bg|text|border|rounded|w-|h-|leading|tracking|font)-/;
        if (tailwindUtilityPattern.test(cls)) {
          tailwindClasses.push({
            className: cls,
            filePath,
            line: path.node.loc?.start?.line ?? 1,
            component: currentComponent
          });
        }
      }
    });
  }
}
