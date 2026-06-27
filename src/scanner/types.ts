export interface ScannerOptions {
  workspaceRoot: string;
  includes?: string[];
  excludes?: string[];
}

export interface ScannedFile {
  relativePath: string;
  absolutePath: string;
  extension: string;
  size: number;
}

export interface ScannerResult {
  files: ScannedFile[];
  totalCount: number;
  scanTimeMs: number;
}
