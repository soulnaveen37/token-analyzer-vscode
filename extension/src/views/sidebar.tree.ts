import * as vscode from 'vscode';

export class NavigationTreeProvider implements vscode.TreeDataProvider<NavigationItem> {
  getTreeItem(element: NavigationItem): vscode.TreeItem {
    return element;
  }

  getChildren(element?: NavigationItem): Thenable<NavigationItem[]> {
    if (element) return Promise.resolve([]);

    return Promise.resolve([
      new NavigationItem('Open Dashboard', 'token-analyzer.openDashboard', new vscode.ThemeIcon('dashboard')),
      new NavigationItem('Analyze Project', 'token-analyzer.analyze', new vscode.ThemeIcon('play')),
      new NavigationItem('Validate Configurations', 'token-analyzer.validate', new vscode.ThemeIcon('check-all')),
      new NavigationItem('Refresh Diagnostics', 'token-analyzer.refresh', new vscode.ThemeIcon('refresh'))
    ]);
  }
}

export class NavigationItem extends vscode.TreeItem {
  constructor(
    public readonly label: string,
    public readonly commandId: string,
    public readonly iconPath?: vscode.ThemeIcon
  ) {
    super(label, vscode.TreeItemCollapsibleState.None);
    this.command = {
      title: label,
      command: commandId
    };
  }
}

export class StatusTreeProvider implements vscode.TreeDataProvider<StatusItem> {
  private _onDidChangeTreeData: vscode.EventEmitter<StatusItem | undefined | null | void> = new vscode.EventEmitter<StatusItem | undefined | null | void>();
  readonly onDidChangeTreeData: vscode.Event<StatusItem | undefined | null | void> = this._onDidChangeTreeData.event;

  private healthScore = 'N/A';
  private frameworkLabel = 'Unknown';
  private violationsCount = '0';

  updateStatus(health: number, framework: string, violations: number) {
    this.healthScore = `${health}%`;
    this.frameworkLabel = framework;
    this.violationsCount = String(violations);
    this._onDidChangeTreeData.fire();
  }

  getTreeItem(element: StatusItem): vscode.TreeItem {
    return element;
  }

  getChildren(element?: StatusItem): Thenable<StatusItem[]> {
    if (element) return Promise.resolve([]);

    return Promise.resolve([
      new StatusItem(`Health Index: ${this.healthScore}`, new vscode.ThemeIcon('heart')),
      new StatusItem(`Framework: ${this.frameworkLabel}`, new vscode.ThemeIcon('window')),
      new StatusItem(`Total Violations: ${this.violationsCount}`, new vscode.ThemeIcon('warning'))
    ]);
  }
}

export class StatusItem extends vscode.TreeItem {
  constructor(
    public readonly label: string,
    public readonly iconPath?: vscode.ThemeIcon
  ) {
    super(label, vscode.TreeItemCollapsibleState.None);
  }
}
