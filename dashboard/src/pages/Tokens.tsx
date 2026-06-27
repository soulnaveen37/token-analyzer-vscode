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
  const [showVisualTree, setShowVisualTree] = useState(false);

  const tokens = report?.tokens || [];
  const usages = report?.usages || [];

  // Helper to determine if a token is a primary (base) or alias (semantic) token
  const isPrimaryToken = (value: string): boolean => {
    return !value.includes('var(');
  };

  // Helper to resolve the token inheritance chain recursively
  const getInheritanceChain = (tokenName: string): string[] => {
    const chain: string[] = [tokenName];
    let current = tokens.find((t) => t.name === tokenName);
    while (current && /var\(\s*--/.test(current.value)) {
      const match = /var\(\s*--([a-zA-Z0-9_-]+)\s*[,)]/.exec(current.value);
      if (match) {
        const nextTokenName = match[1];
        if (chain.includes(nextTokenName)) {
          break; // Avoid infinite loops on circular references
        }
        chain.push(nextTokenName);
        current = tokens.find((t) => t.name === nextTokenName);
      } else {
        break;
      }
    }
    return chain;
  };

  // Helper to get child tokens that inherit/reference this token recursively
  const getChildTokens = (tokenName: string): string[] => {
    const children: string[] = [];
    const queue = [tokenName];
    while (queue.length > 0) {
      const current = queue.shift()!;
      tokens.forEach((t) => {
        // Matches var(--name) with spaces or fallback default values
        const varRegex = new RegExp(`var\\(\\s*--${current}\\s*[,)]`);
        if (varRegex.test(t.value)) {
          if (!children.includes(t.name)) {
            children.push(t.name);
            queue.push(t.name);
          }
        }
      });
    }
    return children;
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

  // Group usages by filePath
  const groupedUsages = useMemo(() => {
    const groups = new Map<string, { filePath: string; occurrences: number; list: typeof selectedTokenUsages }>();
    selectedTokenUsages.forEach((u) => {
      const entry = groups.get(u.filePath) || { filePath: u.filePath, occurrences: 0, list: [] };
      entry.occurrences += 1;
      entry.list.push(u);
      groups.set(u.filePath, entry);
    });
    return Array.from(groups.values()).sort((a, b) => b.occurrences - a.occurrences);
  }, [selectedTokenUsages]);

  // Compute selected token inheritance chain
  const selectedTokenChain = useMemo(() => {
    if (!selectedToken) return [];
    return getInheritanceChain(selectedToken.name);
  }, [selectedToken, tokens]);

  // Compute child tokens that inherit from selected token
  const selectedTokenChildren = useMemo(() => {
    if (!selectedToken) return [];
    return getChildTokens(selectedToken.name);
  }, [selectedToken, tokens]);

  // Track expanded files in Column 3 tree view
  const [expandedTreeFiles, setExpandedTreeFiles] = useState<Record<string, boolean>>({});
  const [expandedChildTokens, setExpandedChildTokens] = useState<Record<string, boolean>>({});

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
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
                <h3 style={{ margin: 0 }}>Token Details</h3>
                <button
                  onClick={() => setShowVisualTree(true)}
                  style={{
                    backgroundColor: 'rgba(99, 102, 241, 0.15)',
                    border: '1px solid rgba(99, 102, 241, 0.3)',
                    color: '#a5b4fc',
                    padding: '6px 12px',
                    borderRadius: '4px',
                    fontSize: '0.75rem',
                    cursor: 'pointer',
                    fontWeight: 'bold'
                  }}
                >
                  Fullscreen Visual Tree
                </button>
              </div>

              {/* Visual Inheritance Chain Trace Line */}
              {selectedTokenChain.length > 1 && (
                <div className="inheritance-trace-container mb-4" style={{ backgroundColor: 'rgba(255,255,255,0.03)', border: '1px dashed rgba(255,255,255,0.1)', borderRadius: '6px', padding: '12px' }}>
                  <span className="lbl text-[10px] text-muted uppercase tracking-wider block mb-2 font-semibold">Inheritance Chain:</span>
                  <div className="trace-flow-line" style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '8px', fontSize: '0.75rem' }}>
                    {selectedTokenChain.map((name, idx) => {
                      const tok = tokens.find(t => t.name === name);
                      const isLast = idx === selectedTokenChain.length - 1;
                      return (
                        <React.Fragment key={name}>
                          <span 
                            onClick={() => tok && setSelectedToken(tok)}
                            style={{ 
                              cursor: tok ? 'pointer' : 'default',
                              fontWeight: name === selectedToken.name ? 'bold' : 'normal',
                              color: name === selectedToken.name ? '#818cf8' : '#cbd5e1',
                              textDecoration: tok && name !== selectedToken.name ? 'underline' : 'none',
                              padding: '2px 6px',
                              backgroundColor: name === selectedToken.name ? 'rgba(99,102,241,0.15)' : 'rgba(255,255,255,0.05)',
                              borderRadius: '3px',
                              fontFamily: 'monospace'
                            }}
                            title={tok ? `Value: ${tok.value}. Click to select.` : ''}
                          >
                            --{name}
                          </span>
                          {!isLast && <span style={{ color: 'rgba(255,255,255,0.3)' }}>➔</span>}
                        </React.Fragment>
                      );
                    })}
                  </div>
                </div>
              )}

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
                  <span className="lbl">Total Occurrences:</span>
                  <span className="val bold text-success">{selectedTokenUsages.length} times</span>
                </div>
                <div className="details-row">
                  <span className="lbl">Unique Files:</span>
                  <span className="val bold text-indigo">{groupedUsages.length} files</span>
                </div>
                <div className="details-row">
                  <span className="lbl">Downstream Mappings:</span>
                  <span className="val bold text-info">{selectedTokenChildren.length} child tokens</span>
                </div>
                {selectedTokenChildren.length > 0 && (
                  <div className="details-row" style={{ flexDirection: 'column', alignItems: 'stretch', gap: '8px' }}>
                    <span className="lbl" style={{ marginBottom: '4px' }}>Child Tokens List:</span>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                      {selectedTokenChildren.map(child => {
                        const tok = tokens.find(t => t.name === child);
                        return (
                          <span 
                            key={child}
                            onClick={() => tok && setSelectedToken(tok)}
                            style={{
                              cursor: tok ? 'pointer' : 'default',
                              backgroundColor: 'rgba(52, 211, 153, 0.1)',
                              border: '1px solid rgba(52, 211, 153, 0.2)',
                              color: '#34d399',
                              fontFamily: 'monospace',
                              fontSize: '0.7rem',
                              padding: '2px 6px',
                              borderRadius: '4px'
                            }}
                            title={`Click to view ${child}`}
                          >
                            --{child}
                          </span>
                        );
                      })}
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
                {groupedUsages.length === 0 ? (
                  <div className="empty-state-panel text-muted">
                    <AlertCircle size={20} />
                    <span>No usages discovered in React codebase</span>
                  </div>
                ) : (
                  groupedUsages.map((group, groupIdx) => (
                    <div key={groupIdx} className="usage-item glass-nested mb-3" style={{ padding: '12px' }}>
                      <div className="usage-header" style={{ borderBottom: '1px solid rgba(255,255,255,0.08)', paddingBottom: '6px', marginBottom: '8px' }}>
                        <span className="comp-name" style={{ fontSize: '0.8rem', color: '#818cf8', wordBreak: 'break-all' }} title={group.filePath}>
                          {group.filePath}
                        </span>
                        <span className="usage-badge" style={{ backgroundColor: 'rgba(99,102,241,0.15)', color: '#a5b4fc' }}>
                          {group.occurrences} {group.occurrences === 1 ? 'usage' : 'usages'}
                        </span>
                      </div>
                      <div className="grouped-usages-list" style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                        {group.list.map((usage, idx) => (
                          <div key={idx} className="nested-usage-item" style={{ borderLeft: '2px solid rgba(99,102,241,0.4)', paddingLeft: '8px' }}>
                            <div className="usage-header" style={{ fontSize: '0.75rem', color: '#d1d5db', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                              <span>Line {usage.line}:{usage.column} ({usage.component})</span>
                              <span style={{ fontSize: '0.65rem', textTransform: 'uppercase', opacity: 0.6 }}>{usage.usageType}</span>
                            </div>
                            <div className="usage-source" style={{ marginTop: '4px' }}>
                              <code style={{ fontSize: '0.7rem', display: 'block', overflowX: 'auto', whiteSpace: 'pre', padding: '4px', backgroundColor: 'rgba(0,0,0,0.2)', borderRadius: '3px' }}>{usage.source}</code>
                            </div>
                          </div>
                        ))}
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

      {showVisualTree && selectedToken && (
        <div className="fullscreen-modal-overlay" style={{
          position: 'fixed',
          top: 0,
          left: 0,
          width: '100vw',
          height: '100vh',
          backgroundColor: 'rgba(10, 10, 15, 0.96)',
          zIndex: 9999,
          display: 'flex',
          flexDirection: 'column',
          padding: '24px',
          boxSizing: 'border-box',
          overflow: 'hidden',
          fontFamily: 'sans-serif'
        }}>
          {/* Header */}
          <div className="modal-header" style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            borderBottom: '1px solid rgba(255,255,255,0.1)',
            paddingBottom: '16px',
            marginBottom: '24px'
          }}>
            <div>
              <h2 style={{ margin: 0, color: '#f3f4f6', fontSize: '1.5rem' }}>Token Dependency & Usage Tree</h2>
              <p style={{ margin: '4px 0 0 0', color: 'rgba(255,255,255,0.5)', fontSize: '0.9rem' }}>
                Visualizing token inheritance hierarchy and active component implementations in horizontal space
              </p>
            </div>
            <button 
              onClick={() => setShowVisualTree(false)}
              style={{
                backgroundColor: 'rgba(255,255,255,0.08)',
                border: '1px solid rgba(255,255,255,0.15)',
                color: '#f3f4f6',
                padding: '8px 16px',
                borderRadius: '6px',
                cursor: 'pointer',
                fontWeight: 'bold',
                transition: 'all 0.2s'
              }}
            >
              Close Fullscreen
            </button>
          </div>

          {/* Tree Layout */}
          <div className="tree-scroll-container" style={{
            flex: 1,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            overflow: 'auto',
            padding: '40px'
          }}>
            <div className="horizontal-tree" style={{
              display: 'flex',
              alignItems: 'stretch',
              gap: '48px',
              minWidth: 'max-content'
            }}>
              {/* Column 1: Root Value */}
              <div className="tree-column" style={{
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'center',
                alignItems: 'center'
              }}>
                <div style={{
                  textTransform: 'uppercase',
                  fontSize: '0.7rem',
                  color: 'rgba(255,255,255,0.4)',
                  fontWeight: 'bold',
                  letterSpacing: '1px',
                  marginBottom: '8px'
                }}>
                  Base Root Value
                </div>
                <div className="tree-node root-node" style={{
                  backgroundColor: 'rgba(255,255,255,0.03)',
                  border: '1px solid rgba(255,255,255,0.1)',
                  borderRadius: '8px',
                  padding: '16px 24px',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '12px',
                  boxShadow: '0 4px 12px rgba(0,0,0,0.3)'
                }}>
                  {selectedToken.category === 'color' && (
                    <div style={{
                      width: '24px',
                      height: '24px',
                      borderRadius: '50%',
                      backgroundColor: tokens.find(t => t.name === selectedTokenChain[selectedTokenChain.length - 1])?.value || selectedToken.value,
                      border: '1px solid rgba(255,255,255,0.2)'
                    }} />
                  )}
                  <code style={{ fontSize: '1rem', color: '#34d399', fontWeight: 'bold' }}>
                    {tokens.find(t => t.name === selectedTokenChain[selectedTokenChain.length - 1])?.value || selectedToken.value}
                  </code>
                </div>
              </div>

              {/* Arrow Connector */}
              <div style={{ display: 'flex', alignItems: 'center', color: 'rgba(255,255,255,0.3)', fontSize: '1.5rem' }}>➔</div>

              {/* Column 2: Token Inheritance Chain (Upstream & Downstream) */}
              <div className="tree-column" style={{
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'center',
                gap: '24px',
                width: '400px'
              }}>
                {/* Section A: Upstream Parent Chain */}
                <div style={{
                  backgroundColor: 'rgba(255,255,255,0.02)',
                  border: '1px solid rgba(255,255,255,0.08)',
                  borderRadius: '8px',
                  padding: '16px'
                }}>
                  <div style={{
                    textTransform: 'uppercase',
                    fontSize: '0.7rem',
                    color: 'rgba(255,255,255,0.4)',
                    fontWeight: 'bold',
                    letterSpacing: '1px',
                    marginBottom: '12px'
                  }}>
                    Inheritance Chain (Resolves To)
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                    {selectedTokenChain.slice().reverse().map((name, idx) => {
                      const tok = tokens.find(t => t.name === name);
                      const isActive = name === selectedToken.name;
                      return (
                        <div 
                          key={name}
                          onClick={() => tok && setSelectedToken(tok)}
                          style={{
                            backgroundColor: isActive ? 'rgba(99,102,241,0.15)' : 'rgba(255,255,255,0.03)',
                            border: isActive ? '2px solid #818cf8' : '1px solid rgba(255,255,255,0.1)',
                            borderRadius: '6px',
                            padding: '8px 12px',
                            cursor: tok ? 'pointer' : 'default',
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            transition: 'all 0.2s'
                          }}
                        >
                          <code style={{ fontSize: '0.8rem', color: isActive ? '#a5b4fc' : '#cbd5e1', fontWeight: isActive ? 'bold' : 'normal' }}>
                            --{name}
                          </code>
                          {idx < selectedTokenChain.length - 1 && (
                            <span style={{ fontSize: '0.7rem', color: 'rgba(255,255,255,0.3)' }}>➔ Parent</span>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Section B: Downstream Children List */}
                <div style={{
                  backgroundColor: 'rgba(255,255,255,0.02)',
                  border: '1px solid rgba(255,255,255,0.08)',
                  borderRadius: '8px',
                  padding: '16px'
                }}>
                  <div style={{
                    textTransform: 'uppercase',
                    fontSize: '0.7rem',
                    color: 'rgba(255,255,255,0.4)',
                    fontWeight: 'bold',
                    letterSpacing: '1px',
                    marginBottom: '12px'
                  }}>
                    Child Aliases Inheriting This ({selectedTokenChildren.length})
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', maxHeight: '180px', overflowY: 'auto' }}>
                    {selectedTokenChildren.length === 0 ? (
                      <span style={{ fontSize: '0.75rem', color: 'rgba(255,255,255,0.3)', fontStyle: 'italic' }}>
                        No other tokens inherit from this token
                      </span>
                    ) : (
                      selectedTokenChildren.map((name) => {
                        const tok = tokens.find(t => t.name === name);
                        return (
                          <div 
                            key={name}
                            onClick={() => tok && setSelectedToken(tok)}
                            style={{
                              backgroundColor: 'rgba(255,255,255,0.03)',
                              border: '1px solid rgba(255,255,255,0.1)',
                              borderRadius: '6px',
                              padding: '8px 12px',
                              cursor: 'pointer',
                              display: 'flex',
                              justifyContent: 'space-between',
                              alignItems: 'center',
                              transition: 'all 0.2s'
                            }}
                          >
                            <code style={{ fontSize: '0.8rem', color: '#cbd5e1' }}>
                              --{name}
                            </code>
                            <span style={{ fontSize: '0.7rem', color: '#34d399' }}>➔ Child</span>
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>
              </div>

              {/* Arrow Connector */}
              <div style={{ display: 'flex', alignItems: 'center', color: 'rgba(255,255,255,0.3)', fontSize: '1.5rem' }}>➔</div>

              {/* Column 3: Usages Flow Tree */}
              <div className="tree-column" style={{
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'center',
                alignItems: 'stretch',
                width: '420px'
              }}>
                <div style={{
                  textTransform: 'uppercase',
                  fontSize: '0.7rem',
                  color: 'rgba(255,255,255,0.4)',
                  fontWeight: 'bold',
                  letterSpacing: '1px',
                  marginBottom: '16px',
                  textAlign: 'center'
                }}>
                  Usages File Flow Tree (Active Children Impact)
                </div>
                <div style={{
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '16px',
                  maxHeight: '440px',
                  overflowY: 'auto',
                  paddingRight: '8px'
                }}>
                  {[selectedToken.name, ...selectedTokenChildren].map((tokenName) => {
                    const tokenUsages = usages.filter((u) => u.tokenName === tokenName);
                    const isTokenActive = tokenName === selectedToken.name;
                    const isTokenExpanded = !!expandedChildTokens[tokenName];

                    // Group this specific token's usages by file
                    const fileGroupsMap = new Map<string, { filePath: string; occurrences: number; list: typeof tokenUsages }>();
                    tokenUsages.forEach((u) => {
                      const entry = fileGroupsMap.get(u.filePath) || { filePath: u.filePath, occurrences: 0, list: [] };
                      entry.occurrences += 1;
                      entry.list.push(u);
                      fileGroupsMap.set(u.filePath, entry);
                    });
                    const tokenFileGroups = Array.from(fileGroupsMap.values());

                    return (
                      <div key={tokenName} style={{
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '8px',
                        backgroundColor: 'rgba(255,255,255,0.01)',
                        border: '1px solid rgba(255,255,255,0.05)',
                        borderRadius: '8px',
                        padding: '12px'
                      }}>
                        {/* Token Node */}
                        <div 
                          onClick={() => setExpandedChildTokens(prev => ({ ...prev, [tokenName]: !prev[tokenName] }))}
                          style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            cursor: 'pointer',
                            padding: '4px 0'
                          }}
                        >
                          <code style={{ 
                            fontSize: '0.8rem', 
                            color: isTokenActive ? '#818cf8' : '#34d399', 
                            fontWeight: 'bold' 
                          }}>
                            --{tokenName} {isTokenActive && '(Selected)'}
                          </code>
                          <span style={{ 
                            fontSize: '0.7rem', 
                            backgroundColor: 'rgba(255,255,255,0.05)', 
                            color: 'rgba(255,255,255,0.6)', 
                            padding: '2px 6px', 
                            borderRadius: '4px' 
                          }}>
                            {tokenUsages.length} usages {isTokenExpanded ? '▼' : '►'}
                          </span>
                        </div>

                        {/* Files Branch */}
                        {isTokenExpanded && (
                          <div style={{
                            marginLeft: '12px',
                            paddingLeft: '12px',
                            borderLeft: '1px dashed rgba(255,255,255,0.15)',
                            display: 'flex',
                            flexDirection: 'column',
                            gap: '8px',
                            marginTop: '4px'
                          }}>
                            {tokenFileGroups.length === 0 ? (
                              <div style={{ fontSize: '0.75rem', color: 'rgba(255,255,255,0.3)', padding: '4px 0' }}>
                                Not used directly in files
                              </div>
                            ) : (
                              tokenFileGroups.map((group, gIdx) => {
                                const isLastFile = gIdx === tokenFileGroups.length - 1;
                                const fileKey = `${tokenName}-${group.filePath}`;
                                const isFileExpanded = !!expandedTreeFiles[fileKey];
                                return (
                                  <div key={group.filePath} style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                                    {/* File Node with connecting branch prefix */}
                                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                      <span style={{ color: 'rgba(255,255,255,0.25)', fontFamily: 'monospace', fontSize: '0.80rem', userSelect: 'none' }}>
                                        {isLastFile ? '└─' : '├─'}
                                      </span>
                                      <div 
                                        onClick={() => setExpandedTreeFiles(prev => ({ ...prev, [fileKey]: !prev[fileKey] }))}
                                        style={{
                                          flex: 1,
                                          backgroundColor: 'rgba(255,255,255,0.03)',
                                          border: isFileExpanded ? '1px solid rgba(129, 140, 248, 0.4)' : '1px solid rgba(255,255,255,0.06)',
                                          borderRadius: '6px',
                                          padding: '8px 12px',
                                          cursor: 'pointer',
                                          display: 'flex',
                                          justifyContent: 'space-between',
                                          alignItems: 'center'
                                        }}
                                      >
                                        <span style={{ color: '#cbd5e1', fontSize: '0.75rem', fontWeight: 'semibold', wordBreak: 'break-all' }}>
                                          📁 {group.filePath.split(/[\\/]/).pop()}
                                        </span>
                                        <span style={{ fontSize: '0.65rem', color: 'rgba(255,255,255,0.4)' }}>
                                          {group.occurrences} {isFileExpanded ? '▼' : '►'}
                                        </span>
                                      </div>
                                    </div>

                                    {/* Lines Branch */}
                                    {isFileExpanded && (
                                      <div style={{
                                        marginLeft: '24px',
                                        paddingLeft: '12px',
                                        borderLeft: '1px solid rgba(255,255,255,0.1)',
                                        display: 'flex',
                                        flexDirection: 'column',
                                        gap: '6px',
                                        marginTop: '2px'
                                      }}>
                                        {group.list.map((usage, uIdx) => {
                                          const isLastUsage = uIdx === group.list.length - 1;
                                          return (
                                            <div key={uIdx} style={{
                                              display: 'flex',
                                              alignItems: 'center',
                                              gap: '8px'
                                            }}>
                                              <span style={{ color: 'rgba(255,255,255,0.25)', fontFamily: 'monospace', fontSize: '0.80rem', userSelect: 'none' }}>
                                                {isLastUsage ? '└─' : '├─'}
                                              </span>
                                              <div style={{
                                                flex: 1,
                                                backgroundColor: 'rgba(0,0,0,0.2)',
                                                border: '1px solid rgba(255,255,255,0.04)',
                                                borderRadius: '4px',
                                                padding: '6px 8px',
                                                fontSize: '0.7rem'
                                              }}>
                                                <div style={{ display: 'flex', justifyContent: 'space-between', color: '#9ca3af', fontWeight: '500' }}>
                                                  <span>Line <strong style={{ color: '#34d399' }}>{usage.line}</strong> | &lt;{usage.component} /&gt;</span>
                                                </div>
                                                <div style={{ marginTop: '2px', color: '#4b5563', fontFamily: 'monospace', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                                                  {usage.source}
                                                </div>
                                              </div>
                                            </div>
                                          );
                                        })}
                                      </div>
                                    )}
                                  </div>
                                );
                              })
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
