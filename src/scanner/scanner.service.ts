import fg from 'fast-glob';
import fs from 'fs/promises';
import path from 'path';
import { logger } from '../shared/utils/logger.js';
import { InvalidDirectoryError, AccessDeniedError, ScannerError } from './errors.js';
import { ScannerOptions, ScannerResult, ScannedFile } from './types.js';

export class ScannerService {
  private readonly defaultIncludes = [
    '**/*.ts',
    '**/*.tsx',
    '**/*.js',
    '**/*.jsx',
    '**/*.css',
    '**/*.scss',
    '**/*.json',
  ];

  private readonly defaultExcludes = [
    '**/node_modules/**',
    '**/dist/**',
    '**/build/**',
    '**/.next/**',
    '**/coverage/**',
    '**/.git/**',
  ];

  /**
   * Scans the workspace directory recursively to find source files.
   * @param options Configuration options for scanning.
   * @returns Scanned result containing list of files, count, and execution time.
   */
  async scan(options: ScannerOptions): Promise<ScannerResult> {
    const startTime = performance.now();
    const targetDir = path.resolve(options.workspaceRoot);

    logger.debug(`Starting directory validation for: ${targetDir}`);
    await this.validateDirectory(targetDir);

    const includes = options.includes || this.defaultIncludes;
    const excludes = options.excludes || this.defaultExcludes;

    logger.info(`Scanning directory: ${targetDir}`);
    logger.debug(`Includes: ${JSON.stringify(includes)}`);
    logger.debug(`Excludes: ${JSON.stringify(excludes)}`);

    try {
      // Use fast-glob to locate files matching the pattern
      // We set absolute: true to get full paths and stats: true to get file sizes.
      const entries = await fg(includes, {
        cwd: targetDir,
        ignore: excludes,
        absolute: true,
        stats: true,
        onlyFiles: true,
      });

      const files: ScannedFile[] = entries.map((entry) => {
        const absolutePath = entry.path.replace(/\\/g, '/');
        // Resolve path relative to targetDir
        const relativePath = path.relative(targetDir, absolutePath).replace(/\\/g, '/');
        const ext = path.extname(absolutePath).toLowerCase();
        const size = entry.stats?.size ?? 0;

        return {
          relativePath,
          absolutePath,
          extension: ext,
          size,
        };
      });

      const scanTimeMs = performance.now() - startTime;
      logger.info(`Scan completed. Discovered ${files.length} files in ${scanTimeMs.toFixed(2)}ms`);

      return {
        files,
        totalCount: files.length,
        scanTimeMs,
      };
    } catch (err: unknown) {
      logger.error('Error occurred during file scanning', err as Error);
      throw new ScannerError('Failed to run directory glob scan', err);
    }
  }

  /**
   * Checks that directory exists, is accessible, and indeed is a directory.
   */
  private async validateDirectory(dirPath: string): Promise<void> {
    try {
      const stats = await fs.stat(dirPath);
      if (!stats.isDirectory()) {
        throw new InvalidDirectoryError(dirPath);
      }
    } catch (err: unknown) {
      const error = err as NodeJS.ErrnoException;
      if (error.code === 'ENOENT') {
        throw new InvalidDirectoryError(dirPath, err);
      }
      if (error.code === 'EACCES' || error.code === 'EPERM') {
        throw new AccessDeniedError(dirPath, err);
      }
      if (err instanceof InvalidDirectoryError) {
        throw err;
      }
      throw new ScannerError(`Could not validate directory path: ${dirPath}`, err);
    }
  }
}
