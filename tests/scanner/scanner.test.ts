import fs from 'fs/promises';
import path from 'path';
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { ScannerService } from '../../src/scanner/scanner.service.js';
import { InvalidDirectoryError } from '../../src/scanner/errors.js';

describe('ScannerService', () => {
  const testWorkspaceDir = path.resolve('./temp-test-scanner');
  let scanner: ScannerService;

  beforeAll(async () => {
    scanner = new ScannerService();
    // Setup test folder structure
    await fs.mkdir(testWorkspaceDir, { recursive: true });
    await fs.mkdir(path.join(testWorkspaceDir, 'src'), { recursive: true });
    await fs.mkdir(path.join(testWorkspaceDir, 'node_modules'), { recursive: true });

    // Write dummy files
    await fs.writeFile(path.join(testWorkspaceDir, 'src/main.ts'), 'console.log("hello");');
    await fs.writeFile(path.join(testWorkspaceDir, 'src/Component.tsx'), 'export const Component = () => null;');
    await fs.writeFile(path.join(testWorkspaceDir, 'node_modules/bad.ts'), 'throw new Error();');
    await fs.writeFile(path.join(testWorkspaceDir, 'package.json'), '{}');
  });

  afterAll(async () => {
    // Cleanup
    await fs.rm(testWorkspaceDir, { recursive: true, force: true });
  });

  it('should recursively discover supported files', async () => {
    const result = await scanner.scan({
      workspaceRoot: testWorkspaceDir,
    });

    expect(result.totalCount).toBe(3);
    
    const relativePaths = result.files.map(f => f.relativePath);
    expect(relativePaths).toContain('src/main.ts');
    expect(relativePaths).toContain('src/Component.tsx');
    expect(relativePaths).toContain('package.json');
    expect(relativePaths).not.toContain('node_modules/bad.ts');
  });

  it('should throw InvalidDirectoryError if workspace directory does not exist', async () => {
    const nonExistentPath = path.join(testWorkspaceDir, 'does-not-exist');
    await expect(scanner.scan({ workspaceRoot: nonExistentPath })).rejects.toThrow(
      InvalidDirectoryError
    );
  });
});
