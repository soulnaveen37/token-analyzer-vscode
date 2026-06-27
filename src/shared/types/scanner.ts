import { TokenUsage } from './token.js';

export interface ScanResult {
  /**
   * The list of files scanned during the execution.
   */
  scannedFiles: string[];

  /**
   * Detected usages of design tokens.
   */
  usages: TokenUsage[];

  /**
   * Potential styling violations (e.g. hardcoded colors).
   */
  violations: Violation[];
}

export interface Violation {
  ruleId: string;
  message: string;
  filePath: string;
  line: number;
  column: number;
  severity: 'error' | 'warn';
  fix?: string;
}
