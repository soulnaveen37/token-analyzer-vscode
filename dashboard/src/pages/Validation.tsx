import React, { useState, useMemo } from 'react';
import { useReport } from '../components/ReportProvider.js';
import { ShieldAlert, CheckCircle, AlertTriangle, Info } from 'lucide-react';

export const Validation: React.FC = () => {
  const { report } = useReport();
  const [severityFilter, setSeverityFilter] = useState<'all' | 'error' | 'warning' | 'info'>('all');
  const [ruleFilter, setRuleFilter] = useState<string>('all');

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
        expectedToken: v.expectedToken,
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
              </tr>
            </thead>
            <tbody>
              {filteredItems.length === 0 ? (
                <tr>
                  <td colSpan={5} className="empty-cell text-success font-semibold">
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
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
