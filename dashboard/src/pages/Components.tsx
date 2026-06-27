import React, { useState, useMemo } from 'react';
import { useReport } from '../components/ReportProvider.js';
import { Search, Eye, FileText, Settings } from 'lucide-react';

export const Components: React.FC = () => {
  const { report } = useReport();
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedComp, setSelectedComp] = useState<string | null>(null);

  const usages = report?.usages || [];
  const violations = report?.violations || [];

  // Get unique component names
  const componentNames = useMemo(() => {
    const names = new Set<string>();
    usages.forEach((u) => {
      if (u.component) names.add(u.component);
    });
    violations.forEach((v) => {
      if (v.component) names.add(v.component);
    });
    
    // Convert to list and filter by search term
    return Array.from(names).filter((name) =>
      name.toLowerCase().includes(searchTerm.toLowerCase())
    );
  }, [usages, violations, searchTerm]);

  // Compile details for each component
  const componentReports = useMemo(() => {
    const reports = new Map<string, {
      name: string;
      tokensUsed: Set<string>;
      violationsCount: number;
      files: Set<string>;
      rawViolations: typeof violations;
      rawUsages: typeof usages;
    }>();

    componentNames.forEach((name) => {
      reports.set(name, {
        name,
        tokensUsed: new Set<string>(),
        violationsCount: 0,
        files: new Set<string>(),
        rawViolations: [],
        rawUsages: [],
      });
    });

    usages.forEach((u) => {
      if (u.component) {
        const rep = reports.get(u.component);
        if (rep) {
          rep.tokensUsed.add(u.tokenName);
          if (u.filePath) rep.files.add(u.filePath);
          rep.rawUsages.push(u);
        }
      }
    });

    violations.forEach((v) => {
      if (v.component) {
        const rep = reports.get(v.component);
        if (rep) {
          rep.violationsCount += 1;
          if (v.filePath) rep.files.add(v.filePath);
          rep.rawViolations.push(v);
        }
      }
    });

    return reports;
  }, [componentNames, usages, violations]);

  const selectedReport = selectedComp ? componentReports.get(selectedComp) : null;

  // Filter instances of the selected component
  const componentInstances = useMemo(() => {
    const list: any[] = (report as any)?.componentInstances || [];
    if (!selectedReport) return [];
    return list.filter((inst) => inst.name === selectedReport.name);
  }, [selectedReport, report]);

  return (
    <div className="components-page">
      <div className="page-header">
        <h1>Component Explorer</h1>
        <p className="subtitle">Review layout styles, used design tokens, and hardcoded declarations per React component</p>
      </div>

      <div className="explorer-layout">
        {/* Components list */}
        <div className="list-panel glass">
          <div className="filter-bar">
            <div className="search-box">
              <Search size={18} />
              <input
                type="text"
                placeholder="Search components..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
              />
            </div>
          </div>

          <div className="table-wrapper">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Component</th>
                  <th>Tokens Used</th>
                  <th>Violations</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {componentNames.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="empty-cell">No components discovered</td>
                  </tr>
                ) : (
                  componentNames.map((name) => {
                    const rep = componentReports.get(name);
                    return (
                      <tr
                        key={name}
                        onClick={() => setSelectedComp(name)}
                        className={selectedComp === name ? 'selected-row' : ''}
                      >
                        <td className="bold-cell font-mono">&lt;{name} /&gt;</td>
                        <td>{rep?.tokensUsed.size ?? 0}</td>
                        <td>
                          <span className={(rep?.violationsCount ?? 0) > 0 ? 'text-danger font-semibold' : 'text-success'}>
                            {rep?.violationsCount ?? 0}
                          </span>
                        </td>
                        <td>
                          <button className="btn-icon">
                            <Eye size={16} />
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Selected Component Details */}
        <div className="details-panel glass">
          {selectedReport ? (
            <div className="details-content">
              <h2>&lt;{selectedReport.name} /&gt; Overview</h2>
              <div className="details-card">
                <div className="details-row">
                  <span className="lbl">Tokens Referenced:</span>
                  <span className="val bold">{selectedReport.tokensUsed.size}</span>
                </div>
                <div className="details-row">
                  <span className="lbl">Hardcoded styling lines:</span>
                  <span className={`val font-semibold ${(selectedReport.violationsCount) > 0 ? 'text-danger' : 'text-success'}`}>
                    {selectedReport.violationsCount}
                  </span>
                </div>
                <div className="details-row">
                  <span className="lbl">Files defining component:</span>
                  <div className="flex flex-col gap-1 max-w-xs text-right">
                    {Array.from(selectedReport.files).map((f, i) => (
                      <div key={i} className="file-link text-xs truncate">
                        <FileText size={12} />
                        {f.split(/[\\/]/).pop()}
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* Tokens list */}
              <h3>Referenced Design Tokens</h3>
              <div className="tokens-stack flex-wrap gap-2">
                {selectedReport.tokensUsed.size === 0 ? (
                  <p className="text-muted text-sm">No token references in component styles</p>
                ) : (
                  Array.from(selectedReport.tokensUsed).map((tk) => {
                    const tokenObj = report?.tokens.find((t) => t.name === tk);
                    return (
                      <span key={tk} className={`badge badge-${tokenObj?.category || 'primary'} text-xs font-mono`}>
                        --{tk}
                      </span>
                    );
                  })
                )}
              </div>

              {/* Component Instances Props Audit */}
              <h3>Props Configuration Audit ({componentInstances.length} instances)</h3>
              <div className="usages-stack" style={{ marginBottom: '24px' }}>
                {componentInstances.length === 0 ? (
                  <p className="text-muted text-sm">No JSX instances logged in React files.</p>
                ) : (
                  componentInstances.map((inst, idx) => {
                    const propKeys = Object.keys(inst.props);
                    return (
                      <div key={idx} className="usage-item glass-nested mb-3" style={{ padding: '12px' }}>
                        <div className="usage-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                          <span style={{ fontSize: '0.8rem', color: '#818cf8', fontWeight: 'bold' }}>
                            &lt;{inst.name} /&gt;
                          </span>
                          <span style={{ fontSize: '0.7rem', opacity: 0.6 }}>
                            {inst.filePath.split(/[\\/]/).pop()}:{inst.line}
                          </span>
                        </div>
                        <div className="props-list" style={{ marginTop: '8px', display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                          {propKeys.length === 0 ? (
                            <span style={{ fontSize: '0.7rem', color: 'rgba(255,255,255,0.4)', fontStyle: 'italic' }}>No props passed</span>
                          ) : (
                            propKeys.map((key) => (
                              <span key={key} style={{ 
                                display: 'inline-flex',
                                alignItems: 'center',
                                backgroundColor: 'rgba(255,255,255,0.05)',
                                border: '1px solid rgba(255,255,255,0.08)',
                                borderRadius: '4px',
                                padding: '2px 6px',
                                fontSize: '0.7rem',
                                fontFamily: 'monospace'
                              }}>
                                <span style={{ color: '#a5b4fc' }}>{key}</span>
                                <span style={{ color: 'rgba(255,255,255,0.4)', margin: '0 4px' }}>=</span>
                                <span style={{ color: '#34d399' }}>"{inst.props[key]}"</span>
                              </span>
                            ))
                          )}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>

              {/* Violations stack */}
              <h3>Hardcoded Value Violations</h3>
              <div className="usages-stack">
                {selectedReport.rawViolations.length === 0 ? (
                  <div className="empty-state-panel text-success">
                    <CheckCircle2Icon />
                    <span>Clean styles! No hardcoded design system violations found.</span>
                  </div>
                ) : (
                  selectedReport.rawViolations.map((violation, idx) => (
                    <div key={idx} className="usage-item error-item glass-nested">
                      <div className="usage-header">
                        <span className="comp-name text-danger">Line {violation.line ?? 1}:{violation.column ?? 1}</span>
                        <span className="usage-badge badge-error">{violation.severity}</span>
                      </div>
                      <div className="usage-loc text-xs text-muted mb-1">
                        Category/Property: <code>{violation.category}</code> | Value: <code className="text-red font-semibold">"{violation.currentValue ?? ''}"</code>
                      </div>
                      <div className="usage-source">
                        <code>{violation.message}</code>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          ) : (
            <div className="empty-details">
              <Settings size={36} className="text-muted" />
              <p>Select a React component from the list to explore design tokens and styling violations.</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

const CheckCircle2Icon = () => (
  <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="text-success mr-2"><path d="M12 22c5.523 0 10-4.477 10-10S17.523 2 12 2 2 6.477 2 12s4.477 10 10 10z"></path><path d="m9 12 2 2 4-4"></path></svg>
);
