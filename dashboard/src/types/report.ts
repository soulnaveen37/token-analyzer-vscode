export interface ReportSummary {
  totalTokens: number;
  usedTokens: number;
  unusedTokens: number;
  duplicateValues: number;
  hardcodedColors: number;
  hardcodedSpacing: number;
  hardcodedRadius: number;
  hardcodedTypography: number;
  filesScanned: number;
  componentsScanned: number;
  totalViolations: number;
}

export interface ReportToken {
  name: string;
  value: string;
  category: string;
  sourceFile: string;
  lineNumber: number;
  columnNumber: number;
  tokenType: string;
  originalDeclaration: string;
  values?: string[];
}

export interface ReportUsage {
  tokenName: string;
  component: string;
  filePath: string;
  line: number;
  column: number;
  property: string;
  usageType: string;
  source: string;
}

export interface ReportViolation {
  ruleName: string;
  severity: string;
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

export interface ReportDuplicateGroup {
  value: string;
  tokens: string[];
}

export interface ReportData {
  timestamp: string;
  targetDirectory: string;
  summary: ReportSummary;
  tokens: ReportToken[];
  usages: ReportUsage[];
  violations: ReportViolation[];
  unusedTokens: ReportViolation[];
  duplicateValues: ReportDuplicateGroup[];
}
