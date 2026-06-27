import { DesignTokenDefinition } from '../registry/types.js';

export interface TokenParser {
  /**
   * Parses the file content and extracts design tokens.
   * @param filePath Absolute path of the file.
   * @param content File contents string.
   */
  parse(filePath: string, content: string): Promise<DesignTokenDefinition[]>;
}
