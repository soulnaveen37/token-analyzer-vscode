import React, { useState } from 'react';
import { useReport } from '../components/ReportProvider.js';
import { Upload, Download, CheckCircle, AlertTriangle, HelpCircle } from 'lucide-react';

export const Figma: React.FC = () => {
  const { report } = useReport();
  const tokens = report?.tokens || [];

  const [compareData, setCompareData] = useState<Array<{
    name: string;
    codeValue: string;
    figmaValue: string;
    status: 'match' | 'mismatch' | 'missing-in-code' | 'missing-in-figma';
  }> | null>(null);

  const [figmaFileName, setFigmaFileName] = useState<string>('');

  // 1. Export current design system tokens as Figma-compatible JSON
  const handleExport = () => {
    const figmaVariablesObj: Record<string, any> = {};
    tokens.forEach((t) => {
      figmaVariablesObj[t.name] = t.value;
    });

    const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(figmaVariablesObj, null, 2));
    const downloadAnchor = document.createElement('a');
    downloadAnchor.setAttribute("href", dataStr);
    downloadAnchor.setAttribute("download", "design-tokens-figma.json");
    document.body.appendChild(downloadAnchor);
    downloadAnchor.click();
    downloadAnchor.remove();
  };

  // 2. Import Figma Variables JSON file and compare
  const handleImport = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setFigmaFileName(file.name);
    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const rawJson = JSON.parse(event.target?.result as string);
        
        // Normalize keys and check against active tokens
        const figmaVars: Record<string, string> = {};
        
        // Handle nested schemas or simple key-value maps
        const extractVariables = (obj: any, prefix = '') => {
          Object.keys(obj).forEach((key) => {
            const val = obj[key];
            const cleanKey = prefix ? `${prefix}-${key}` : key;
            if (typeof val === 'object' && val !== null) {
              extractVariables(val, cleanKey);
            } else if (typeof val === 'string' || typeof val === 'number') {
              figmaVars[cleanKey.replace(/^--/, '')] = String(val);
            }
          });
        };

        extractVariables(rawJson);

        const comparisonList: typeof compareData = [];

        // Check codebase tokens
        tokens.forEach((tok) => {
          const figmaVal = figmaVars[tok.name];
          if (figmaVal === undefined) {
            comparisonList.push({
              name: tok.name,
              codeValue: tok.value,
              figmaValue: 'Not defined',
              status: 'missing-in-figma'
            });
          } else if (tok.value.trim().toLowerCase() === figmaVal.trim().toLowerCase()) {
            comparisonList.push({
              name: tok.name,
              codeValue: tok.value,
              figmaValue: figmaVal,
              status: 'match'
            });
          } else {
            comparisonList.push({
              name: tok.name,
              codeValue: tok.value,
              figmaValue: figmaVal,
              status: 'mismatch'
            });
          }
        });

        // Check for tokens only inside Figma
        Object.keys(figmaVars).forEach((figmaName) => {
          const codeTok = tokens.find(t => t.name === figmaName);
          if (!codeTok) {
            comparisonList.push({
              name: figmaName,
              codeValue: 'Missing in Codebase',
              figmaValue: figmaVars[figmaName],
              status: 'missing-in-code'
            });
          }
        });

        setCompareData(comparisonList);
      } catch (err) {
        alert('Invalid JSON structure. Please load a valid Figma variables export file.');
      }
    };
    reader.readAsText(file);
  };

  return (
    <div className="figma-sync-page" style={{ padding: '24px', boxSizing: 'border-box' }}>
      <div className="page-header" style={{ marginBottom: '24px' }}>
        <h1 style={{ display: 'flex', alignItems: 'center', gap: '8px', margin: 0, color: '#f3f4f6' }}>
          <Upload className="text-primary" /> Figma Variables Synchronization
        </h1>
        <p className="subtitle" style={{ color: 'rgba(255,255,255,0.5)', marginTop: '4px' }}>
          Bridge design files and codebases by exporting design tokens or comparing imported Figma variables schema
        </p>
      </div>

      <div style={{ display: 'flex', gap: '24px', alignItems: 'stretch' }}>
        {/* Actions panel */}
        <div className="glass" style={{
          flex: '0 0 320px',
          backgroundColor: 'rgba(255,255,255,0.02)',
          border: '1px solid rgba(255,255,255,0.06)',
          borderRadius: '8px',
          padding: '20px',
          display: 'flex',
          flexDirection: 'column',
          gap: '24px'
        }}>
          {/* Export Action */}
          <div>
            <h3 style={{ margin: '0 0 8px 0', fontSize: '1rem', color: '#cbd5e1' }}>Export Tokens</h3>
            <p style={{ margin: '0 0 12px 0', fontSize: '0.8rem', color: 'rgba(255,255,255,0.5)', lineHeight: '1.4' }}>
              Download your current active codebase design variables to import into Figma Tokens Studio or Variables.
            </p>
            <button
              onClick={handleExport}
              style={{
                width: '100%',
                backgroundColor: '#6366f1',
                color: '#ffffff',
                border: 'none',
                borderRadius: '6px',
                padding: '10px 16px',
                cursor: 'pointer',
                fontWeight: 'bold',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '8px'
              }}
            >
              <Download size={16} /> Download Figma JSON
            </button>
          </div>

          {/* Import Action */}
          <div style={{ borderTop: '1px solid rgba(255,255,255,0.06)', paddingTop: '20px' }}>
            <h3 style={{ margin: '0 0 8px 0', fontSize: '1rem', color: '#cbd5e1' }}>Compare Figma Variables</h3>
            <p style={{ margin: '0 0 16px 0', fontSize: '0.8rem', color: 'rgba(255,255,255,0.5)', lineHeight: '1.4' }}>
              Upload your Figma variables JSON export. The tool will parse it and check for values discrepancy.
            </p>
            <label style={{
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              border: '2px dashed rgba(255,255,255,0.1)',
              borderRadius: '8px',
              padding: '24px 16px',
              cursor: 'pointer',
              backgroundColor: 'rgba(0,0,0,0.15)',
              transition: 'border 0.2s'
            }}>
              <Upload size={24} className="text-indigo" style={{ marginBottom: '8px' }} />
              <span style={{ fontSize: '0.8rem', color: '#cbd5e1', fontWeight: '500' }}>
                {figmaFileName || 'Select JSON File'}
              </span>
              <span style={{ fontSize: '0.65rem', color: 'rgba(255,255,255,0.4)', marginTop: '4px' }}>
                Drag & drop variables export
              </span>
              <input 
                type="file" 
                accept=".json" 
                onChange={handleImport} 
                style={{ display: 'none' }}
              />
            </label>
          </div>
        </div>

        {/* Audit Report Canvas */}
        <div className="glass" style={{
          flex: 1,
          backgroundColor: 'rgba(255,255,255,0.01)',
          border: '1px solid rgba(255,255,255,0.06)',
          borderRadius: '8px',
          padding: '24px',
          display: 'flex',
          flexDirection: 'column'
        }}>
          <h3 style={{ margin: '0 0 16px 0', color: '#f3f4f6', fontSize: '1.1rem' }}>Figma vs Codebase Discrepancy Matrix</h3>
          
          {!compareData ? (
            <div style={{
              flex: 1,
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              color: 'rgba(255,255,255,0.3)',
              border: '1px dashed rgba(255,255,255,0.08)',
              borderRadius: '6px',
              padding: '40px'
            }}>
              <HelpCircle size={40} style={{ marginBottom: '12px' }} />
              <p style={{ margin: 0, fontSize: '0.9rem' }}>Upload a Figma variables JSON file to run the difference auditor.</p>
            </div>
          ) : (
            <div className="table-wrapper" style={{ maxHeight: '420px', overflowY: 'auto' }}>
              <table className="data-table" style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.8rem' }}>
                <thead>
                  <tr style={{ textAlign: 'left', borderBottom: '1px solid rgba(255,255,255,0.08)', color: 'rgba(255,255,255,0.4)' }}>
                    <th style={{ padding: '10px' }}>Variable Key</th>
                    <th style={{ padding: '10px' }}>Code Value</th>
                    <th style={{ padding: '10px' }}>Figma Value</th>
                    <th style={{ padding: '10px' }}>Audit Status</th>
                  </tr>
                </thead>
                <tbody>
                  {compareData.map((item, idx) => (
                    <tr key={idx} style={{ borderBottom: '1px solid rgba(255,255,255,0.04)' }}>
                      <td style={{ padding: '10px', fontFamily: 'monospace', color: '#cbd5e1' }}>
                        --{item.name}
                      </td>
                      <td style={{ padding: '10px', color: '#cbd5e1' }}>{item.codeValue}</td>
                      <td style={{ padding: '10px', color: '#cbd5e1' }}>{item.figmaValue}</td>
                      <td style={{ padding: '10px' }}>
                        {item.status === 'match' && (
                          <span style={{ color: '#34d399', display: 'flex', alignItems: 'center', gap: '4px', fontWeight: '500' }}>
                            <CheckCircle size={14} /> Match
                          </span>
                        )}
                        {item.status === 'mismatch' && (
                          <span style={{ color: '#ef4444', display: 'flex', alignItems: 'center', gap: '4px', fontWeight: '500' }}>
                            <AlertTriangle size={14} /> Mismatch
                          </span>
                        )}
                        {item.status === 'missing-in-code' && (
                          <span style={{ color: '#fbbf24', display: 'flex', alignItems: 'center', gap: '4px', fontWeight: '500' }}>
                            <AlertTriangle size={14} /> Missing in Code
                          </span>
                        )}
                        {item.status === 'missing-in-figma' && (
                          <span style={{ color: '#6b7280', display: 'flex', alignItems: 'center', gap: '4px' }}>
                            <HelpCircle size={14} /> Missing in Figma
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
