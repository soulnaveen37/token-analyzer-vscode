import * as vscode from 'vscode';

export class ExtensionQuickFixProvider implements vscode.CodeActionProvider {
  private activePayload: any = null;

  updatePayload(payload: any) {
    this.activePayload = payload;
  }

  provideCodeActions(
    document: vscode.TextDocument,
    range: vscode.Range | vscode.Selection,
    context: vscode.CodeActionContext,
    token: vscode.CancellationToken
  ): vscode.ProviderResult<vscode.CodeAction[]> {
    if (!this.activePayload || !this.activePayload.allValidationResults) return [];

    const fileUri = document.uri.toString();
    const violations = this.activePayload.allValidationResults.filter((v: any) => {
      try {
        return vscode.Uri.file(v.filePath).toString() === fileUri;
      } catch {
        return false;
      }
    });

    const actions: vscode.CodeAction[] = [];

    context.diagnostics.forEach((diagnostic) => {
      // Find matching violation in the coordinates of the diagnostic
      const match = violations.find((v: any) => {
        const line = Math.max(0, (v.line ?? 1) - 1);
        const col = Math.max(0, (v.column ?? 1) - 1);
        const vRange = new vscode.Range(
          new vscode.Position(line, col),
          new vscode.Position(line, col + (v.currentValue ? v.currentValue.length : 15))
        );
        return vRange.intersection(diagnostic.range) !== undefined;
      });

      if (match && match.expectedToken) {
        let replacementText = `var(--${match.expectedToken})`;
        
        // Resolve replacement for Tailwind classes
        if (match.property === 'className' || match.property === 'class') {
          const rawVal = match.currentValue;
          const prefix = rawVal.split('[')[0]; // e.g. "bg-" or "p-"
          replacementText = `${prefix}${match.expectedToken}`;
        }

        const action = new vscode.CodeAction(
          `Fix styling: Use --${match.expectedToken}`,
          vscode.CodeActionKind.QuickFix
        );
        
        const edit = new vscode.WorkspaceEdit();
        edit.replace(document.uri, diagnostic.range, replacementText);
        action.edit = edit;
        action.diagnostics = [diagnostic];
        action.isPreferred = true;

        actions.push(action);
      }
    });

    return actions;
  }
}
