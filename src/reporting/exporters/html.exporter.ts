import fs from 'fs/promises';
import path from 'path';
import { IReportExporter, ReportPayload } from '../types.js';

/**
 * HtmlExporter
 *
 * Produces a fully self-contained interactive HTML report.
 * Features:
 *  - Sticky sidebar navigation linking to each section
 *  - Summary health score card
 *  - Doughnut chart (token coverage) via Chart.js from CDN
 *  - Bar chart (violations by category)
 *  - Collapsible violation tables with search filter
 *  - Dark mode support (prefers-color-scheme)
 *  - Print-friendly layout (@media print)
 *
 * No external assets are required at view-time except Chart.js CDN.
 * All CSS is inlined so the file is fully portable.
 */
export class HtmlExporter implements IReportExporter {
  readonly format = 'html';

  async export(payload: ReportPayload, outputDir: string): Promise<string[]> {
    await fs.mkdir(outputDir, { recursive: true });
    const content = this.build(payload);
    const filePath = path.join(outputDir, 'report.html');
    await fs.writeFile(filePath, content, 'utf-8');
    return [filePath];
  }

  private build(p: ReportPayload): string {
    const { metadata, summary } = p;
    const scoreColor = summary.healthScore >= 90 ? '#10b981' : summary.healthScore >= 70 ? '#f59e0b' : '#ef4444';

    const violationRows = p.allValidationResults
      .slice(0, 500)
      .map((v) => {
        const sevClass = v.severity === 'error' ? 'sev-error' : v.severity === 'warning' ? 'sev-warn' : 'sev-info';
        const file = v.filePath ? path.basename(v.filePath) : '—';
        const loc = v.line ? `${file}:${v.line}` : file;
        return `<tr>
          <td><span class="badge ${sevClass}">${v.severity.toUpperCase()}</span></td>
          <td>${v.ruleName}</td>
          <td class="mono">${loc}</td>
          <td>${v.component ?? '—'}</td>
          <td class="mono val">${v.currentValue ?? ''}</td>
          <td>${v.message}</td>
        </tr>`;
      })
      .join('');

    const tokenRows = p.tokens
      .slice(0, 200)
      .map((t) => {
        const swatch = t.category === 'color' && (t.value.startsWith('#') || t.value.startsWith('rgb') || t.value.startsWith('hsl') || t.value.startsWith('oklch'))
          ? `<span class="swatch" style="background:${t.value}"></span>`
          : '';
        return `<tr>
          <td class="mono">--${t.name}</td>
          <td>${swatch}<span class="mono">${t.value}</span></td>
          <td><span class="badge sev-info">${t.category}</span></td>
          <td>${path.basename(t.sourceFile)}</td>
        </tr>`;
      })
      .join('');

    const componentRows = p.components
      .map((c) => `<tr>
        <td>${c.componentName}</td>
        <td>${path.basename(c.filePath)}</td>
        <td>${c.usageCount}</td>
        <td class="mono small">${c.tokens.slice(0, 5).join(', ')}${c.tokens.length > 5 ? ` +${c.tokens.length - 5}` : ''}</td>
      </tr>`)
      .join('');

    // Chart.js data
    const chartColors = [summary.usedTokens, summary.unusedTokens, summary.duplicateValues];
    const barData = [summary.hardcodedColors, summary.hardcodedSpacing, summary.hardcodedRadius, summary.hardcodedTypography];

    return `<!DOCTYPE html>
<html lang="en" data-theme="dark">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Design System Report — ${path.basename(metadata.targetDirectory)}</title>
  <script src="https://cdn.jsdelivr.net/npm/chart.js@4.4.0/dist/chart.umd.min.js"></script>
  <style>
    :root {
      --bg: #0b0f19; --bg2: #111827; --bg3: #1f2937;
      --border: rgba(255,255,255,0.07);
      --text: #f3f4f6; --muted: #9ca3af;
      --primary: #6366f1; --success: #10b981;
      --warning: #f59e0b; --danger: #ef4444; --info: #3b82f6;
      --sidebar-w: 220px;
    }
    @media (prefers-color-scheme: light) {
      :root { --bg: #f9fafb; --bg2: #ffffff; --bg3: #f3f4f6; --border: rgba(0,0,0,0.08); --text: #111827; --muted: #6b7280; }
    }
    *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }
    body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; background: var(--bg); color: var(--text); display: flex; min-height: 100vh; font-size: 14px; line-height: 1.6; }

    /* Sidebar */
    aside { width: var(--sidebar-w); background: var(--bg2); border-right: 1px solid var(--border); padding: 2rem 0; position: fixed; top: 0; left: 0; height: 100vh; overflow-y: auto; z-index: 10; }
    aside .logo { padding: 0 1.5rem 1.5rem; font-weight: 800; font-size: 1rem; color: var(--primary); letter-spacing: -0.02em; }
    aside nav a { display: block; padding: 0.5rem 1.5rem; color: var(--muted); text-decoration: none; font-size: 0.85rem; transition: all .15s; }
    aside nav a:hover, aside nav a.active { background: rgba(99,102,241,.1); color: var(--primary); border-right: 2px solid var(--primary); }
    aside nav .section-header { padding: 0.75rem 1.5rem 0.25rem; font-size: 0.7rem; font-weight: 700; text-transform: uppercase; letter-spacing: .08em; color: var(--muted); }

    /* Main */
    main { margin-left: var(--sidebar-w); padding: 2.5rem; flex: 1; max-width: 1200px; }
    h1 { font-size: 1.75rem; font-weight: 800; margin-bottom: .25rem; letter-spacing: -.03em; }
    h2 { font-size: 1.15rem; font-weight: 700; margin: 2.5rem 0 1rem; letter-spacing: -.02em; padding-top: 1rem; }
    h3 { font-size: .95rem; font-weight: 600; margin: 1.25rem 0 .5rem; }
    .subtitle { color: var(--muted); margin-bottom: 2rem; font-size: .9rem; }

    /* Cards grid */
    .cards { display: grid; grid-template-columns: repeat(auto-fit, minmax(160px, 1fr)); gap: 1rem; margin-bottom: 2rem; }
    .card { background: var(--bg2); border: 1px solid var(--border); border-radius: 10px; padding: 1.25rem; }
    .card .val { font-size: 2rem; font-weight: 800; line-height: 1; margin-bottom: .3rem; }
    .card .lbl { font-size: .75rem; color: var(--muted); font-weight: 500; }

    /* Score ring */
    .score-card { background: var(--bg2); border: 1px solid var(--border); border-radius: 12px; padding: 2rem; display: flex; align-items: center; gap: 2.5rem; margin-bottom: 2rem; }
    .score-ring { font-size: 4rem; font-weight: 900; color: ${scoreColor}; }
    .score-meta { display: flex; flex-direction: column; gap: .5rem; }
    .score-meta .score-lbl { font-size: .85rem; color: var(--muted); }
    .score-meta .score-title { font-size: 1.1rem; font-weight: 700; }

    /* Charts row */
    .charts { display: grid; grid-template-columns: 260px 1fr; gap: 1.5rem; margin-bottom: 2rem; }
    .chart-box { background: var(--bg2); border: 1px solid var(--border); border-radius: 10px; padding: 1.25rem; }
    .chart-box canvas { max-height: 220px; }

    /* Tables */
    .table-wrap { overflow-x: auto; border-radius: 10px; border: 1px solid var(--border); margin-top: .75rem; }
    table { width: 100%; border-collapse: collapse; background: var(--bg2); font-size: .83rem; }
    th { background: var(--bg3); color: var(--muted); font-weight: 600; padding: .75rem 1rem; text-align: left; white-space: nowrap; border-bottom: 1px solid var(--border); }
    td { padding: .65rem 1rem; border-bottom: 1px solid var(--border); color: var(--text); }
    tr:last-child td { border-bottom: none; }
    tr:hover td { background: rgba(255,255,255,.02); }
    .mono { font-family: 'SF Mono', Consolas, monospace; font-size: .8rem; }
    .small { font-size: .78rem; }
    .val { color: var(--warning); }

    /* Badges */
    .badge { display: inline-block; padding: .2rem .55rem; border-radius: 5px; font-size: .7rem; font-weight: 700; }
    .sev-error { background: rgba(239,68,68,.15); color: var(--danger); }
    .sev-warn { background: rgba(245,158,11,.15); color: var(--warning); }
    .sev-info { background: rgba(59,130,246,.15); color: var(--info); }
    .sev-success { background: rgba(16,185,129,.15); color: var(--success); }

    /* Swatch */
    .swatch { display: inline-block; width: 12px; height: 12px; border-radius: 3px; margin-right: 6px; border: 1px solid rgba(255,255,255,.15); vertical-align: middle; }

    /* Search */
    .search-bar { display: flex; gap: .75rem; margin-bottom: 1rem; align-items: center; }
    .search-bar input { background: var(--bg2); border: 1px solid var(--border); border-radius: 8px; color: var(--text); padding: .5rem .85rem; font-size: .85rem; width: 280px; outline: none; }
    .search-bar input:focus { border-color: var(--primary); }

    /* Section */
    section { scroll-margin-top: 1.5rem; }

    /* Print */
    @media print {
      aside { display: none; }
      main { margin: 0; padding: 1rem; }
      .charts { grid-template-columns: 1fr 1fr; }
    }
  </style>
</head>
<body>
<aside>
  <div class="logo">⬡ Token Analyzer</div>
  <nav>
    <div class="section-header">Report</div>
    <a href="#overview">Overview</a>
    <a href="#tokens">Tokens</a>
    <a href="#violations">Violations</a>
    <a href="#unused">Unused Tokens</a>
    <a href="#duplicates">Duplicates</a>
    <a href="#components">Components</a>
    <a href="#recommendations">Recommendations</a>
  </nav>
</aside>

<main>
  <section id="overview">
    <h1>Design System Compliance Report</h1>
    <p class="subtitle">
      Generated ${new Date(metadata.generatedAt).toLocaleString()} &nbsp;·&nbsp;
      Target: <code>${metadata.targetDirectory}</code> &nbsp;·&nbsp;
      Analyzer v${metadata.analyzerVersion}
    </p>

    <div class="score-card">
      <div class="score-ring">${summary.healthScore}%</div>
      <div class="score-meta">
        <div class="score-title">Design System Health Score</div>
        <div class="score-lbl">${summary.filesScanned} files scanned &nbsp;·&nbsp; ${summary.componentsScanned} components &nbsp;·&nbsp; ${summary.totalTokens} tokens</div>
        <div class="score-lbl">Analysis completed in ${metadata.durationMs}ms</div>
      </div>
    </div>

    <div class="cards">
      <div class="card"><div class="val" style="color:var(--primary)">${summary.totalTokens}</div><div class="lbl">Total Tokens</div></div>
      <div class="card"><div class="val" style="color:var(--success)">${summary.usedTokens}</div><div class="lbl">Used Tokens</div></div>
      <div class="card"><div class="val" style="color:var(--warning)">${summary.unusedTokens}</div><div class="lbl">Unused Tokens</div></div>
      <div class="card"><div class="val" style="color:var(--danger)">${summary.totalViolations}</div><div class="lbl">Total Violations</div></div>
      <div class="card"><div class="val" style="color:var(--danger)">${summary.hardcodedColors}</div><div class="lbl">Hardcoded Colors</div></div>
      <div class="card"><div class="val" style="color:var(--warning)">${summary.hardcodedSpacing}</div><div class="lbl">Hardcoded Spacing</div></div>
      <div class="card"><div class="val" style="color:var(--info)">${summary.hardcodedRadius}</div><div class="lbl">Hardcoded Radius</div></div>
      <div class="card"><div class="val" style="color:var(--muted)">${summary.hardcodedTypography}</div><div class="lbl">Hardcoded Typography</div></div>
    </div>

    <div class="charts">
      <div class="chart-box">
        <h3>Token Coverage</h3>
        <canvas id="donutChart"></canvas>
      </div>
      <div class="chart-box">
        <h3>Violations by Category</h3>
        <canvas id="barChart"></canvas>
      </div>
    </div>
  </section>

  <section id="tokens">
    <h2>🎨 Registered Design Tokens (${p.tokens.length})</h2>
    <div class="search-bar"><input type="text" id="tokenSearch" placeholder="Search tokens..." oninput="filterTable('tokenSearch','tokenTable')"></div>
    <div class="table-wrap">
      <table id="tokenTable">
        <thead><tr><th>Token Name</th><th>Value</th><th>Category</th><th>Source File</th></tr></thead>
        <tbody>${tokenRows || '<tr><td colspan="4" style="text-align:center;padding:2rem;color:var(--muted)">No tokens discovered</td></tr>'}</tbody>
      </table>
    </div>
  </section>

  <section id="violations">
    <h2>🚨 Validation Violations (${p.allValidationResults.length})</h2>
    <div class="search-bar"><input type="text" id="violSearch" placeholder="Search violations..." oninput="filterTable('violSearch','violTable')"></div>
    <div class="table-wrap">
      <table id="violTable">
        <thead><tr><th>Severity</th><th>Rule</th><th>Location</th><th>Component</th><th>Value</th><th>Message</th></tr></thead>
        <tbody>${violationRows || '<tr><td colspan="6" style="text-align:center;padding:2rem;color:var(--success)">✓ No violations detected</td></tr>'}</tbody>
      </table>
    </div>
  </section>

  <section id="unused">
    <h2>⚠️ Unused Tokens (${p.unusedTokens.length})</h2>
    ${p.unusedTokens.length === 0
      ? '<p style="color:var(--success)">✓ All tokens are in use.</p>'
      : `<div class="table-wrap"><table><thead><tr><th>Token</th><th>Message</th><th>Suggestion</th></tr></thead><tbody>
        ${p.unusedTokens.map((v) => `<tr><td class="mono">--${v.tokenName ?? '?'}</td><td>${v.message}</td><td>${v.suggestion ?? ''}</td></tr>`).join('')}
        </tbody></table></div>`}
  </section>

  <section id="duplicates">
    <h2>🔁 Duplicate Token Values (${p.duplicateValues.length})</h2>
    ${p.duplicateValues.length === 0
      ? '<p style="color:var(--success)">✓ No duplicate values found.</p>'
      : `<div class="table-wrap"><table><thead><tr><th>Value</th><th>Tokens Sharing This Value</th></tr></thead><tbody>
        ${p.duplicateValues.map((d) => `<tr><td class="mono">${d.value}</td><td class="mono small">${d.tokens.map((t) => `--${t}`).join(', ')}</td></tr>`).join('')}
        </tbody></table></div>`}
  </section>

  <section id="components">
    <h2>🧩 Components (${p.components.length})</h2>
    ${p.components.length === 0
      ? '<p style="color:var(--muted)">No components discovered.</p>'
      : `<div class="table-wrap"><table><thead><tr><th>Component</th><th>File</th><th>Usage Count</th><th>Tokens Used</th></tr></thead><tbody>${componentRows}</tbody></table></div>`}
  </section>

  <section id="recommendations">
    <h2>💡 Recommendations</h2>
    <ul style="padding-left:1.5rem;line-height:2">
      ${summary.hardcodedColors > 0 ? `<li>Replace <strong>${summary.hardcodedColors}</strong> hardcoded color values with CSS variable references.</li>` : ''}
      ${summary.hardcodedSpacing > 0 ? `<li>Replace <strong>${summary.hardcodedSpacing}</strong> hardcoded spacing values with spacing tokens.</li>` : ''}
      ${summary.unusedTokens > 0 ? `<li>Audit and remove <strong>${summary.unusedTokens}</strong> unused tokens to reduce token registry bloat.</li>` : ''}
      ${summary.duplicateValues > 0 ? `<li>Consolidate <strong>${summary.duplicateValues}</strong> duplicate token values into semantic aliases.</li>` : ''}
      ${summary.totalViolations === 0 ? '<li style="color:var(--success)">✅ All design system rules are passing. Great work!</li>' : ''}
    </ul>
  </section>
</main>

<script>
function filterTable(inputId, tableId) {
  const q = document.getElementById(inputId).value.toLowerCase();
  document.querySelectorAll('#' + tableId + ' tbody tr').forEach(row => {
    row.style.display = row.textContent.toLowerCase().includes(q) ? '' : 'none';
  });
}

// Charts
const donut = document.getElementById('donutChart').getContext('2d');
new Chart(donut, {
  type: 'doughnut',
  data: {
    labels: ['Used Tokens','Unused Tokens','Duplicates'],
    datasets: [{ data: ${JSON.stringify(chartColors)}, backgroundColor: ['#10b981','#f59e0b','#6366f1'], borderWidth: 0 }]
  },
  options: { plugins: { legend: { labels: { color: '#9ca3af', font: { size: 11 } } } }, cutout: '70%' }
});

const bar = document.getElementById('barChart').getContext('2d');
new Chart(bar, {
  type: 'bar',
  data: {
    labels: ['Colors','Spacing','Radius','Typography'],
    datasets: [{ data: ${JSON.stringify(barData)}, backgroundColor: ['#ef4444','#f59e0b','#6366f1','#3b82f6'], borderRadius: 6 }]
  },
  options: { plugins: { legend: { display: false } }, scales: { x: { ticks: { color: '#9ca3af' }, grid: { display: false } }, y: { ticks: { color: '#9ca3af' }, grid: { color: 'rgba(255,255,255,.05)' } } } }
});

// Sidebar active section tracking
const sections = document.querySelectorAll('section[id]');
const links = document.querySelectorAll('aside nav a');
const obs = new IntersectionObserver(entries => {
  entries.forEach(e => {
    if (e.isIntersecting) {
      links.forEach(l => l.classList.remove('active'));
      const a = document.querySelector('aside nav a[href="#' + e.target.id + '"]');
      if (a) a.classList.add('active');
    }
  });
}, { threshold: 0.3 });
sections.forEach(s => obs.observe(s));
</script>
</body>
</html>`;
  }
}
