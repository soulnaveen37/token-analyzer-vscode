import fs from 'fs/promises';
import { TokenRegistry } from '../registry/token-registry.js';
import { logger } from '../shared/utils/logger.js';
import { UsageRegistry } from './usage-registry.js';
import { CssUsageVisitor } from './visitors/css-visitor.js';
import { ReactUsageVisitor } from './visitors/react-visitor.js';

export class AnalyzerService {
  private cssVisitor = new CssUsageVisitor();
  private reactVisitor = new ReactUsageVisitor();

  /**
   * Performs static analysis of token usage on files.
   * @param scannerResult List of discovered files.
   * @param tokenRegistry Loaded design tokens registry.
   * @returns Populated UsageRegistry containing detected usage mappings.
   */
  async analyze(
    files: string[],
    tokenRegistry: TokenRegistry
  ): Promise<UsageRegistry> {
    const usageRegistry = new UsageRegistry();

    for (const filePath of files) {
      try {
        const ext = filePath.split('.').pop()?.toLowerCase();
        if (!ext) continue;

        const content = await fs.readFile(filePath, 'utf-8');

        if (ext === 'css' || ext === 'scss') {
          logger.debug(`Analyzing CSS/SCSS file for usages: ${filePath}`);
          const { usages, violations } = await this.cssVisitor.visit(filePath, content, tokenRegistry);
          usages.forEach((u) => usageRegistry.register(u));
          violations.forEach((v) => usageRegistry.registerViolation(v));
        } else if (['js', 'jsx', 'ts', 'tsx'].includes(ext)) {
          logger.debug(`Analyzing JS/TSX file for usages: ${filePath}`);
          const { usages, violations, tailwindClasses, componentInstances } = await this.reactVisitor.visit(filePath, content, tokenRegistry);
          usages.forEach((u) => usageRegistry.register(u));
          violations.forEach((v) => usageRegistry.registerViolation(v));
          if (tailwindClasses) {
            tailwindClasses.forEach((c) => usageRegistry.registerTailwindClass(c));
          }
          if (componentInstances) {
            componentInstances.forEach((i) => usageRegistry.registerComponentInstance(i));
          }
        }
      } catch (err: unknown) {
        logger.error(`Error analyzing file: ${filePath}`, err as Error);
      }
    }

    return usageRegistry;
  }
}
