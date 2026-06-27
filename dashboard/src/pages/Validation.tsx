import React, { useState, useMemo } from 'react';
import { useReport } from '../components/ReportProvider.js';
import { ShieldAlert, CheckCircle, AlertTriangle, Info } from 'lucide-react';

export const Validation: React.FC = () => {
  const { report } = useReport();
  const [severityFilter, setSeverityFilter] = useState<'all' | 'error' | 'warning' | 'info'>('all');
  const [ruleFilter, setRuleFilter] = useState<string>('all');
  const [fixingId, setFixingId] = useState<string | null>(null);

  const handleQuickFix = async (item: any) => {
    if (!item.rawFilePath || !item.expectedToken) return;
    try {
      setFixingId(item.id);
      const res = await fetch('/api/refactor', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          filePath: item.rawFilePath,
          line: item.line,
          column: item.column,
          oldValue: item.oldValue,
          replacementToken: item.expectedToken
        })
      });
      if (!res.ok) {
        throw new Error('Refactoring failed on backend.');
      }
      // Trigger a silent API reload of the report info
      await fetch('/api/report');
    } catch (err: any) {
      alert(`Error fixing styling: ${err.message}`);
    } finally {
      setFixingId(null);
    }
  };

  const violations = report?.violations || [];
  const unusedTokens = report?.unusedTokens || [];
  const duplicateValues = report?.duplicateValues || [];

  // Compile all validation items into a single normalized list
  const allValidationItems = useMemo(() => {
    const list: Array<{
      id: string;
      ruleName: string;
      severity: 'error' | 'warning' | 'info' | 'critical';
      category: string;
      message: string;
      suggestion: string;
      location: string;
      component: string;
      value: string;
      expectedToken?: string;
      rawFilePath?: string;
      line?: number;
      column?: number;
      oldValue?: string;
    }> = [];

    // 1. Add Unused Tokens
    unusedTokens.forEach((ut, idx) => {
      list.push({
        id: `unused-${idx}`,
        ruleName: 'Unused Token',
        severity: 'warning',
        category: ut.category || 'unknown',
        message: ut.message,
        suggestion: ut.suggestion || 'Consider removing this token',
        location: ut.filePath ? `${ut.filePath.split(/[\\/]/).pop()}:${ut.line ?? 1}` : 'tokens.css',
        component: 'Global',
        value: ut.currentValue || '',
      });
    });

    // 2. Add Duplicate Values
    duplicateValues.forEach((dv, idx) => {
      list.push({
        id: `dup-${idx}`,
        ruleName: 'Duplicate Token Value',
        severity: 'info',
        category: 'theme',
        message: `Value "${dv.value}" is declared by multiple tokens: ${dv.tokens.join(', ')}`,
        suggestion: 'Consider refactoring these tokens under a single variable override name',
        location: 'tokens.css',
        component: 'Global',
        value: dv.value,
      });
    });

    // 3. Add Hardcoded Violations
    violations.forEach((v, idx) => {
      let ruleName = 'Hardcoded styling value';
      const prop = (v.category || '').toLowerCase();
      
      // Determine subclass categories matching our rules
      if (['color', 'background', 'background-color', 'border-color', 'fill', 'stroke'].includes(prop) || (v.currentValue || '').startsWith('#') || (v.currentValue || '').startsWith('rgb') || (v.currentValue || '').startsWith('hsl')) {
        ruleName = 'Hardcoded Color';
      } else if (['margin', 'padding', 'gap', 'row-gap', 'column-gap'].some(k => prop.includes(k)) || (v.currentValue || '').startsWith('p-') || (v.currentValue || '').startsWith('m-')) {
        ruleName = 'Hardcoded Spacing';
      } else if (prop.includes('radius') || (v.currentValue || '').startsWith('rounded-')) {
        ruleName = 'Hardcoded Radius';
      } else if (['font', 'line-height', 'leading-', 'text-'].some(k => prop.includes(k) || (v.currentValue || '').startsWith(k))) {
        ruleName = 'Hardcoded Typography';
      }

      // Check if we have a suggested match
      const matchingToken = report?.tokens.find(t => t.value.trim().toLowerCase() === (v.currentValue || '').trim().toLowerCase());
      const severity = matchingToken ? 'error' : 'warning';

      list.push({
        id: `violation-${idx}`,
        ruleName,
        severity,
        category: prop,
        message: v.message,
        suggestion: v.suggestion || 'Consider adding a token in your design system configurations',
        location: v.filePath 
          ? `${v.filePath.split(/[\\/]/).pop()}:${v.line ?? 1}:${v.column ?? 1}` 
          : 'Unknown',
        component: v.component || 'Global',
        value: v.currentValue || '',
        expectedToken: v.expectedToken || (matchingToken ? matchingToken.name : undefined),
        rawFilePath: v.filePath,
        line: v.line ?? 1,
        column: v.column ?? 1,
        oldValue: v.currentValue || '',
      });
    });

    return list;
  }, [unusedTokens, duplicateValues, violations, report]);

  // Filter list
  const filteredItems = useMemo(() => {
    return allValidationItems.filter((item) => {
      const matchSeverity = severityFilter === 'all' || item.severity === severityFilter;
      const matchRule = ruleFilter === 'all' || item.ruleName === ruleFilter;
      return matchSeverity && matchRule;
    });
  }, [allValidationItems, severityFilter, ruleFilter]);

  // Calculate stats by severity
  const severityStats = useMemo(() => {
    const stats = { error: 0, warning: 0, info: 0 };
    allValidationItems.forEach((item) => {
      if (item.severity === 'error' || item.severity === 'critical') stats.error += 1;
      else if (item.severity === 'warning') stats.warning += 1;
      else if (item.severity === 'info') stats.info += 1;
    });
    return stats;
  }, [allValidationItems]);

  const ruleNames = ['all', 'Unused Token', 'Duplicate Token Value', 'Hardcoded Color', 'Hardcoded Spacing', 'Hardcoded Radius', 'Hardcoded Typography'];

  return (
    <div className="validation-page">
      <div className="page-header">
        <h1>Validation Diagnostics</h1>
        <p className="subtitle">Inspect compilation warnings, unused variables, and token compliance violations</p>
      </div>

      {/* Severity Status Summary Panels */}
      <div className="validation-summary-panels">
        <div className="summary-panel glass-nested border-l-red">
          <div className="panel-header">
            <ShieldAlert className="text-danger" size={20} />
            <h4>Errors</h4>
          </div>
          <div className="panel-val">{severityStats.error}</div>
          <p className="panel-lbl">Deducts token compliance health points</p>
        </div>

        <div className="summary-panel glass-nested border-l-yellow">
          <div className="panel-header">
            <AlertTriangle className="text-warning" size={20} />
            <h4>Warnings</h4>
          </div>
          <div className="panel-val">{severityStats.warning}</div>
          <p className="panel-lbl">Actionable styling improvements</p>
        </div>

        <div className="summary-panel glass-nested border-l-blue">
          <div className="panel-header">
            <Info className="text-primary" size={20} />
            <h4>Informational</h4>
          </div>
          <div className="panel-val">{severityStats.info}</div>
          <p className="panel-lbl">Structural recommendations</p>
        </div>
      </div>

      {/* Main List */}
      <div className="list-panel glass mt-6">
        <div className="filter-bar">
          <div className="flex gap-2">
            {/* Severity filter buttons */}
            <button
              onClick={() => setSeverityFilter('all')}
              className={`filter-btn ${severityFilter === 'all' ? 'active' : ''}`}
            >
              All Severities
            </button>
            <button
              onClick={() => setSeverityFilter('error')}
              className={`filter-btn btn-danger ${severityFilter === 'error' ? 'active' : ''}`}
            >
              Errors ({severityStats.error})
            </button>
            <button
              onClick={() => setSeverityFilter('warning')}
              className={`filter-btn btn-warning ${severityFilter === 'warning' ? 'active' : ''}`}
            >
              Warnings ({severityStats.warning})
            </button>
            <button
              onClick={() => setSeverityFilter('info')}
              className={`filter-btn btn-info ${severityFilter === 'info' ? 'active' : ''}`}
            >
              Info ({severityStats.info})
            </button>
          </div>

          {/* Rule name dropdown */}
          <select
            value={ruleFilter}
            onChange={(e) => setRuleFilter(e.target.value)}
            className="dropdown"
          >
            {ruleNames.map((rule) => (
              <option key={rule} value={rule}>
                {rule === 'all' ? 'All Rules' : rule}
              </option>
            ))}
          </select>
        </div>

        {/* Violations table list */}
        <div className="table-wrapper">
          <table className="data-table">
            <thead>
              <tr>
                <th>Severity</th>
                <th>Rule / Diagnostic</th>
                <th>Target Node</th>
                <th>Message</th>
                <th>Recommended Action</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {filteredItems.length === 0 ? (
                <tr>
                  <td colSpan={6} className="empty-cell text-success font-semibold">
                    <CheckCircle className="inline mr-2 text-success" size={18} />
                    All diagnostic rules passed! Clean design tokens codebase.
                  </td>
                </tr>
              ) : (
                filteredItems.map((item) => (
                  <tr key={item.id}>
                    <td>
                      <span className={`badge badge-severity-${item.severity}`}>
                        {item.severity.toUpperCase()}
                      </span>
                    </td>
                    <td className="bold-cell text-xs">{item.ruleName}</td>
                    <td>
                      <div className="flex flex-col">
                        <span className="font-semibold text-xs truncate max-w-xs">{item.location}</span>
                        {item.component !== 'Global' && (
                          <span className="text-muted text-xs font-mono">&lt;{item.component} /&gt;</span>
                        )}
                      </div>
                    </td>
                    <td className="text-xs max-w-sm text-wrap">{item.message}</td>
                    <td>
                      <span className="text-indigo text-xs font-semibold">{item.suggestion}</span>
                    </td>
                    <td>
                      {item.expectedToken ? (
                        <button
                          disabled={fixingId !== null}
                          onClick={() => handleQuickFix(item)}
                          style={{
                            backgroundColor: fixingId === item.id ? '#4b5563' : '#6366f1',
                            color: '#ffffff',
                            border: 'none',
                            borderRadius: '4px',
                            padding: '4px 8px',
                            fontSize: '0.75rem',
                            fontWeight: 'bold',
                            cursor: fixingId !== null ? 'not-allowed' : 'pointer'
                          }}
                        >
                          {fixingId === item.id ? 'Fixing...' : `Fix to --${item.expectedToken}`}
                        </button>
                      ) : (
                        <span style={{ fontSize: '0.7rem', color: 'rgba(255,255,255,0.3)' }}>Manual review</span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Duplicate Tokens Audit Section */}
      {duplicateValues.length > 0 && (
        <div className="glass p-6 rounded-lg mb-6" style={{ marginTop: '24px', padding: '20px' }}>
          <h2 style={{ fontSize: '1.2rem', marginBottom: '8px', color: '#f3f4f6', display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Info size={20} className="text-info" /> Duplicate Values Audit
          </h2>
          <p style={{ fontSize: '0.85rem', color: 'rgba(255,255,255,0.5)', marginBottom: '16px' }}>
            These values are shared across multiple design tokens. Consider consolidating them under semantic aliases.
          </p>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(320px, 1fr))', gap: '16px' }}>
            {duplicateValues.map((group, idx) => {
              const isColor = group.value.startsWith('#') || group.value.startsWith('rgb') || group.value.startsWith('hsl');
              return (
                <div key={idx} style={{
                  backgroundColor: 'rgba(255,255,255,0.02)',
                  border: '1px solid rgba(255,255,255,0.06)',
                  borderRadius: '8px',
                  padding: '16px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '12px'
                }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                    {isColor && (
                      <div style={{
                        width: '28px',
                        height: '28px',
                        borderRadius: '6px',
                        backgroundColor: group.value,
                        border: '1px solid rgba(255,255,255,0.1)'
                      }} />
                    )}
                    <div>
                      <code style={{ fontSize: '0.9rem', color: '#34d399', fontWeight: 'bold' }}>{group.value}</code>
                      <span style={{ fontSize: '0.7rem', color: 'rgba(255,255,255,0.4)', display: 'block' }}>Duplicate Value</span>
                    </div>
                  </div>
                  <div style={{ borderTop: '1px solid rgba(255,255,255,0.06)', paddingTop: '8px' }}>
                    <span style={{ fontSize: '0.7rem', color: 'rgba(255,255,255,0.4)', textTransform: 'uppercase', fontWeight: 'bold', display: 'block', marginBottom: '6px' }}>
                      Shared By ({group.tokens.length} Tokens)
                    </span>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                      {group.tokens.map(tName => (
                        <span key={tName} style={{
                          backgroundColor: 'rgba(99,102,241,0.12)',
                          border: '1px solid rgba(99,102,241,0.2)',
                          color: '#a5b4fc',
                          fontFamily: 'monospace',
                          fontSize: '0.75rem',
                          padding: '2px 6px',
                          borderRadius: '4px'
                        }}>
                          --{tName}
                        </span>
                      ))}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
