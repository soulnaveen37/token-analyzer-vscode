import fs from 'fs';
import path from 'path';
import { logger } from '../../shared/utils/logger.js';

export interface HistorySnapshot {
  timestamp: number;
  date: string;
  summary: {
    totalTokens: number;
    usedTokens: number;
    unusedTokens: number;
    violationsCount: number;
    healthScore: number;
    filesScanned: number;
  };
  violations: Array<{
    ruleId: string;
    filePath: string;
    line: number;
    message: string;
  }>;
}

export class HistoryService {
  /**
   * Resolves the local history folder path inside a target workspace.
   */
  private static getHistoryDir(targetDir: string): string {
    return path.resolve(targetDir, '.token-analyzer', 'history');
  }

  /**
   * Saves a new analysis snapshot.
   */
  static async saveSnapshot(targetDir: string, snapshot: Omit<HistorySnapshot, 'timestamp' | 'date'>): Promise<string> {
    const historyDir = this.getHistoryDir(targetDir);
    
    try {
      if (!fs.existsSync(historyDir)) {
        fs.mkdirSync(historyDir, { recursive: true });
      }

      const timestamp = Date.now();
      const date = new Date(timestamp).toISOString();
      const fullSnapshot: HistorySnapshot = {
        timestamp,
        date,
        ...snapshot,
      };

      const filename = `snapshot_${timestamp}.json`;
      const filePath = path.resolve(historyDir, filename);
      fs.writeFileSync(filePath, JSON.stringify(fullSnapshot, null, 2), 'utf-8');
      
      logger.debug(`Saved analysis snapshot to: ${filePath}`);
      return filePath;
    } catch (err: unknown) {
      logger.error('Failed to save analysis history snapshot', err as Error);
      throw err;
    }
  }

  /**
   * Loads all snapshots, sorted chronologically (oldest first).
   */
  static getSnapshots(targetDir: string): HistorySnapshot[] {
    const historyDir = this.getHistoryDir(targetDir);
    if (!fs.existsSync(historyDir)) {
      return [];
    }

    try {
      const files = fs.readdirSync(historyDir)
        .filter((file) => file.startsWith('snapshot_') && file.endsWith('.json'));

      const snapshots: HistorySnapshot[] = files.map((file) => {
        const filePath = path.resolve(historyDir, file);
        return JSON.parse(fs.readFileSync(filePath, 'utf-8')) as HistorySnapshot;
      });

      return snapshots.sort((a, b) => a.timestamp - b.timestamp);
    } catch (err: unknown) {
      logger.error('Failed to read analysis history snapshots', err as Error);
      return [];
    }
  }

  /**
   * Resets all history snapshots.
   */
  static resetHistory(targetDir: string): void {
    const historyDir = this.getHistoryDir(targetDir);
    if (fs.existsSync(historyDir)) {
      fs.rmSync(historyDir, { recursive: true, force: true });
      logger.info('Analysis history reset successfully.');
    }
  }
}
