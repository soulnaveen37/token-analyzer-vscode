import * as vscode from 'vscode';

export class ExtensionHoverProvider implements vscode.HoverProvider {
  private activePayload: any = null;

  updatePayload(payload: any) {
    this.activePayload = payload;
  }

  provideHover(
    document: vscode.TextDocument,
    position: vscode.Position,
    token: vscode.CancellationToken
  ): vscode.ProviderResult<vscode.Hover> {
    if (!this.activePayload || !this.activePayload.allValidationResults) return null;

    const fileUri = document.uri.toString();
    const violations = this.activePayload.allValidationResults.filter((v: any) => {
      try {
        return vscode.Uri.file(v.filePath).toString() === fileUri;
      } catch {
        return false;
      }
    });

    // Find if hover position intersects any violation range
    const activeViolation = violations.find((v: any) => {
      const line = Math.max(0, (v.line ?? 1) - 1);
      const col = Math.max(0, (v.column ?? 1) - 1);
      const range = new vscode.Range(
        new vscode.Position(line, col),
        new vscode.Position(line, col + (v.currentValue ? v.currentValue.length : 15))
      );
      return range.contains(position);
    });

    if (!activeViolation) return null;

    const mdString = new vscode.MarkdownString();
    mdString.appendMarkdown(`### Design Token Suggestion\n\n`);
    mdString.appendMarkdown(`Value **"${activeViolation.currentValue}"** is hardcoded.\n\n`);
    
    if (activeViolation.expectedToken) {
      mdString.appendMarkdown(`💡 **Recommendation**: Use token \`var(--${activeViolation.expectedToken})\`\n`);
    } else {
      mdString.appendMarkdown(`⚠️ **Recommendation**: ${activeViolation.suggestion}\n`);
    }

    return new vscode.Hover(mdString);
  }
}
