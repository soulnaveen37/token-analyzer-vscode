import { describe, it, expect, beforeEach } from 'vitest';
import { TokenRegistry } from '../../src/registry/token-registry.js';
import { UsageRegistry } from '../../src/analyzer/usage-registry.js';
import { ValidationEngine } from '../../src/validation/validation-engine.js';
import { ValidationContext } from '../../src/validation/types.js';

describe('ValidationEngine & Rules', () => {
  let tokenRegistry: TokenRegistry;
  let usageRegistry: UsageRegistry;
  let validationContext: ValidationContext;

  beforeEach(() => {
    tokenRegistry = new TokenRegistry();
    usageRegistry = new UsageRegistry();
    validationContext = {
      tokenRegistry,
      usageRegistry,
    };
  });

  it('should detect unused tokens and group them as warnings', async () => {
    tokenRegistry.register({
      name: 'bg-9',
      value: '#232323',
      category: 'color',
      sourceFile: 'tokens.css',
      lineNumber: 1,
      columnNumber: 1,
      tokenType: 'css',
      originalDeclaration: '--bg-9: #232323',
    });

    const engine = new ValidationEngine();
    const results = await engine.validate(validationContext);

    const unused = results.find(r => r.ruleName === 'Unused Token');
    expect(unused).toBeDefined();
    expect(unused?.severity).toBe('warning');
    expect(unused?.tokenName).toBe('bg-9');
  });

  it('should flag duplicate token values as info', async () => {
    tokenRegistry.register({
      name: 'primary',
      value: '#0066FF',
      category: 'color',
      sourceFile: 'tokens.css',
      lineNumber: 1,
      columnNumber: 1,
      tokenType: 'css',
      originalDeclaration: '--primary: #0066FF',
    });

    tokenRegistry.register({
      name: 'brand-blue',
      value: '#0066FF',
      category: 'color',
      sourceFile: 'tokens.css',
      lineNumber: 2,
      columnNumber: 1,
      tokenType: 'css',
      originalDeclaration: '--brand-blue: #0066FF',
    });

    const engine = new ValidationEngine();
    const results = await engine.validate(validationContext);

    const dup = results.find(r => r.ruleName === 'Duplicate Token Value');
    expect(dup).toBeDefined();
    expect(dup?.severity).toBe('info');
    expect(dup?.currentValue).toBe('#0066ff');
  });

  it('should detect hardcoded colors and suggest matching token', async () => {
    // Register color token
    tokenRegistry.register({
      name: 'bg-4',
      value: '#464646',
      category: 'color',
      sourceFile: 'tokens.css',
      lineNumber: 1,
      columnNumber: 1,
      tokenType: 'css',
      originalDeclaration: '--bg-4: #464646',
    });

    // Register a valid usage so it is not flagged as unused
    usageRegistry.register({
      tokenName: 'bg-4',
      component: 'Button',
      filePath: 'Button.tsx',
      line: 3,
      column: 3,
      property: 'className',
      usageType: 'tailwind',
      source: 'bg-[var(--bg-4)]',
    });

    // Record violation
    usageRegistry.registerViolation({
      component: 'Button',
      filePath: 'Button.tsx',
      line: 4,
      column: 4,
      property: 'background',
      value: '#464646',
      source: 'background: #464646',
      violationType: 'css',
    });

    const engine = new ValidationEngine();
    const results = await engine.validate(validationContext);

    const colorRule = results.find(r => r.ruleName === 'Hardcoded Color');
    expect(colorRule).toBeDefined();
    expect(colorRule?.severity).toBe('error');
    expect(colorRule?.expectedToken).toBe('bg-4');
    expect(colorRule?.suggestion).toContain('var(--bg-4)');
  });

  it('should detect hardcoded spacing dimensions and suggest token', async () => {
    tokenRegistry.register({
      name: 'spacing-md',
      value: '16px',
      category: 'spacing',
      sourceFile: 'tokens.css',
      lineNumber: 1,
      columnNumber: 1,
      tokenType: 'css',
      originalDeclaration: '--spacing-md: 16px',
    });

    usageRegistry.register({
      tokenName: 'spacing-md',
      component: 'Card',
      filePath: 'Card.tsx',
      line: 2,
      column: 2,
      property: 'className',
      usageType: 'tailwind',
      source: 'p-[var(--spacing-md)]',
    });

    usageRegistry.registerViolation({
      component: 'Card',
      filePath: 'Card.tsx',
      line: 3,
      column: 3,
      property: 'className',
      value: 'p-[16px]',
      source: 'p-[16px]',
      violationType: 'tailwind',
    });

    const engine = new ValidationEngine();
    const results = await engine.validate(validationContext);

    const spacingRule = results.find(r => r.ruleName === 'Hardcoded Spacing');
    expect(spacingRule).toBeDefined();
    expect(spacingRule?.severity).toBe('error');
    expect(spacingRule?.expectedToken).toBe('spacing-md');
  });

  it('should support disabling validation rules in engine config', async () => {
    // Register unused token
    tokenRegistry.register({
      name: 'bg-9',
      value: '#232323',
      category: 'color',
      sourceFile: 'tokens.css',
      lineNumber: 1,
      columnNumber: 1,
      tokenType: 'css',
      originalDeclaration: '--bg-9: #232323',
    });

    // Disable unused token rule
    const engine = new ValidationEngine({
      rules: {
        'unused-token': { enabled: false },
        'duplicate-value': { enabled: true },
      },
    });

    const results = await engine.validate(validationContext);
    const unused = results.find(r => r.ruleName === 'Unused Token');
    expect(unused).toBeUndefined(); // Should be skipped
  });
});
