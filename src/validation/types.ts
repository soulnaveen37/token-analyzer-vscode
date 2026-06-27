import { TokenRegistry } from '../registry/token-registry.js';
import { UsageRegistry } from '../analyzer/usage-registry.js';

import { Config } from '../cli/config-loader.js';

export type Severity = 'info' | 'warning' | 'error' | 'critical';

export interface ValidationContext {
  tokenRegistry: TokenRegistry;
  usageRegistry: UsageRegistry;
  config?: Config;
}

export interface ValidationResult {
  ruleName: string;
  severity: Severity;
  category: string;
  message: string;
  suggestion?: string;
  filePath?: string;
  line?: number;
  column?: number;
  component?: string;
  tokenName?: string;
  currentValue?: string;
  expectedToken?: string;
}

export interface ValidationRule {
  id: string;
  name: string;
  description: string;
  defaultSeverity: Severity;
  run(context: ValidationContext): Promise<ValidationResult[]>;
}

export interface ValidationEngineConfig {
  rules: Record<string, { enabled: boolean; severity?: Severity }>;
}
