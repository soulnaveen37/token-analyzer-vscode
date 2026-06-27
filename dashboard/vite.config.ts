import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import { exec } from 'child_process';

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    react(),
    {
      name: 'config-persistence-api',
      configureServer(server) {
        server.middlewares.use((req, res, next) => {
          const targetDir = process.env.TOKEN_ANALYZER_TARGET_DIR || path.resolve(process.cwd(), '..');
          const configPath = path.resolve(targetDir, 'token-analyzer.config.json');

          if (req.url === '/api/config') {
            if (req.method === 'GET') {
              res.setHeader('Content-Type', 'application/json');
              res.setHeader('Access-Control-Allow-Origin', '*');
              if (fs.existsSync(configPath)) {
                res.end(fs.readFileSync(configPath, 'utf-8'));
              } else {
                // Return default fallback config structure
                const defaultFallback = {
                  project: {
                    include: ['src/**/*'],
                    exclude: ['dist', 'node_modules', 'coverage', '.next', '.git', 'out', 'build']
                  },
                  rules: {
                    'unused-token': { enabled: true, severity: 'warning' },
                    'duplicate-token': { enabled: true, severity: 'info' },
                    'hardcoded-color': { enabled: true, severity: 'error' },
                    'hardcoded-spacing': { enabled: true, severity: 'warning' },
                    'hardcoded-radius': { enabled: true, severity: 'warning' },
                    'hardcoded-typography': { enabled: true, severity: 'warning' }
                  },
                  report: {
                    formats: ['json', 'html', 'pdf'],
                    output: './reports'
                  },
                  tokenPrefixes: [
                    'bg', 'text', 'border', 'p', 'px', 'py', 'm', 'mx', 'my', 'rounded', 'gap', 'w', 'h', 'ring', 'stroke', 'fill'
                  ]
                };
                res.end(JSON.stringify(defaultFallback, null, 2));
              }
              return;
            }

            if (req.method === 'POST') {
              let body = '';
              req.on('data', (chunk) => {
                body += chunk;
              });
              req.on('end', () => {
                try {
                  const parsed = JSON.parse(body);
                  fs.writeFileSync(configPath, JSON.stringify(parsed, null, 2), 'utf-8');
                  res.setHeader('Content-Type', 'application/json');
                  res.setHeader('Access-Control-Allow-Origin', '*');
                  res.end(JSON.stringify({ success: true }));
                } catch (err: any) {
                  res.statusCode = 500;
                  res.setHeader('Content-Type', 'application/json');
                  res.end(JSON.stringify({ error: err.message }));
                }
              });
              return;
            }
          }

          if (req.url === '/api/report') {
            const analyzerDir = path.resolve(process.cwd(), '..');
            const cliPath = path.resolve(analyzerDir, 'dist/cli/bin.js');

            res.setHeader('Content-Type', 'application/json');
            res.setHeader('Access-Control-Allow-Origin', '*');

            // Automatically run report generation on target directory to ensure data is fresh
            exec(`node "${cliPath}" report "${targetDir}"`, () => {
              let outputDir = './reports';
              if (fs.existsSync(configPath)) {
                try {
                  const configData = JSON.parse(fs.readFileSync(configPath, 'utf-8'));
                  if (configData.report?.output) {
                    outputDir = configData.report.output;
                  } else if (configData.outputDir) {
                    outputDir = configData.outputDir;
                  }
                } catch (e) {
                  // Ignore
                }
              }

              const reportPath = path.resolve(targetDir, outputDir, 'report.json');
              if (fs.existsSync(reportPath)) {
                res.end(fs.readFileSync(reportPath, 'utf-8'));
              } else {
                const rootReportPath = path.resolve(targetDir, 'report.json');
                if (fs.existsSync(rootReportPath)) {
                  res.end(fs.readFileSync(rootReportPath, 'utf-8'));
                } else {
                  res.statusCode = 404;
                  res.end(JSON.stringify({ error: `report.json not found in output directory: ${outputDir}` }));
                }
              }
            });
            return;
          }

          next();
        });
      }
    }
  ]
});
