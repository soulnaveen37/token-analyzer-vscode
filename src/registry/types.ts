export type TokenCategory =
  | 'color'
  | 'spacing'
  | 'typography'
  | 'radius'
  | 'shadow'
  | 'opacity'
  | 'animation'
  | 'border'
  | 'unknown';

export type TokenSourceType = 'css' | 'scss' | 'json';

export interface DesignTokenDefinition {
  name: string;
  value: string;
  category: TokenCategory;
  sourceFile: string;
  lineNumber: number;
  columnNumber: number;
  tokenType: TokenSourceType;
  originalDeclaration: string;
  values?: string[];
}

export interface DuplicateValueGroup {
  value: string;
  tokens: string[];
}
