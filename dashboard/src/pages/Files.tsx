import React, { useState, useMemo } from 'react';
import { useReport } from '../components/ReportProvider.js';
import { Search, Eye, FileCode } from 'lucide-react';

export const Files: React.FC = () => {
  const { report } = useReport();
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedFile, setSelectedFile] = useState<string | null>(null);

  const tokens = report?.tokens || [];
  const usages = report?.usages || [];
  const violations = report?.violations || [];

  // Scanned files list
  const fileList = useMemo(() => {
    const files = new Set<string>();
    tokens.forEach((t) => {
      if (t.sourceFile) files.add(t.sourceFile);
    });
    usages.forEach((u) => {
      if (u.filePath) files.add(u.filePath);
    });
    violations.forEach((v) => {
      if (v.filePath) files.add(v.filePath);
    });

    return Array.from(files).filter((file) =>
      file.toLowerCase().includes(searchTerm.toLowerCase())
    );
  }, [tokens, usages, violations, searchTerm]);

  // Compile statistics per file
  const fileReports = useMemo(() => {
    const reports = new Map<string, {
      path: string;
      tokensDefined: number;
      tokenReferences: number;
      violationsCount: number;
      components: Set<string>;
      rawUsages: typeof usages;
      rawViolations: typeof violations;
    }>();

    fileList.forEach((file) => {
      reports.set(file, {
        path: file,
        tokensDefined: 0,
        tokenReferences: 0,
        violationsCount: 0,
        components: new Set<string>(),
        rawUsages: [],
        rawViolations: [],
      });
    });

    tokens.forEach((t) => {
      if (t.sourceFile) {
        const rep = reports.get(t.sourceFile);
        if (rep) rep.tokensDefined += 1;
      }
    });

    usages.forEach((u) => {
      if (u.filePath) {
        const rep = reports.get(u.filePath);
        if (rep) {
          rep.tokenReferences += 1;
          if (u.component) rep.components.add(u.component);
          rep.rawUsages.push(u);
        }
      }
    });

    violations.forEach((v) => {
      if (v.filePath) {
        const rep = reports.get(v.filePath);
        if (rep) {
          rep.violationsCount += 1;
          if (v.component) rep.components.add(v.component);
          rep.rawViolations.push(v);
        }
      }
    });

    return reports;
  }, [fileList, tokens, usages, violations]);

  const selectedReport = selectedFile ? fileReports.get(selectedFile) : null;

  // Calculate unique tokens used inside the selected file, along with line numbers & occurrences
  const uniqueTokensInFile = useMemo(() => {
    if (!selectedReport) return [];
    const tokenMap = new Map<string, { name: string; category: string; lines: number[]; count: number }>();
    
    selectedReport.rawUsages.forEach((u) => {
      const entry = tokenMap.get(u.tokenName) || {
        name: u.tokenName,
        category: tokens.find(t => t.name === u.tokenName)?.category || 'spacing',
        lines: [],
        count: 0
      };
      // Keep line numbers unique
      if (!entry.lines.includes(u.line)) {
        entry.lines.push(u.line);
      }
      entry.count += 1;
      tokenMap.set(u.tokenName, entry);
    });
    
    return Array.from(tokenMap.values()).sort((a, b) => b.count - a.count);
  }, [selectedReport, tokens]);

  return (
    <div className="files-page">
      <div className="page-header">
        <h1>File Explorer</h1>
        <p className="subtitle">Scan file paths, associated component nodes, and design compliance reports</p>
      </div>

      <div className="explorer-layout">
        {/* Files list */}
        <div className="list-panel glass">
          <div className="filter-bar">
            <div className="search-box">
              <Search size={18} />
              <input
                type="text"
                placeholder="Search files..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
              />
            </div>
          </div>

          <div className="table-wrapper">
            <table className="data-table">
              <thead>
                <tr>
                  <th>File Name</th>
                  <th>Tokens Defined</th>
                  <th>Usages</th>
                  <th>Violations</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {fileList.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="empty-cell">No scanned files discovered</td>
                  </tr>
                ) : (
                  fileList.map((file) => {
                    const rep = fileReports.get(file);
                    const baseName = file.split(/[\\/]/).pop() || file;
                    return (
                      <tr
                        key={file}
                        onClick={() => setSelectedFile(file)}
                        className={selectedFile === file ? 'selected-row' : ''}
                      >
                        <td className="bold-cell text-wrap text-xs truncate max-w-xs">{baseName}</td>
                        <td>{rep?.tokensDefined ?? 0}</td>
                        <td>{rep?.tokenReferences ?? 0}</td>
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

        {/* Selected File Details */}
        <div className="details-panel glass">
          {selectedReport ? (
            <div className="details-content">
              <h2>File Summary</h2>
              <div className="details-card">
                <div className="details-row text-wrap">
                  <span className="lbl">Relative Path:</span>
                  <span className="val bold text-wrap text-xs truncate max-w-xs">{selectedReport.path}</span>
                </div>
                <div className="details-row">
                  <span className="lbl">Tokens defined here:</span>
                  <span className="val">{selectedReport.tokensDefined}</span>
                </div>
                <div className="details-row">
                  <span className="lbl">Token usage lines:</span>
                  <span className="val">{selectedReport.tokenReferences}</span>
                </div>
                <div className="details-row">
                  <span className="lbl">Design system violations:</span>
                  <span className={`val font-semibold ${(selectedReport.violationsCount) > 0 ? 'text-danger' : 'text-success'}`}>
                    {selectedReport.violationsCount}
                  </span>
                </div>
              </div>

              {/* Scanned Components list */}
              <h3>Discovered Components</h3>
              <div className="tokens-stack flex-wrap gap-2" style={{ marginBottom: '16px' }}>
                {selectedReport.components.size === 0 ? (
                  <p className="text-muted text-sm">No React components identified in this file</p>
                ) : (
                  Array.from(selectedReport.components).map((comp) => (
                    <span key={comp} className="badge badge-indigo font-mono text-xs">
                      &lt;{comp} /&gt;
                    </span>
                  ))
                )}
              </div>

              {/* Unique Tokens Used list */}
              <h3>Tokens Used Here</h3>
              <div className="usages-stack" style={{ marginBottom: '16px' }}>
                {uniqueTokensInFile.length === 0 ? (
                  <p className="text-muted text-sm">No design tokens referenced in this file</p>
                ) : (
                  <div className="table-wrapper" style={{ border: '1px solid rgba(255,255,255,0.06)', borderRadius: '6px', overflow: 'hidden' }}>
                    <table className="data-table" style={{ fontSize: '0.75rem', width: '100%' }}>
                      <thead>
                        <tr>
                          <th>Token Variable</th>
                          <th>Category</th>
                          <th style={{ textAlign: 'center' }}>Count</th>
                          <th>Line Numbers</th>
                        </tr>
                      </thead>
                      <tbody>
                        {uniqueTokensInFile.map((item) => (
                          <tr key={item.name} style={{ background: 'transparent' }}>
                            <td className="bold-cell font-mono" style={{ color: '#818cf8' }}>--{item.name}</td>
                            <td>
                              <span className={`badge badge-${item.category}`} style={{ fontSize: '0.65rem', padding: '2px 6px' }}>
                                {item.category}
                              </span>
                            </td>
                            <td style={{ textAlign: 'center', fontWeight: 'bold' }}>{item.count}</td>
                            <td style={{ opacity: 0.8, fontFamily: 'monospace' }}>
                              {item.lines.join(', ')}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              {/* Token References inside the file */}
              <h3>Design Token References</h3>
              <div className="usages-stack">
                {selectedReport.rawUsages.length === 0 ? (
                  <p className="text-muted text-sm px-1">No design token references found in this file</p>
                ) : (
                  selectedReport.rawUsages.map((usage, idx) => (
                    <div key={idx} className="usage-item glass-nested">
                      <div className="usage-header">
                        <span className="comp-name">Line {usage.line}:{usage.column} ({usage.component})</span>
                        <span className="usage-badge badge-primary">{usage.usageType}</span>
                      </div>
                      <div className="usage-loc text-xs text-muted mb-1">
                        Token: <code className="font-semibold text-indigo">--{usage.tokenName}</code> | Property: <code>{usage.property}</code>
                      </div>
                      <div className="usage-source">
                        <code>{usage.source}</code>
                      </div>
                    </div>
                  ))
                )}
              </div>

              {/* Style violations inside the file */}
              <h3>Hardcoded Violations</h3>
              <div className="usages-stack">
                {selectedReport.rawViolations.length === 0 ? (
                  <div className="empty-state-panel text-success">
                    <CheckIcon />
                    <span>No style violations inside this file.</span>
                  </div>
                ) : (
                  selectedReport.rawViolations.map((violation, idx) => (
                    <div key={idx} className="usage-item error-item glass-nested">
                      <div className="usage-header">
                        <span className="comp-name text-danger">Line {violation.line ?? 1}:{violation.column ?? 1} ({violation.component ?? 'Global'})</span>
                        <span className="usage-badge badge-error">{violation.severity}</span>
                      </div>
                      <div className="usage-loc text-xs text-muted mb-1">
                        Category/Property: <code>{violation.category}</code> | Raw Value: <code className="text-danger font-semibold">"{violation.currentValue ?? ''}"</code>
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
              <FileCode size={36} className="text-muted" />
              <p>Select a file from the explorer to view detailed metrics and code trace stacks.</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

const CheckIcon = () => (
  <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="text-success mr-2"><path d="M20 6 9 17l-5-5"></path></svg>
);
