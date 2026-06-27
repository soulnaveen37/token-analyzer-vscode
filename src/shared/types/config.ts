export type RuleSeverity = 'error' | 'warn' | 'off';

export interface RuleDefinition {
  id: string;
  description: string;
  defaultSeverity: RuleSeverity;
}

export interface AnalyzerConfig {
  workspaceRoot: string;
  includes: string[];
  excludes: string[];
  tokenDefinitionPath: string;
  rules: Record<string, RuleSeverity>;
}
