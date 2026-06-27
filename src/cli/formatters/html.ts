/* eslint-disable @typescript-eslint/no-explicit-any */
export function formatHtml(data: any): string {
  const { summary, violations, unusedTokens, duplicateValues } = data;
  const healthScore = Math.max(0, Math.min(100, Math.round(100 - (summary.totalViolations * 2) - (summary.unusedTokens * 0.5))));

  // Render HTML rows for violations
  const violationRows = (violations || []).map((v: any) => `
    <tr>
      <td><span class="badge badge-severity-${v.severity || 'error'}">${(v.severity || 'error').toUpperCase()}</span></td>
      <td class="bold font-xs">${v.ruleName || 'Hardcoded Value'}</td>
      <td class="font-xs">${v.filePath ? v.filePath.split(/[\\/]/).pop() : 'Unknown'}:${v.line ?? 1}:${v.column ?? 1}</td>
      <td class="font-xs">${v.component || 'Global'}</td>
      <td class="font-xs max-width-cell">${v.message || ''}</td>
      <td><code class="font-mono text-indigo">${v.suggestion || ''}</code></td>
    </tr>
  `).join('');

  // Render HTML rows for unused tokens
  const unusedRows = (unusedTokens || []).map((ut: any) => `
    <tr>
      <td><span class="badge badge-severity-warning">WARNING</span></td>
      <td class="bold font-xs">Unused Token</td>
      <td class="font-xs">${ut.filePath ? ut.filePath.split(/[\\/]/).pop() : 'tokens.css'}:${ut.line ?? 1}</td>
      <td class="font-xs">Global</td>
      <td class="font-xs max-width-cell">${ut.message || ''}</td>
      <td><code class="font-mono text-indigo">${ut.suggestion || 'Consider removing this token'}</code></td>
    </tr>
  `).join('');

  // Render HTML rows for duplicate values
  const duplicateRows = (duplicateValues || []).map((dv: any) => `
    <tr>
      <td><span class="badge badge-severity-info">INFO</span></td>
      <td class="bold font-xs">Duplicate Token Value</td>
      <td class="font-xs">tokens.css</td>
      <td class="font-xs">Global</td>
      <td class="font-xs max-width-cell">Duplicate value "${dv.value}" is declared by: ${dv.tokens.join(', ')}</td>
      <td><code class="font-mono text-indigo">Refactor to single alias</code></td>
    </tr>
  `).join('');

  return `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Design System Diagnostics Report</title>
  <style>
    :root {
      --bg-primary: #0b0f19;
      --bg-secondary: #111827;
      --border-color: rgba(255, 255, 255, 0.06);
      --text-primary: #f3f4f6;
      --text-secondary: #9ca3af;
      --primary: #0066FF;
      --primary-glow: rgba(0, 102, 255, 0.15);
      --success: #10b981;
      --success-glow: rgba(16, 185, 129, 0.15);
      --warning: #f59e0b;
      --warning-glow: rgba(245, 158, 11, 0.15);
      --danger: #ef4444;
      --danger-glow: rgba(239, 68, 68, 0.15);
    }
    
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      background-color: var(--bg-primary);
      color: var(--text-primary);
      padding: 3rem;
      line-height: 1.5;
    }
    h1, h2, h3 { letter-spacing: -0.02em; }
    h1 { margin-bottom: 0.5rem; font-size: 2rem; font-weight: 800; }
    p.subtitle { color: var(--text-secondary); margin-bottom: 2.5rem; }
    
    .glass {
      background-color: var(--bg-secondary);
      border: 1px solid var(--border-color);
      border-radius: 12px;
      padding: 2rem;
      margin-bottom: 2rem;
    }
    
    .health-card {
      display: flex;
      justify-content: space-between;
      align-items: center;
    }
    .score-num {
      font-size: 4.5rem;
      font-weight: 800;
      color: var(--primary);
      background: linear-gradient(135deg, var(--primary), #82ca9d);
      -webkit-background-clip: text;
      -webkit-text-fill-color: transparent;
    }
    .metrics-list { display: flex; flex-direction: column; gap: 0.75rem; min-width: 250px; }
    .metric-row { display: flex; justify-content: space-between; font-size: 0.95rem; color: var(--text-secondary); }
    .bold-val { font-weight: 600; color: var(--text-primary); }

    .summary-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
      gap: 1.5rem;
      margin-bottom: 2.5rem;
    }
    .summary-card {
      display: flex;
      flex-direction: column;
      padding: 1.5rem;
    }
    .card-val { font-size: 2rem; font-weight: 700; margin-bottom: 0.25rem; }
    .card-lbl { font-size: 0.8rem; color: var(--text-secondary); font-weight: 500; }
    
    table {
      width: 100%;
      border-collapse: collapse;
      text-align: left;
      font-size: 0.9rem;
    }
    th {
      background-color: rgba(255,255,255,0.02);
      color: var(--text-secondary);
      font-weight: 600;
      padding: 1rem;
      border-bottom: 1px solid var(--border-color);
    }
    td {
      padding: 1rem;
      border-bottom: 1px solid var(--border-color);
      color: var(--text-secondary);
    }
    tr:hover { background-color: rgba(255,255,255,0.01); }
    
    .badge {
      display: inline-block;
      padding: 0.2rem 0.5rem;
      border-radius: 4px;
      font-size: 0.7rem;
      font-weight: 600;
    }
    .badge-severity-error { background-color: var(--danger-glow); color: var(--danger); }
    .badge-severity-warning { background-color: var(--warning-glow); color: var(--warning); }
    .badge-severity-info { background-color: var(--primary-glow); color: var(--primary); }
    
    .bold { font-weight: 600; color: var(--text-primary); }
    .font-xs { font-size: 0.8rem; }
    .font-mono { font-family: monospace; }
    .text-indigo { color: #6366f1; }
    .max-width-cell { max-width: 300px; word-break: break-all; }
  </style>
</head>
<body>
  <h1>Design Token Compliance Diagnostics</h1>
  <p class="subtitle">Report generated on ${new Date().toLocaleString()}</p>

  <div class="glass health-card">
    <div>
      <h2>Workspace Health score</h2>
      <div class="score-num">${healthScore}%</div>
    </div>
    <div class="metrics-list">
      <div class="metric-row"><span>Files Scanned:</span><span class="bold-val">${summary.filesScanned}</span></div>
      <div class="metric-row"><span>Components Scanned:</span><span class="bold-val">${summary.componentsScanned}</span></div>
      <div class="metric-row"><span>Registered Tokens:</span><span class="bold-val">${summary.totalTokens}</span></div>
      <div class="metric-row"><span>Used Tokens:</span><span class="bold-val">${summary.usedTokens}</span></div>
    </div>
  </div>

  <div class="summary-grid">
    <div class="glass summary-card" style="border-left: 3px solid var(--danger);">
      <div class="card-val" style="color: var(--danger);">${summary.totalViolations}</div>
      <div class="card-lbl">Hardcoded Values</div>
    </div>
    <div class="glass summary-card" style="border-left: 3px solid var(--warning);">
      <div class="card-val" style="color: var(--warning);">${summary.unusedTokens}</div>
      <div class="card-lbl">Unused Tokens</div>
    </div>
    <div class="glass summary-card" style="border-left: 3px solid var(--primary);">
      <div class="card-val" style="color: var(--primary);">${summary.duplicateValues}</div>
      <div class="card-lbl">Duplicate Values</div>
    </div>
  </div>

  <div class="glass">
    <h2>Compliance Diagnostic Details</h2>
    <div style="margin-top: 1.5rem; overflow-x: auto;">
      <table>
        <thead>
          <tr>
            <th>Severity</th>
            <th>Diagnostic Rule</th>
            <th>Location</th>
            <th>Component</th>
            <th>Violation Message</th>
            <th>Recommendation</th>
          </tr>
        </thead>
        <tbody>
          ${violationRows || unusedRows || duplicateRows ? '' : '<tr><td colspan="6" style="text-align: center; padding: 3rem;">All rules passed!</td></tr>'}
          ${violationRows}
          ${unusedRows}
          ${duplicateRows}
        </tbody>
      </table>
    </div>
  </div>
</body>
</html>
  `;
}
