import React from 'react';
import { useReport } from '../components/ReportProvider.js';
import { ResponsiveContainer, PieChart, Pie, Cell, BarChart, Bar, XAxis, YAxis, Tooltip, Legend } from 'recharts';
import { ShieldCheck, FileText, Blocks, Layout, Copy, AlertTriangle, CheckCircle } from 'lucide-react';

export const Overview: React.FC = () => {
  const { report, error, loading } = useReport();

  if (loading) {
    return <div className="loading-state">Loading static analysis data...</div>;
  }

  if (error || !report) {
    return (
      <div className="error-state">
        <AlertTriangle size={48} className="error-icon" />
        <h2>Failed to Load Report</h2>
        <p>{error || 'Database report.json is empty or not found.'}</p>
      </div>
    );
  }

  const { summary, tokens, duplicateValues } = report;
  
  // Calculate validation health score: e.g. Max 100%, deduct points for violations (Critical/Error weight, Warnings weight)
  const totalIssues = summary.totalViolations;
  const healthScore = Math.max(0, Math.min(100, Math.round(100 - (totalIssues * 2) - (summary.unusedTokens * 0.5))));

  // Group tokens by Category for Pie Chart
  const categoriesMap = new Map<string, number>();
  tokens.forEach((t) => {
    categoriesMap.set(t.category, (categoriesMap.get(t.category) || 0) + 1);
  });
  const categoryData = Array.from(categoriesMap.entries()).map(([name, value]) => ({
    name: name.charAt(0).toUpperCase() + name.slice(1),
    value,
  }));

  // Violations category distribution for Bar Chart
  const violationData = [
    { name: 'Colors', count: summary.hardcodedColors },
    { name: 'Spacing', count: summary.hardcodedSpacing },
    { name: 'Radius', count: summary.hardcodedRadius },
    { name: 'Typography', count: summary.hardcodedTypography },
  ];

  const COLORS = ['#8884d8', '#82ca9d', '#ffc658', '#ff7300', '#00c49f', '#0088fe', '#ffbb28'];

  return (
    <div className="overview-page">
      <div className="page-header">
        <h1>Design System Overview</h1>
        <p className="subtitle">Metrics compiled from static analysis workspace</p>
      </div>

      {/* Health Score Panel */}
      <div className="health-card glass">
        <div className="health-info">
          <h3>Workspace Health Score</h3>
          <div className="score-badge">
            <span className="score-num">{healthScore}%</span>
          </div>
          <p className="score-desc">
            {healthScore >= 90 ? 'Excellent token compliance!' : healthScore >= 70 ? 'Good, but has absolute sizing exceptions.' : 'Needs tokenization cleanup.'}
          </p>
        </div>
        <div className="health-metrics">
          <div className="metric-row">
            <ShieldCheck size={18} className="text-success" />
            <span>Used Tokens: <strong>{summary.usedTokens}</strong> / {summary.totalTokens}</span>
          </div>
          <div className="metric-row">
            <FileText size={18} className="text-warning" />
            <span>Files Scanned: <strong>{summary.filesScanned}</strong></span>
          </div>
          <div className="metric-row">
            <Blocks size={18} className="text-primary" />
            <span>React Components: <strong>{summary.componentsScanned}</strong></span>
          </div>
        </div>
      </div>

      {/* Summary Cards Grid */}
      <div className="metrics-grid">
        <div className="metric-card glass">
          <div className="card-icon bg-blue-glow"><Layout size={24} /></div>
          <div className="card-val">{summary.totalTokens}</div>
          <div className="card-lbl">Total Tokens</div>
        </div>
        <div className="metric-card glass">
          <div className="card-icon bg-green-glow"><CheckCircle size={24} /></div>
          <div className="card-val">{summary.usedTokens}</div>
          <div className="card-lbl">Used Tokens</div>
        </div>
        <div className="metric-card glass">
          <div className="card-icon bg-yellow-glow"><AlertTriangle size={24} /></div>
          <div className="card-val">{summary.unusedTokens}</div>
          <div className="card-lbl">Unused Tokens</div>
        </div>
        <div className="metric-card glass">
          <div className="card-icon bg-purple-glow"><Copy size={24} /></div>
          <div className="card-val">{duplicateValues.length}</div>
          <div className="card-lbl">Duplicate Values</div>
        </div>
        <div className="metric-card glass">
          <div className="card-icon bg-red-glow"><AlertTriangle size={24} /></div>
          <div className="card-val">{summary.totalViolations}</div>
          <div className="card-lbl">Hardcoded Values</div>
        </div>
      </div>

      {/* Visualizations Panel */}
      <div className="charts-container">
        {/* Token categories distribution */}
        <div className="chart-card glass">
          <h3>Token Categories Distribution</h3>
          <div className="chart-wrapper">
            <ResponsiveContainer width="100%" height={260}>
              <PieChart>
                <Pie
                  data={categoryData}
                  cx="50%"
                  cy="50%"
                  innerRadius={60}
                  outerRadius={80}
                  paddingAngle={5}
                  dataKey="value"
                >
                  {categoryData.map((_, index) => (
                    <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip />
                <Legend />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Hardcoded values category distribution */}
        <div className="chart-card glass">
          <h3>Hardcoded Values Distribution</h3>
          <div className="chart-wrapper">
            <ResponsiveContainer width="100%" height={260}>
              <BarChart data={violationData}>
                <XAxis dataKey="name" stroke="var(--text-secondary)" />
                <YAxis stroke="var(--text-secondary)" />
                <Tooltip cursor={{ fill: 'rgba(255,255,255,0.05)' }} />
                <Bar dataKey="count" fill="#ff7300" radius={[4, 4, 0, 0]}>
                  {violationData.map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={entry.count > 0 ? '#ff7300' : '#82ca9d'} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
    </div>
  );
};
