import { describe, it, expect, beforeEach } from 'vitest';
import { TokenRegistry } from '../../src/registry/token-registry.js';
import { CssParser } from '../../src/parser/css-parser.js';

describe('TokenRegistry & CssParser', () => {
  let registry: TokenRegistry;
  let parser: CssParser;

  beforeEach(() => {
    registry = new TokenRegistry();
    parser = new CssParser();
  });

  it('should parse valid CSS variables and register them correctly', async () => {
    const cssContent = `
      :root {
        --bg-4: #464646;
        --spacing-md: 16px;
      }
    `;

    const parsedTokens = await parser.parse('tokens.css', cssContent);
    expect(parsedTokens.length).toBe(2);

    for (const t of parsedTokens) {
      registry.register(t);
    }

    expect(registry.size).toBe(2);

    const bg4 = registry.get('bg-4');
    expect(bg4).toBeDefined();
    expect(bg4?.value).toBe('#464646');
    expect(bg4?.category).toBe('color');

    const spacingMd = registry.get('spacing-md');
    expect(spacingMd).toBeDefined();
    expect(spacingMd?.value).toBe('16px');
    expect(spacingMd?.category).toBe('spacing');
  });

  it('should return empty list for empty CSS content', async () => {
    const parsedTokens = await parser.parse('empty.css', '');
    expect(parsedTokens.length).toBe(0);
  });

  it('should throw syntax error for invalid CSS', async () => {
    const invalidCss = `
      :root {
        --bg-4: #464646
    `; // missing closing brace
    await expect(parser.parse('invalid.css', invalidCss)).rejects.toThrow();
  });

  it('should support duplicate token names for multi-theme variables', () => {
    const token1 = {
      name: 'primary',
      value: '#0066FF',
      category: 'color' as const,
      sourceFile: 'file1.css',
      lineNumber: 2,
      columnNumber: 5,
      tokenType: 'css' as const,
      originalDeclaration: '--primary: #0066FF',
    };

    const token2 = {
      name: 'primary',
      value: '#0055EE',
      category: 'color' as const,
      sourceFile: 'file2.css',
      lineNumber: 4,
      columnNumber: 5,
      tokenType: 'css' as const,
      originalDeclaration: '--primary: #0055EE',
    };

    registry.register(token1);
    registry.register(token2);

    expect(registry.size).toBe(1);
    const resolved = registry.get('primary');
    expect(resolved).toBeDefined();
    expect(resolved?.values).toContain('#0066FF');
    expect(resolved?.values).toContain('#0055EE');
  });

  it('should detect and warn duplicate values but allow registration', () => {
    const token1 = {
      name: 'brand-blue',
      value: '#0066FF',
      category: 'color' as const,
      sourceFile: 'file1.css',
      lineNumber: 2,
      columnNumber: 5,
      tokenType: 'css' as const,
      originalDeclaration: '--brand-blue: #0066FF',
    };

    const token2 = {
      name: 'accent-primary',
      value: '#0066FF',
      category: 'color' as const,
      sourceFile: 'file1.css',
      lineNumber: 3,
      columnNumber: 5,
      tokenType: 'css' as const,
      originalDeclaration: '--accent-primary: #0066FF',
    };

    registry.register(token1);
    registry.register(token2);

    expect(registry.size).toBe(2);
    const duplicates = registry.getDuplicateValues();
    expect(duplicates.length).toBe(1);
    expect(duplicates[0].value).toBe('#0066ff');
    expect(duplicates[0].tokens).toContain('brand-blue');
    expect(duplicates[0].tokens).toContain('accent-primary');
  });
});
