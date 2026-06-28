import * as vscode from 'vscode';

export class ExtensionDiagnosticsManager {
  private diagnosticCollection: vscode.DiagnosticCollection;

  constructor() {
    this.diagnosticCollection = vscode.languages.createDiagnosticCollection('token-analyzer');
  }

  /**
   * Publishes the violations report to the VS Code Problems panel.
   */
  updateDiagnostics(violations: any[]) {
    this.diagnosticCollection.clear();

    const diagnosticsByFile = new Map<string, vscode.Diagnostic[]>();

    violations.forEach((v) => {
      if (!v.filePath) return;

      const fileUri = vscode.Uri.file(v.filePath);
      const fileKey = fileUri.toString();

      // Convert line/col (1-indexed) to VS Code ranges (0-indexed)
      const line = Math.max(0, (v.line ?? 1) - 1);
      const col = Math.max(0, (v.column ?? 1) - 1);
      
      const range = new vscode.Range(
        new vscode.Position(line, col),
        new vscode.Position(line, col + (v.currentValue ? v.currentValue.length : 15))
      );

      let severity = vscode.DiagnosticSeverity.Warning;
      if (v.severity === 'error' || v.severity === 'critical') {
        severity = vscode.DiagnosticSeverity.Error;
      } else if (v.severity === 'info') {
        severity = vscode.DiagnosticSeverity.Information;
      }

      const diagnostic = new vscode.Diagnostic(
        range,
        `${v.message}. ${v.suggestion || ''}`,
        severity
      );
      diagnostic.source = 'Design Token Analyzer';
      diagnostic.code = v.ruleName;

      const list = diagnosticsByFile.get(fileKey) || [];
      list.push(diagnostic);
      diagnosticsByFile.set(fileKey, list);
    });

    diagnosticsByFile.forEach((diagnostics, fileKey) => {
      this.diagnosticCollection.set(vscode.Uri.parse(fileKey), diagnostics);
    });
  }

  clearDiagnostics() {
    this.diagnosticCollection.clear();
  }

  dispose() {
    this.diagnosticCollection.dispose();
  }
}
