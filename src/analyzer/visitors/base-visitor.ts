import { TokenRegistry } from '../../registry/token-registry.js';
import { AnalysisResult } from '../types.js';

export interface UsageVisitor {
  /**
   * Scans a file's code content and returns detected token usages and hardcoded violations.
   */
  visit(filePath: string, content: string, registry: TokenRegistry): Promise<AnalysisResult>;
}
