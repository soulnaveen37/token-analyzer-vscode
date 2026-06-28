import * as path from 'path';
import * as fs from 'fs/promises';
import { existsSync } from 'fs';
import { runAnalysis } from '../../../dist/cli/commands/index.js';
import { ValidationEngine } from '../../../dist/validation/validation-engine.js';
import { ReportBuilder } from '../../../dist/reporting/report-builder.js';

export interface ProjectMetadata {
  frameworks: string[];
  isMonorepo: boolean;
}

export class ExtensionAnalyzerService {
  /**
   * Automatically detects the project frameworks and monorepo configurations.
   */
  static async detectProjectMetadata(workspaceDir: string): Promise<ProjectMetadata> {
    const frameworks: string[] = [];
    let isMonorepo = false;

    try {
      const packageJsonPath = path.join(workspaceDir, 'package.json');
      if (existsSync(packageJsonPath)) {
        const content = JSON.parse(await fs.readFile(packageJsonPath, 'utf-8'));
        const deps = { ...content.dependencies, ...content.devDependencies };

        if (deps['next']) frameworks.push('Next.js');
        if (deps['react'] && !deps['next']) frameworks.push('React');
        if (deps['vue']) frameworks.push('Vue');
        if (deps['@angular/core']) frameworks.push('Angular');
        if (deps['vite']) frameworks.push('Vite');
        if (content.workspaces) isMonorepo = true;
      }

      if (existsSync(path.join(workspaceDir, 'pnpm-workspace.yaml')) || existsSync(path.join(workspaceDir, 'lerna.json'))) {
        isMonorepo = true;
      }
    } catch {
      // Ignore reading failure
    }

    if (frameworks.length === 0) {
      frameworks.push('Standard Web Frontend');
    }

    return { frameworks, isMonorepo };
  }

  /**
   * Triggers an in-process design tokens scan and returns the complete report payload.
   */
  static async executeScan(workspaceDir: string) {
    const runStart = Date.now();
    const { tokenRegistry, usageRegistry, scanResult, config } = await runAnalysis(workspaceDir);

    const validationEngine = new ValidationEngine(config);
    const violations = await validationEngine.validate({ tokenRegistry, usageRegistry });

    const builder = new ReportBuilder();
    let payload = builder.build(tokenRegistry, usageRegistry, violations, workspaceDir, Date.now() - runStart);
    payload = builder.patchFilesScanned(payload, scanResult.files.length);

    return { payload, config };
  }
}
