import { describe, it, expect, beforeEach } from 'vitest';
import { TokenRegistry } from '../../src/registry/token-registry.js';
import { ReactUsageVisitor } from '../../src/analyzer/visitors/react-visitor.js';
import { CssUsageVisitor } from '../../src/analyzer/visitors/css-visitor.js';

describe('Token Usage Visitors', () => {
  let registry: TokenRegistry;
  let reactVisitor: ReactUsageVisitor;
  let cssVisitor: CssUsageVisitor;

  beforeEach(() => {
    registry = new TokenRegistry();
    reactVisitor = new ReactUsageVisitor();
    cssVisitor = new CssUsageVisitor();

    // Register active design tokens
    registry.register({
      name: 'bg-4',
      value: '#464646',
      category: 'color',
      sourceFile: 'tokens.css',
      lineNumber: 2,
      columnNumber: 5,
      tokenType: 'css',
      originalDeclaration: '--bg-4: #464646',
    });

    registry.register({
      name: 'spacing-md',
      value: '16px',
      category: 'spacing',
      sourceFile: 'tokens.css',
      lineNumber: 3,
      columnNumber: 5,
      tokenType: 'css',
      originalDeclaration: '--spacing-md: 16px',
    });
  });

  it('should detect CSS variable usage and hardcoded values in declarations', async () => {
    const css = `
      .card {
        background: var(--bg-4);
        margin: var(--spacing-md);
        padding: 24px;
        color: #ff0000;
      }
    `;

    const { usages, violations } = await cssVisitor.visit('styles.css', css, registry);
    expect(usages.length).toBe(2);

    const bgUsage = usages.find(u => u.tokenName === 'bg-4');
    expect(bgUsage).toBeDefined();
    expect(bgUsage?.property).toBe('background');
    expect(bgUsage?.usageType).toBe('css');

    // Violations check
    expect(violations.length).toBe(2);
    const paddingViolation = violations.find(v => v.property === 'padding');
    expect(paddingViolation).toBeDefined();
    expect(paddingViolation?.value).toBe('24px');
  });

  it('should detect Tailwind usages and hardcoded class declarations', async () => {
    const code = `
      export function Button() {
        return (
          <button className="px-4 bg-[var(--bg-4)] text-white w-[20px] m-2" />
        );
      }
    `;

    const { usages, violations } = await reactVisitor.visit('Button.tsx', code, registry);
    expect(usages.length).toBe(1);
    expect(usages[0].tokenName).toBe('bg-4');
    expect(usages[0].component).toBe('Button');
    expect(usages[0].usageType).toBe('tailwind');

    // Arbitrary w-[20px] and standard m-2 should be flagged as hardcoded violations
    expect(violations.length).toBe(3); // px-4, w-[20px], m-2
    const wViolation = violations.find(v => v.value === 'w-[20px]');
    expect(wViolation).toBeDefined();
  });

  it('should detect inline style object usages and hardcoded assignments', async () => {
    const code = `
      const Card = () => {
        return (
          <div style={{ padding: "var(--spacing-md)", background: "#ffffff", borderRadius: 8 }} />
        );
      };
    `;

    const { usages, violations } = await reactVisitor.visit('Card.tsx', code, registry);
    expect(usages.length).toBe(1);
    expect(usages[0].tokenName).toBe('spacing-md');

    // Hardcoded backgrounds and border-radius should be caught
    expect(violations.length).toBe(2);
    const bgViolation = violations.find(v => v.property === 'background');
    expect(bgViolation).toBeDefined();
    expect(bgViolation?.value).toBe('#ffffff');
  });

  it('should track correct components when multiple exist in a single file', async () => {
    const code = `
      export function Header() {
        return <header className="p-[var(--spacing-md)]" />;
      }

      export class Footer extends React.Component {
        render() {
          return <footer className="bg-[var(--bg-4)]" />;
        }
      }
    `;

    const { usages } = await reactVisitor.visit('Layout.tsx', code, registry);
    expect(usages.length).toBe(2);

    const headerUsage = usages.find(u => u.component === 'Header');
    expect(headerUsage).toBeDefined();
    expect(headerUsage?.tokenName).toBe('spacing-md');

    const footerUsage = usages.find(u => u.component === 'Footer');
    expect(footerUsage).toBeDefined();
    expect(footerUsage?.tokenName).toBe('bg-4');
  });
});
