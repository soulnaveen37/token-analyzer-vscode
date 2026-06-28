import * as vscode from 'vscode';
import { ExtensionAnalyzerService } from './services/analyzer.service.js';
import { ExtensionDiagnosticsManager } from './diagnostics/diagnostics.manager.js';
import { ExtensionDecorationsManager } from './decorations/decorations.manager.js';
import { ExtensionHoverProvider } from './providers/hover.provider.js';
import { ExtensionQuickFixProvider } from './providers/quickfix.provider.js';
import { NavigationTreeProvider, StatusTreeProvider } from './views/sidebar.tree.js';
import { DashboardWebviewPanel } from './webview/dashboard.webview.js';

let diagnosticsManager: ExtensionDiagnosticsManager;
let decorationsManager: ExtensionDecorationsManager;
let hoverProvider: ExtensionHoverProvider;
let quickFixProvider: ExtensionQuickFixProvider;
let statusTreeProvider: StatusTreeProvider;
let statusBarItem: vscode.StatusBarItem;

export async function activate(context: vscode.ExtensionContext) {
  const outputChannel = vscode.window.createOutputChannel('Design Token Analyzer');
  outputChannel.appendLine('Design Token Analyzer extension activating...');

  const workspaceFolders = vscode.workspace.workspaceFolders;
  if (!workspaceFolders || workspaceFolders.length === 0) {
    outputChannel.appendLine('No active workspace folders found. Extension idling.');
    return;
  }

  const workspaceRoot = workspaceFolders[0].uri.fsPath;

  // 1. Initialize Managers and Providers
  diagnosticsManager = new ExtensionDiagnosticsManager();
  decorationsManager = new ExtensionDecorationsManager();
  hoverProvider = new ExtensionHoverProvider();
  quickFixProvider = new ExtensionQuickFixProvider();
  statusTreeProvider = new StatusTreeProvider();

  // 2. Register Tree Views
  vscode.window.registerTreeDataProvider('token-analyzer-navigation', new NavigationTreeProvider());
  vscode.window.registerTreeDataProvider('token-analyzer-status', statusTreeProvider);

  // 3. Register Hover & Code Action Providers
  const documentSelectors = [
    { scheme: 'file', language: 'typescriptreact' },
    { scheme: 'file', language: 'javascriptreact' },
    { scheme: 'file', language: 'css' },
    { scheme: 'file', language: 'scss' }
  ];

  context.subscriptions.push(
    vscode.languages.registerHoverProvider(documentSelectors, hoverProvider),
    vscode.languages.registerCodeActionsProvider(documentSelectors, quickFixProvider, {
      providedCodeActionKinds: [vscode.CodeActionKind.QuickFix]
    })
  );

  // 4. Initialize Status Bar Item
  statusBarItem = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Right, 100);
  statusBarItem.text = '$(heart) Health: N/A';
  statusBarItem.tooltip = 'Design Token Analyzer Health Score';
  statusBarItem.command = 'token-analyzer.openDashboard';
  statusBarItem.show();
  context.subscriptions.push(statusBarItem);

  // 5. Define Scan Orchestrator
  const runScan = async (silent = false) => {
    statusBarItem.text = '$(sync~spin) Scanning...';
    if (!silent) {
      vscode.window.showInformationMessage('Design Token Analyzer: Scanning workspace files...');
    }

    try {
      const { payload } = await ExtensionAnalyzerService.executeScan(workspaceRoot);
      const metadata = await ExtensionAnalyzerService.detectProjectMetadata(workspaceRoot);

      // Update Diagnostics & Problems panel
      diagnosticsManager.updateDiagnostics(payload.allValidationResults);

      // Update Hover/QuickFix Providers
      hoverProvider.updatePayload(payload);
      quickFixProvider.updatePayload(payload);

      // Update Sidebar status elements
      statusTreeProvider.updateStatus(
        payload.summary.healthScore,
        metadata.frameworks.join(', '),
        payload.summary.totalViolations
      );

      // Update Status Bar score
      statusBarItem.text = `$(heart) Health: ${payload.summary.healthScore}%`;

      // Update active editor highlights
      const activeEditor = vscode.window.activeTextEditor;
      if (activeEditor) {
        decorationsManager.updateDecorations(activeEditor, payload.allValidationResults);
      }

      if (!silent) {
        vscode.window.showInformationMessage(`Scan complete! Health score: ${payload.summary.healthScore}%`);
      }
      
      outputChannel.appendLine(`Scan successful. Found ${payload.summary.totalViolations} violations. Health: ${payload.summary.healthScore}%`);
    } catch (err: any) {
      statusBarItem.text = '$(error) Health: Err';
      vscode.window.showErrorMessage(`Token Analyzer Scan failed: ${err.message}`);
      outputChannel.appendLine(`Scan failed error: ${err.message}`);
    }
  };

  // 6. Register Commands
  context.subscriptions.push(
    vscode.commands.registerCommand('token-analyzer.analyze', () => runScan(false)),
    
    vscode.commands.registerCommand('token-analyzer.validate', async () => {
      await runScan(true);
      vscode.commands.executeCommand('workbench.actions.view.problems');
    }),

    vscode.commands.registerCommand('token-analyzer.openDashboard', () => {
      DashboardWebviewPanel.createOrShow(context.extensionUri, workspaceRoot);
    }),

    vscode.commands.registerCommand('token-analyzer.refresh', () => runScan(true))
  );

  // 7. Event listeners
  context.subscriptions.push(
    // Listen for file saves to trigger scans
    vscode.workspace.onDidSaveTextDocument(async (doc) => {
      const config = vscode.workspace.getConfiguration('tokenAnalyzer');
      const isAutoScanEnabled = config.get<boolean>('autoScan', true);
      
      if (isAutoScanEnabled) {
        // Exclude config saves from loops
        if (!doc.fileName.endsWith('report.json')) {
          await runScan(true);
        }
      }
    }),

    // Listen for active editor switches to draw highlights
    vscode.window.onDidChangeActiveTextEditor((editor) => {
      if (editor) {
        // Run refresh scan silently to fetch payload positions
        runScan(true);
      }
    })
  );

  // 8. Trigger initial startup scan
  await runScan(true);
  outputChannel.appendLine('Design Token Analyzer activated successfully!');
}

export function deactivate() {
  if (diagnosticsManager) diagnosticsManager.dispose();
  if (decorationsManager) decorationsManager.dispose();
  if (statusBarItem) statusBarItem.dispose();
}
