/* eslint-disable no-console */
import chokidar from 'chokidar';
import path from 'path';
import chalk from 'chalk';
import { logger } from '../shared/utils/logger.js';

/**
 * Starts a file watcher using Chokidar, re-running the analysis callback on modifications.
 */
export function startWatchMode(
  projectPath: string,
  ignoredFolders: string[],
  runAnalysisCallback: () => Promise<void>
): void {
  const absolutePath = path.resolve(projectPath);

  // Construct ignore patterns for Chokidar
  const ignorePatterns = [
    /node_modules/,
    /dist/,
    /\.git/,
    ...ignoredFolders.map((f) => new RegExp(f)),
  ];

  logger.info(`Starting watch mode on: ${absolutePath}`);
  console.log(chalk.blue(`Watching for file changes... Press Ctrl+C to exit.\n`));

  const watcher = chokidar.watch(absolutePath, {
    ignored: ignorePatterns,
    persistent: true,
    ignoreInitial: true,
    depth: 99,
  });

  let debounceTimer: NodeJS.Timeout;

  const handleEvent = (event: string, filePath: string) => {
    clearTimeout(debounceTimer);
    
    // Debounce to prevent multiple trigger runs on fast edits
    debounceTimer = setTimeout(async () => {
      console.clear();
      console.log(chalk.bold.yellow(`\n[WATCH] Change detected (${event}): ${path.basename(filePath)}`));
      console.log(chalk.dim(`Re-running analysis...\n`));
      
      try {
        await runAnalysisCallback();
      } catch (err: unknown) {
        logger.error('Failed to execute watch re-scan', err as Error);
      }
    }, 300);
  };

  watcher
    .on('add', (filePath) => handleEvent('File Added', filePath))
    .on('change', (filePath) => handleEvent('File Changed', filePath))
    .on('unlink', (filePath) => handleEvent('File Deleted', filePath))
    .on('error', (error) => {
      logger.error('Watch mode encountered file listener exception', error as Error);
    });

  // Handle graceful shutdowns
  process.on('SIGINT', () => {
    watcher.close();
    console.log(chalk.yellow('\nWatch mode stopped. Bye!'));
    process.exit(0);
  });
}
