import * as vscode from 'vscode';

export class ExtensionDecorationsManager {
  private decorationType: vscode.TextEditorDecorationType;

  constructor() {
    this.decorationType = vscode.window.createTextEditorDecorationType({
      borderWidth: '1px',
      borderStyle: 'dashed',
      borderColor: '#f59e0b',
      backgroundColor: 'rgba(245, 158, 11, 0.08)',
      overviewRulerColor: '#f59e0b',
      overviewRulerLane: vscode.OverviewRulerLane.Right,
    });
  }

  /**
   * Highlights hardcoded styling values inside the active editor.
   */
  updateDecorations(editor: vscode.TextEditor, violations: any[]) {
    if (!editor) return;

    const fileUri = editor.document.uri;
    const fileViolations = violations.filter((v) => {
      try {
        return vscode.Uri.file(v.filePath).toString() === fileUri.toString();
      } catch {
        return false;
      }
    });

    const decorations: vscode.DecorationOptions[] = fileViolations.map((v) => {
      const line = Math.max(0, (v.line ?? 1) - 1);
      const col = Math.max(0, (v.column ?? 1) - 1);
      const range = new vscode.Range(
        new vscode.Position(line, col),
        new vscode.Position(line, col + (v.currentValue ? v.currentValue.length : 15))
      );

      return {
        range,
        hoverMessage: new vscode.MarkdownString(`⚠️ **Design Token Violation**\n\n* **Value**: \`${v.currentValue}\`\n* **Suggestion**: ${v.suggestion || 'Use a token instead'}`),
      };
    });

    editor.setDecorations(this.decorationType, decorations);
  }

  clearDecorations(editor: vscode.TextEditor) {
    if (editor) {
      editor.setDecorations(this.decorationType, []);
    }
  }

  dispose() {
    this.decorationType.dispose();
  }
}
