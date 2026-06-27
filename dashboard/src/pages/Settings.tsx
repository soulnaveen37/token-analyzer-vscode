import React, { useState, useEffect } from 'react';
import { Shield, Folder, FileText, CheckCircle2, AlertTriangle, Save, RefreshCw } from 'lucide-react';

interface RuleSetting {
  enabled: boolean;
  severity?: 'info' | 'warning' | 'error' | 'critical';
  ignoreCssVariables?: boolean;
  ignoreRgba?: boolean;
  ignoreAlphaColors?: boolean;
  [key: string]: any;
}

interface DashboardConfig {
  project: {
    include: string[];
    exclude: string[];
  };
  rules: Record<string, RuleSetting>;
  report: {
    formats: string[];
    output: string;
  };
  tokenPrefixes: string[];
}

export const Settings: React.FC = () => {
  const [config, setConfig] = useState<DashboardConfig | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  // Input states for comma-separated fields
  const [includesText, setIncludesText] = useState('');
  const [excludesText, setExcludesText] = useState('');
  const [prefixesText, setPrefixesText] = useState('');

  useEffect(() => {
    fetchConfig();
  }, []);

  const fetchConfig = async () => {
    try {
      setLoading(true);
      const res = await fetch('/api/config');
      if (!res.ok) throw new Error('Failed to retrieve configuration');
      const data: DashboardConfig = await res.json();
      setConfig(data);
      
      // Populate text inputs
      setIncludesText(data.project?.include?.join(', ') || '');
      setExcludesText(data.project?.exclude?.join(', ') || '');
      setPrefixesText(data.tokenPrefixes?.join(', ') || '');
    } catch (err: any) {
      setStatus({ type: 'error', message: err.message || 'Failed to fetch settings' });
    } finally {
      setLoading(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!config) return;

    try {
      setSaving(true);
      setStatus(null);

      // Parse text inputs back to arrays
      const updatedConfig: DashboardConfig = {
        ...config,
        project: {
          include: includesText.split(',').map((s) => s.trim()).filter(Boolean),
          exclude: excludesText.split(',').map((s) => s.trim()).filter(Boolean),
        },
        tokenPrefixes: prefixesText.split(',').map((s) => s.trim()).filter(Boolean),
      };

      const res = await fetch('/api/config', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(updatedConfig),
      });

      if (!res.ok) throw new Error('Failed to persist configuration');
      setConfig(updatedConfig);
      setStatus({ type: 'success', message: 'Configuration saved successfully!' });
      
      // Clear status after 3s
      setTimeout(() => setStatus(null), 3000);
    } catch (err: any) {
      setStatus({ type: 'error', message: err.message || 'Failed to save settings' });
    } finally {
      setSaving(false);
    }
  };

  const toggleRule = (ruleId: string) => {
    if (!config) return;
    const rule = config.rules[ruleId] || { enabled: true };
    const updatedRules = {
      ...config.rules,
      [ruleId]: {
        ...rule,
        enabled: !rule.enabled,
      },
    };
    setConfig({ ...config, rules: updatedRules });
  };

  const changeRuleSeverity = (ruleId: string, severity: 'info' | 'warning' | 'error' | 'critical') => {
    if (!config) return;
    const rule = config.rules[ruleId] || { enabled: true };
    const updatedRules = {
      ...config.rules,
      [ruleId]: {
        ...rule,
        severity,
      },
    };
    setConfig({ ...config, rules: updatedRules });
  };

  const toggleColorRuleOption = (optionKey: 'ignoreCssVariables' | 'ignoreRgba' | 'ignoreAlphaColors') => {
    if (!config) return;
    const rule = config.rules['hardcoded-color'] || { enabled: true };
    const updatedRules = {
      ...config.rules,
      'hardcoded-color': {
        ...rule,
        [optionKey]: !rule[optionKey],
      },
    };
    setConfig({ ...config, rules: updatedRules });
  };

  const toggleReportFormat = (format: string) => {
    if (!config) return;
    const formats = config.report?.formats || [];
    const updatedFormats = formats.includes(format)
      ? formats.filter((f) => f !== format)
      : [...formats, format];
    
    setConfig({
      ...config,
      report: {
        ...config.report,
        formats: updatedFormats,
      },
    });
  };

  const handleReportOutputDirChange = (val: string) => {
    if (!config) return;
    setConfig({
      ...config,
      report: {
        ...config.report,
        output: val,
      },
    });
  };

  if (loading) {
    return <div className="loading-state">Loading configuration preferences...</div>;
  }

  if (!config) {
    return (
      <div className="error-state">
        <AlertTriangle size={48} className="error-icon" />
        <h2>Failed to Load Settings</h2>
        <button onClick={fetchConfig} className="btn-retry">Retry</button>
      </div>
    );
  }

  const rulesList = [
    { id: 'unused-token', name: 'Unused Token', desc: 'Flags defined tokens that are not referenced.' },
    { id: 'duplicate-token', name: 'Duplicate Token', desc: 'Flags different design tokens that share identical values.' },
    { id: 'hardcoded-color', name: 'Hardcoded Color', desc: 'Detects raw hex/rgb/hsl colors.' },
    { id: 'hardcoded-spacing', name: 'Hardcoded Spacing', desc: 'Detects raw spacing dimensions (margin, padding, gap).' },
    { id: 'hardcoded-radius', name: 'Hardcoded Radius', desc: 'Detects raw border-radius values.' },
    { id: 'hardcoded-typography', name: 'Hardcoded Typography', desc: 'Detects raw font-sizes and line-heights.' },
  ];

  return (
    <div className="settings-page">
      <div className="page-header">
        <h1>Analyzer Configuration Settings</h1>
        <p className="subtitle">Customize rules, exclusions, and report exporter behavior</p>
      </div>

      {status && (
        <div className={`status-banner ${status.type === 'success' ? 'status-success' : 'status-error'}`}>
          {status.type === 'success' ? <CheckCircle2 size={20} /> : <AlertTriangle size={20} />}
          <span>{status.message}</span>
        </div>
      )}

      <form onSubmit={handleSave} className="settings-grid">
        
        {/* Project Folder Settings */}
        <section className="settings-section glass">
          <div className="section-title">
            <Folder className="section-icon text-info" />
            <h2>Project Directory Workspace</h2>
          </div>
          <div className="form-group">
            <label htmlFor="includes-paths">Include Glob Patterns</label>
            <input
              id="includes-paths"
              type="text"
              className="text-input"
              value={includesText}
              onChange={(e) => setIncludesText(e.target.value)}
              placeholder="e.g. src/**/*, tokens.css"
            />
            <p className="field-desc">Comma-separated glob paths to target scan files.</p>
          </div>
          <div className="form-group">
            <label htmlFor="excludes-paths">Exclude Directories</label>
            <input
              id="excludes-paths"
              type="text"
              className="text-input"
              value={excludesText}
              onChange={(e) => setExcludesText(e.target.value)}
              placeholder="e.g. node_modules, dist, .next"
            />
            <p className="field-desc">Comma-separated directories or file names to skip from scan.</p>
          </div>
          <div className="form-group">
            <label htmlFor="token-prefixes">Custom Token Prefix Matching</label>
            <input
              id="token-prefixes"
              type="text"
              className="text-input"
              value={prefixesText}
              onChange={(e) => setPrefixesText(e.target.value)}
              placeholder="e.g. bg, text, border"
            />
            <p className="field-desc">Prefixes used by React visitors to identify design tokens in classnames.</p>
          </div>
        </section>

        {/* Exporter Exporter Settings */}
        <section className="settings-section glass">
          <div className="section-title">
            <FileText className="section-icon text-success" />
            <h2>Report & Export Destination</h2>
          </div>
          <div className="form-group">
            <label>Report Output Formats</label>
            <div className="checkbox-group">
              {['json', 'html', 'csv', 'md', 'pdf'].map((format) => {
                const formats = config.report?.formats || [];
                const checked = formats.includes(format);
                return (
                  <label key={format} className="checkbox-label">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleReportFormat(format)}
                    />
                    <span>{format.toUpperCase()}</span>
                  </label>
                );
              })}
            </div>
          </div>
          <div className="form-group">
            <label htmlFor="report-output-dir">Report Output Location</label>
            <input
              id="report-output-dir"
              type="text"
              className="text-input"
              value={config.report?.output || ''}
              onChange={(e) => handleReportOutputDirChange(e.target.value)}
              placeholder="e.g. ./reports"
            />
          </div>
        </section>

        {/* Validation Diagnostics Rules */}
        <section className="settings-section rules-section glass">
          <div className="section-title">
            <Shield className="section-icon text-warning" />
            <h2>Compliance Diagnostics Rules</h2>
          </div>

          <div className="rules-list">
            {rulesList.map((rule) => {
              const ruleConfig = config.rules[rule.id] || { enabled: false };
              return (
                <div key={rule.id} className={`rule-row ${ruleConfig.enabled ? 'rule-enabled' : 'rule-disabled'}`}>
                  <div className="rule-info">
                    <div className="rule-header">
                      <label className="switch">
                        <input
                          type="checkbox"
                          checked={ruleConfig.enabled}
                          onChange={() => toggleRule(rule.id)}
                        />
                        <span className="slider round"></span>
                      </label>
                      <h3 className="rule-name">{rule.name}</h3>
                    </div>
                    <p className="rule-desc">{rule.desc}</p>

                    {/* Hardcoded color options */}
                    {rule.id === 'hardcoded-color' && ruleConfig.enabled && (
                      <div className="rule-custom-options">
                        <label className="checkbox-label sub-option">
                          <input
                            type="checkbox"
                            checked={!!ruleConfig.ignoreCssVariables}
                            onChange={() => toggleColorRuleOption('ignoreCssVariables')}
                          />
                          <span>Ignore CSS Variables (e.g. var(--brand))</span>
                        </label>
                        <label className="checkbox-label sub-option">
                          <input
                            type="checkbox"
                            checked={!!ruleConfig.ignoreRgba}
                            onChange={() => toggleColorRuleOption('ignoreRgba')}
                          />
                          <span>Ignore RGBA</span>
                        </label>
                        <label className="checkbox-label sub-option">
                          <input
                            type="checkbox"
                            checked={!!ruleConfig.ignoreAlphaColors}
                            onChange={() => toggleColorRuleOption('ignoreAlphaColors')}
                          />
                          <span>Ignore Alpha Channel Colors (#RGBA, hsla, slashes)</span>
                        </label>
                      </div>
                    )}
                  </div>

                  {ruleConfig.enabled && (
                    <div className="rule-severity-selector">
                      <label htmlFor={`severity-${rule.id}`}>Severity</label>
                      <select
                        id={`severity-${rule.id}`}
                        value={ruleConfig.severity || 'warning'}
                        onChange={(e) => changeRuleSeverity(rule.id, e.target.value as any)}
                        className="select-input"
                      >
                        <option value="info">Info</option>
                        <option value="warning">Warning</option>
                        <option value="error">Error</option>
                        <option value="critical">Critical</option>
                      </select>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>

        {/* Save Bar */}
        <div className="actions-bar glass">
          <button type="submit" disabled={saving} className="btn-primary">
            {saving ? <RefreshCw className="animate-spin" size={18} /> : <Save size={18} />}
            <span>{saving ? 'Saving...' : 'Save Configuration'}</span>
          </button>
        </div>

      </form>
    </div>
  );
};
