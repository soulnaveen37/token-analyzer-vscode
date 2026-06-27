import { TokenUsage, TokenUsageReport, ComponentUsageReport, HardcodedViolation } from './types.js';

export class UsageRegistry {
  private usages: TokenUsage[] = [];
  private violations: HardcodedViolation[] = [];
  private tailwindClasses: any[] = [];
  private componentInstances: any[] = [];

  /**
   * Registers a token usage.
   */
  register(usage: TokenUsage): void {
    this.usages.push(usage);
  }

  /**
   * Registers a hardcoded styling violation.
   */
  registerViolation(violation: HardcodedViolation): void {
    this.violations.push(violation);
  }

  registerTailwindClass(cls: any): void {
    this.tailwindClasses.push(cls);
  }

  registerComponentInstance(inst: any): void {
    this.componentInstances.push(inst);
  }

  getTailwindClasses(): any[] {
    return this.tailwindClasses;
  }

  getComponentInstances(): any[] {
    return this.componentInstances;
  }

  /**
   * Returns all recorded violations.
   */
  getViolations(): HardcodedViolation[] {
    return this.violations;
  }

  /**
   * Returns all recorded usages.
   */
  getAll(): TokenUsage[] {
    return this.usages;
  }

  /**
   * Returns all usages grouped by Token Name.
   */
  getUsagesByToken(tokenName: string): TokenUsage[] {
    return this.usages.filter((u) => u.tokenName === tokenName);
  }

  /**
   * Returns all usages grouped by Component Name.
   */
  getUsagesByComponent(componentName: string): TokenUsage[] {
    return this.usages.filter((u) => u.component === componentName);
  }

  /**
   * Returns all usages grouped by File Path.
   */
  getUsagesByFile(filePath: string): TokenUsage[] {
    return this.usages.filter((u) => u.filePath === filePath);
  }

  /**
   * Generates reports grouped by Design Token.
   */
  getTokenReports(): TokenUsageReport[] {
    const tokenGroups = new Map<string, TokenUsage[]>();

    this.usages.forEach((u) => {
      if (!tokenGroups.has(u.tokenName)) {
        tokenGroups.set(u.tokenName, []);
      }
      tokenGroups.get(u.tokenName)!.push(u);
    });

    const reports: TokenUsageReport[] = [];
    for (const [tokenName, list] of tokenGroups.entries()) {
      const components = Array.from(new Set(list.map((u) => u.component)));
      const files = Array.from(new Set(list.map((u) => u.filePath)));
      reports.push({
        tokenName,
        usageCount: list.length,
        components,
        files,
      });
    }

    return reports.sort((a, b) => b.usageCount - a.usageCount);
  }

  /**
   * Generates reports grouped by Component.
   */
  getComponentReports(): ComponentUsageReport[] {
    const componentGroups = new Map<string, TokenUsage[]>();

    this.usages.forEach((u) => {
      if (!componentGroups.has(u.component)) {
        componentGroups.set(u.component, []);
      }
      componentGroups.get(u.component)!.push(u);
    });

    const reports: ComponentUsageReport[] = [];
    for (const [componentName, list] of componentGroups.entries()) {
      const tokens = Array.from(new Set(list.map((u) => u.tokenName)));
      reports.push({
        componentName,
        tokens,
        usageCount: list.length,
      });
    }

    return reports.sort((a, b) => b.usageCount - a.usageCount);
  }

  /**
   * Returns the count of registered usages.
   */
  get size(): number {
    return this.usages.length;
  }

  /**
   * Clears all recorded usages.
   */
  clear(): void {
    this.usages = [];
  }
}
