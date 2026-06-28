import * as vscode from 'vscode';
import * as path from 'path';
import * as fs from 'fs/promises';
import { existsSync, readFileSync } from 'fs';
import { ExtensionAnalyzerService } from '../services/analyzer.service.js';

export class DashboardWebviewPanel {
  public static currentPanel: DashboardWebviewPanel | undefined;
  private readonly panel: vscode.WebviewPanel;
  private readonly extensionUri: vscode.Uri;
  private disposables: vscode.Disposable[] = [];

  private constructor(panel: vscode.WebviewPanel, extensionUri: vscode.Uri, workspaceDir: string) {
    this.panel = panel;
    this.extensionUri = extensionUri;

    // Load initial HTML content
    this.updateHtmlContent(workspaceDir);

    // Dispose listener
    this.panel.onDidDispose(() => this.dispose(), null, this.disposables);

    // Asynchronous message listener (IPC Bridge)
    this.panel.webview.onDidReceiveMessage(
      async (message) => {
        switch (message.command) {
          case 'getReport':
            try {
              const { payload } = await ExtensionAnalyzerService.executeScan(workspaceDir);
              this.panel.webview.postMessage({ command: 'syncReport', data: payload });
            } catch (err: any) {
              vscode.window.showErrorMessage(`Failed to retrieve report data: ${err.message}`);
            }
            break;

          case 'refactor':
            try {
              // Call API route handler in-process or rewrite directly
              const { filePath, line, oldValue, replacementToken } = message.payload;
              const absPath = path.isAbsolute(filePath) ? filePath : path.resolve(workspaceDir, filePath);
              if (existsSync(absPath)) {
                const content = await fs.readFile(absPath, 'utf-8');
                const lines = content.split('\n');
                const idx = line - 1;
                if (idx >= 0 && idx < lines.length) {
                  lines[idx] = lines[idx].replace(oldValue, `var(--${replacementToken})`);
                  await fs.writeFile(absPath, lines.join('\n'), 'utf-8');
                  vscode.window.showInformationMessage(`Refactored line successfully: Replaced with --${replacementToken}`);
                  
                  // Re-run scan to sync update
                  const { payload } = await ExtensionAnalyzerService.executeScan(workspaceDir);
                  this.panel.webview.postMessage({ command: 'syncReport', data: payload });
                }
              }
            } catch (err: any) {
              vscode.window.showErrorMessage(`Refactoring failed: ${err.message}`);
            }
            break;
        }
      },
      null,
      this.disposables
    );
  }

  public static createOrShow(extensionUri: vscode.Uri, workspaceDir: string) {
    const column = vscode.window.activeTextEditor ? vscode.window.activeTextEditor.viewColumn : undefined;

    if (DashboardWebviewPanel.currentPanel) {
      DashboardWebviewPanel.currentPanel.panel.reveal(column);
      return;
    }

    const panel = vscode.window.createWebviewPanel(
      'tokenAnalyzerDashboard',
      'Token Analyzer Dashboard',
      column || vscode.ViewColumn.One,
      {
        enableScripts: true,
        localResourceRoots: [
          vscode.Uri.file(path.join(workspaceDir)),
          vscode.Uri.file(path.join(extensionUri.fsPath, '../dashboard/dist')),
          vscode.Uri.file(path.join(extensionUri.fsPath, 'dist'))
        ]
      }
    );

    DashboardWebviewPanel.currentPanel = new DashboardWebviewPanel(panel, extensionUri, workspaceDir);
  }

  private async updateHtmlContent(workspaceDir: string) {
    const webview = this.panel.webview;
    const distPath = path.resolve(this.extensionUri.fsPath, '../dashboard/dist');
    const htmlFilePath = path.join(distPath, 'index.html');

    if (!existsSync(htmlFilePath)) {
      webview.html = `<h3>Visual dashboard files not found. Recompile workspace bundle.</h3>`;
      return;
    }

    let htmlContent = await fs.readFile(htmlFilePath, 'utf-8');

    // Rewrite script/link relative resource paths to VS Code webview resource URIs
    const webviewResourceUri = webview.asWebviewUri(vscode.Uri.file(distPath));
    
    htmlContent = htmlContent.replace(
      /(href|src)="\/assets\/([^"]+)"/g,
      (match, prop, assetName) => {
        const fileUri = webview.asWebviewUri(vscode.Uri.file(path.join(distPath, 'assets', assetName)));
        return `${prop}="${fileUri.toString()}"`;
      }
    );

    webview.html = htmlContent;
  }

  public dispose() {
    DashboardWebviewPanel.currentPanel = undefined;
    this.panel.dispose();
    while (this.disposables.length) {
      const x = this.disposables.pop();
      if (x) {
        x.dispose();
      }
    }
  }
}
