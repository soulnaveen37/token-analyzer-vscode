import React, { useState, useMemo } from 'react';
import { useReport } from '../components/ReportProvider.js';
import type { ReportToken } from '../types/report.js';
import { Search, AlertCircle, FileText, CheckCircle2, Copy, Check } from 'lucide-react';

export const Tokens: React.FC = () => {
  const { report } = useReport();
  const [searchTerm, setSearchTerm] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [typeFilter, setTypeFilter] = useState('all'); // 'all' | 'primary' | 'alias'
  const [selectedToken, setSelectedToken] = useState<ReportToken | null>(null);
  const [copiedTokenName, setCopiedTokenName] = useState<string | null>(null);

  const tokens = report?.tokens || [];
  const usages = report?.usages || [];

  // Helper to determine if a token is a primary (base) or alias (semantic) token
  const isPrimaryToken = (value: string): boolean => {
    return !value.includes('var(');
  };

  // Categories list with counts
  const categories = useMemo(() => {
    const cats = new Set(tokens.map((t) => t.category));
    return ['all', ...Array.from(cats)];
  }, [tokens]);

  // Filtered & Searched tokens list
  const filteredTokens = useMemo(() => {
    return tokens.filter((t) => {
      const matchSearch = t.name.toLowerCase().includes(searchTerm.toLowerCase()) || 
                          t.value.toLowerCase().includes(searchTerm.toLowerCase());
      const matchCategory = categoryFilter === 'all' || t.category === categoryFilter;
      
      const isPrimary = isPrimaryToken(t.value);
      const matchType = typeFilter === 'all' || 
                        (typeFilter === 'primary' && isPrimary) || 
                        (typeFilter === 'alias' && !isPrimary);

      return matchSearch && matchCategory && matchType;
    });
  }, [tokens, searchTerm, categoryFilter, typeFilter]);

  // Calculate usage count map
  const usageCountMap = useMemo(() => {
    const map = new Map<string, number>();
    usages.forEach((u) => {
      map.set(u.tokenName, (map.get(u.tokenName) || 0) + 1);
    });
    return map;
  }, [usages]);

  // Token Stats summary
  const stats = useMemo(() => {
    const total = tokens.length;
    const primary = tokens.filter(t => isPrimaryToken(t.value)).length;
    const alias = total - primary;
    const used = tokens.filter(t => (usageCountMap.get(t.name) || 0) > 0).length;
    const unused = total - used;
    return { total, primary, alias, used, unused };
  }, [tokens, usageCountMap]);

  // Calculate usages of selected token
  const selectedTokenUsages = useMemo(() => {
    if (!selectedToken) return [];
    return usages.filter((u) => u.tokenName === selectedToken.name);
  }, [selectedToken, usages]);

  const handleCopy = (tokenName: string, e: React.MouseEvent) => {
    e.stopPropagation();
    const tokenVar = `var(--${tokenName})`;
    navigator.clipboard.writeText(tokenVar);
    setCopiedTokenName(tokenName);
    setTimeout(() => {
      setCopiedTokenName(null);
    }, 2000);
  };

  return (
    <div className="tokens-page">
      <div className="page-header">
        <h1>Design Token Explorer</h1>
        <p className="subtitle">Inspect tokens schema dictionary, usage traces, and theme overrides</p>
      </div>

      {/* Mini Stats Summary Cards */}
      <div className="tokens-stats-container">
        <div className="mini-stat-card glass">
          <span className="stat-label">Total Vocabulary</span>
          <span className="stat-value">{stats.total}</span>
        </div>
        <div className="mini-stat-card glass">
          <span className="stat-label">Primary (Base) Tokens</span>
          <span className="stat-value text-info">{stats.primary}</span>
        </div>
        <div className="mini-stat-card glass">
          <span className="stat-label">Alias (Semantic) Tokens</span>
          <span className="stat-value text-indigo">{stats.alias}</span>
        </div>
        <div className="mini-stat-card glass">
          <span className="stat-label">Used / Unused</span>
          <span className="stat-value text-success">
            {stats.used} <span className="slash">/</span> <span className="text-warn">{stats.unused}</span>
          </span>
        </div>
      </div>

      <div className="explorer-layout">
        {/* Main List */}
        <div className="list-panel glass">
          <div className="filter-bar-vertical">
            <div className="filter-bar">
              {/* Search Input */}
              <div className="search-box">
                <Search size={18} />
                <input
                  type="text"
                  placeholder="Search by token name or value..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                />
              </div>
              
              {/* Category dropdown */}
              <select
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                className="dropdown"
              >
                {categories.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat === 'all' ? 'All Categories' : cat.charAt(0).toUpperCase() + cat.slice(1)}
                  </option>
                ))}
              </select>
            </div>

            {/* Segmented control for Token Classification Types */}
            <div className="segmented-control">
              <button 
                type="button" 
                className={`seg-btn ${typeFilter === 'all' ? 'active' : ''}`}
                onClick={() => setTypeFilter('all')}
              >
                All Type ({stats.total})
              </button>
              <button 
                type="button" 
                className={`seg-btn ${typeFilter === 'primary' ? 'active' : ''}`}
                onClick={() => setTypeFilter('primary')}
              >
                Primary ({stats.primary})
              </button>
              <button 
                type="button" 
                className={`seg-btn ${typeFilter === 'alias' ? 'active' : ''}`}
                onClick={() => setTypeFilter('alias')}
              >
                Alias ({stats.alias})
              </button>
            </div>
          </div>

          <div className="table-wrapper">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Token Name</th>
                  <th>Category</th>
                  <th>Type</th>
                  <th>Value</th>
                  <th>Usages</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredTokens.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="empty-cell">No matching tokens found</td>
                  </tr>
                ) : (
                  filteredTokens.map((token) => {
                    const uCount = usageCountMap.get(token.name) || 0;
                    const isPrimary = isPrimaryToken(token.value);
                    return (
                      <tr
                        key={token.name}
                        onClick={() => setSelectedToken(token)}
                        className={selectedToken?.name === token.name ? 'selected-row' : ''}
                      >
                        <td className="bold-cell">
                          <span className="token-name-label">--{token.name}</span>
                        </td>
                        <td>
                          <span className={`badge badge-${token.category}`}>
                            {token.category}
                          </span>
                        </td>
                        <td>
                          <span className={`classification-badge ${isPrimary ? 'class-primary' : 'class-alias'}`}>
                            {isPrimary ? 'Primary' : 'Alias'}
                          </span>
                        </td>
                        <td className="mono-cell value-cell">
                          {token.category === 'color' && (
                            <span className="color-swatch" style={{ backgroundColor: token.value }} />
                          )}
                          <span className="val-text">{token.value}</span>
                        </td>
                        <td>
                          <span className={uCount > 0 ? 'text-success font-semibold' : 'text-muted'}>
                            {uCount}
                          </span>
                        </td>
                        <td className="actions-cell">
                          <button 
                            type="button"
                            className="btn-icon" 
                            title="Copy var() wrapper"
                            onClick={(e) => handleCopy(token.name, e)}
                          >
                            {copiedTokenName === token.name ? (
                              <Check size={16} className="text-success" />
                            ) : (
                              <Copy size={16} />
                            )}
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

        {/* Selected Details Panel */}
        <div className="details-panel glass">
          {selectedToken ? (
            <div className="details-content">
              <h3>Token Details</h3>
              <div className="details-card">
                <div className="details-row">
                  <span className="lbl">CSS Variable:</span>
                  <div className="variable-copy-container">
                    <code className="mono val bold text-wrap">--{selectedToken.name}</code>
                    <button 
                      type="button" 
                      className="btn-icon small-copy-btn" 
                      onClick={(e) => handleCopy(selectedToken.name, e)}
                    >
                      {copiedTokenName === selectedToken.name ? <Check size={14} className="text-success" /> : <Copy size={14} />}
                    </button>
                  </div>
                </div>
                <div className="details-row">
                  <span className="lbl">Category:</span>
                  <span className={`badge badge-${selectedToken.category}`}>{selectedToken.category}</span>
                </div>
                <div className="details-row">
                  <span className="lbl">Token Type:</span>
                  <span className={`classification-badge ${isPrimaryToken(selectedToken.value) ? 'class-primary' : 'class-alias'}`}>
                    {isPrimaryToken(selectedToken.value) ? 'Primary (Base Value)' : 'Alias (Referenced Token)'}
                  </span>
                </div>
                <div className="details-row">
                  <span className="lbl">Base Value:</span>
                  <span className="val color-preview-row">
                    {selectedToken.category === 'color' && (
                      <span className="color-indicator" style={{ backgroundColor: selectedToken.value }} />
                    )}
                    <code className="mono">{selectedToken.value}</code>
                  </span>
                </div>
                {selectedToken.values && selectedToken.values.length > 1 && (
                  <div className="details-row">
                    <span className="lbl">Theme Overrides:</span>
                    <div className="theme-values-stack">
                      {selectedToken.values.map((v, i) => (
                        <div key={i} className="theme-value-item">
                          {selectedToken.category === 'color' && (
                            <span className="color-indicator small" style={{ backgroundColor: v }} />
                          )}
                          <code className="mono">{v}</code>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
                <div className="details-row">
                  <span className="lbl">Source File:</span>
                  <span className="val file-link text-wrap">
                    <FileText size={14} />
                    {selectedToken.sourceFile}:{selectedToken.lineNumber}
                  </span>
                </div>
              </div>

              <h3>Component Usages ({selectedTokenUsages.length})</h3>
              <div className="usages-stack">
                {selectedTokenUsages.length === 0 ? (
                  <div className="empty-state-panel text-muted">
                    <AlertCircle size={20} />
                    <span>No usages discovered in React codebase</span>
                  </div>
                ) : (
                  selectedTokenUsages.map((usage, idx) => (
                    <div key={idx} className="usage-item glass-nested">
                      <div className="usage-header">
                        <span className="comp-name">&lt;{usage.component} /&gt;</span>
                        <span className="usage-badge">{usage.usageType}</span>
                      </div>
                      <div className="usage-loc">
                        {usage.filePath.split(/[\\/]/).pop()}:{usage.line}
                      </div>
                      <div className="usage-source">
                        <code>{usage.source}</code>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          ) : (
            <div className="empty-details">
              <CheckCircle2 size={36} className="text-muted" />
              <p>Select a token from the table to view its components and overrides details.</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
