export type UsageType = 'css' | 'tailwind' | 'inline-style' | 'js-literal' | 'styled-components';

export interface TokenUsage {
  tokenName: string;
  component: string; // React component name (or 'Global' / 'Unknown')
  filePath: string;
  line: number;
  column: number;
  property: string; // CSS property name (e.g. 'background', 'className')
  usageType: UsageType;
  source: string; // Exact code snippet showing the usage
}

export interface HardcodedViolation {
  component: string;
  filePath: string;
  line: number;
  column: number;
  property: string; // e.g., 'background', 'padding', 'margin'
  value: string; // e.g. '#464646', '16px'
  source: string;
  violationType: 'css' | 'tailwind' | 'inline-style';
}

export interface AnalysisResult {
  usages: TokenUsage[];
  violations: HardcodedViolation[];
  tailwindClasses?: { className: string; filePath: string; line: number; component: string }[];
  componentInstances?: { name: string; filePath: string; line: number; props: Record<string, string> }[];
}

export interface TokenUsageReport {
  tokenName: string;
  usageCount: number;
  components: string[];
  files: string[];
}

export interface ComponentUsageReport {
  componentName: string;
  tokens: string[];
  usageCount: number;
}
