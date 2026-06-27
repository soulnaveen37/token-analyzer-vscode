export interface DesignToken {
  /**
   * Fully qualified path of the token (e.g., 'colors.primary.main').
   */
  name: string;

  /**
   * The actual value of the token (e.g., '#0070f3', '16px').
   */
  value: string;

  /**
   * Optional description of the token's purpose.
   */
  description?: string;

  /**
   * Category of token (e.g. 'color', 'spacing', 'typography').
   */
  category: string;
}

export interface TokenUsage {
  /**
   * The token being used.
   */
  tokenName: string;

  /**
   * The file where the token usage was detected.
   */
  filePath: string;

  /**
   * The line number where the usage was detected.
   */
  line: number;

  /**
   * The character position on the line where the usage started.
   */
  column: number;

  /**
   * The code snippet showing the token usage.
   */
  context: string;
}
