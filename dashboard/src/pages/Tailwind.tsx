import React, { useState, useMemo } from 'react';
import { useReport } from '../components/ReportProvider.js';
import { Search, Eye, Sparkles } from 'lucide-react';

interface TailwindClassUsage {
  className: string;
  filePath: string;
  line: number;
  component: string;
}

export const Tailwind: React.FC = () => {
  const { report } = useReport();
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedClass, setSelectedClass] = useState<string | null>(null);

  // Safely extract tailwind classes from the report payload
  const rawTailwindClasses: TailwindClassUsage[] = (report as any)?.tailwindClasses || [];
  const violations = report?.violations || [];

  // Filter out standard utility classes, showing only custom, arbitrary, or violating classes
  const nonStandardTailwindClasses = useMemo(() => {
    return rawTailwindClasses.filter((item) => {
      const cls = item.className;
      
      // Keep arbitrary values like p-[8px], bg-[#0066ff], etc.
      if (cls.includes('[')) return true;

      // Keep if it has non-standard spacing steps
      const spacingMatch = cls.match(/^(p|px|py|pt|pb|pl|pr|m|mx|my|mt|mb|ml|mr|gap)-([a-zA-Z0-9.]+)/);
      if (spacingMatch) {
        const val = spacingMatch[2];
        const standardSpacing = ['0', '0.5', '1', '2', '3', '4', '5', '6', '10', '12', '16', '20', '24', '32', '40'];
        if (!standardSpacing.includes(val) || val === '8' || val === '48') return true;
      }

      // Keep if it has non-standard radius corner values (e.g. rounded-4)
      const radiusMatch = cls.match(/^(rounded)-([a-zA-Z0-9.]+)/);
      if (radiusMatch) {
        const val = radiusMatch[2];
        const standardRadius = ['none', 'sm', 'md', 'lg', 'xl', '2xl', '3xl', 'full'];
        if (!standardRadius.includes(val)) return true;
      }

      // Keep if it corresponds to an actual hardcoded violation in the codebase
      const isViolation = violations.some(v => v.currentValue === cls);
      if (isViolation) return true;

      return false;
    });
  }, [rawTailwindClasses, violations]);

  // Group classes to count total usages
  const classGroups = useMemo(() => {
    const map = new Map<string, { className: string; category: string; count: number; list: TailwindClassUsage[] }>();

    nonStandardTailwindClasses.forEach((item) => {
      const cls = item.className;
      let category = 'dimensions';
      if (/^(p|px|py|pt|pb|pl|pr|m|mx|my|mt|mb|ml|mr|gap)-/.test(cls)) {
        category = 'spacing';
      } else if (/^(bg|text|border|ring|stroke|fill)-/.test(cls)) {
        category = 'color';
      } else if (/^(font|leading|tracking)-/.test(cls)) {
        category = 'typography';
      } else if (/^(rounded)-/.test(cls)) {
        category = 'radius';
      }

      const entry = map.get(cls) || { className: cls, category, count: 0, list: [] };
      entry.count += 1;
      entry.list.push(item);
      map.set(cls, entry);
    });

    return Array.from(map.values())
      .filter((item) => item.className.toLowerCase().includes(searchTerm.toLowerCase()))
      .sort((a, b) => b.count - a.count);
  }, [nonStandardTailwindClasses, searchTerm]);

  // Selected Class details
  const selectedDetails = useMemo(() => {
    if (!selectedClass) return null;
    return classGroups.find((g) => g.className === selectedClass);
  }, [selectedClass, classGroups]);

  // Selected Class grouped by files
  const groupedFileUsages = useMemo(() => {
    if (!selectedDetails) return [];
    const fileMap = new Map<string, { filePath: string; count: number; occurrences: TailwindClassUsage[] }>();
    selectedDetails.list.forEach((usage) => {
      const entry = fileMap.get(usage.filePath) || { filePath: usage.filePath, count: 0, occurrences: [] };
      entry.count += 1;
      entry.occurrences.push(usage);
      fileMap.set(usage.filePath, entry);
    });
    return Array.from(fileMap.values()).sort((a, b) => b.count - a.count);
  }, [selectedDetails]);

  // Calculate mini statistics
  const stats = useMemo(() => {
    const totalUnique = classGroups.length;
    const totalOccurrences = nonStandardTailwindClasses.length;
    const spacingCount = classGroups.filter((g) => g.category === 'spacing').length;
    const colorCount = classGroups.filter((g) => g.category === 'color').length;
    const dimensionsCount = classGroups.filter((g) => g.category === 'dimensions').length;
    return { totalUnique, totalOccurrences, spacingCount, colorCount, dimensionsCount };
  }, [classGroups, nonStandardTailwindClasses]);

  return (
    <div className="tailwind-page">
      <div className="page-header">
        <h1>Tailwind Utility Classes</h1>
        <p className="subtitle">Audit standard utility classes, spacing scale configurations, and occurrences</p>
      </div>

      {/* Stats row */}
      <div className="tokens-stats-container">
        <div className="mini-stat-card glass">
          <span className="stat-label">Unique Classes Used</span>
          <span className="stat-value">{stats.totalUnique}</span>
        </div>
        <div className="mini-stat-card glass">
          <span className="stat-label">Total Occurrences</span>
          <span className="stat-value text-indigo">{stats.totalOccurrences}</span>
        </div>
        <div className="mini-stat-card glass">
          <span className="stat-label">Spacing Utilities</span>
          <span className="stat-value text-success">{stats.spacingCount}</span>
        </div>
        <div className="mini-stat-card glass">
          <span className="stat-label">Color/Dimension Utilities</span>
          <span className="stat-value text-info">{stats.colorCount + stats.dimensionsCount}</span>
        </div>
      </div>

      <div className="explorer-layout">
        {/* Main List */}
        <div className="list-panel glass">
          <div className="filter-bar">
            <div className="search-box">
              <Search size={18} />
              <input
                type="text"
                placeholder="Search utility class (e.g. p-4, text-sm)..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
              />
            </div>
          </div>

          <div className="table-wrapper">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Utility Class</th>
                  <th>Category</th>
                  <th>Occurrences</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {classGroups.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="empty-cell">No Tailwind utility classes found</td>
                  </tr>
                ) : (
                  classGroups.map((group) => (
                    <tr
                      key={group.className}
                      onClick={() => setSelectedClass(group.className)}
                      className={selectedClass === group.className ? 'selected-row' : ''}
                    >
                      <td className="bold-cell font-mono" style={{ color: '#818cf8' }}>
                        {group.className}
                      </td>
                      <td>
                        <span className={`badge badge-${group.category}`}>
                          {group.category}
                        </span>
                      </td>
                      <td>
                        <span className="font-semibold text-gray-300">
                          {group.count}
                        </span>
                      </td>
                      <td>
                        <button className="btn-icon">
                          <Eye size={16} />
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Selected Details Side Panel */}
        <div className="details-panel glass">
          {selectedDetails ? (
            <div className="details-content">
              <h3>Class Details</h3>
              <div className="details-card">
                <div className="details-row">
                  <span className="lbl">Utility Name:</span>
                  <span className="val bold font-mono text-indigo-400">{selectedDetails.className}</span>
                </div>
                <div className="details-row">
                  <span className="lbl">Category:</span>
                  <span className={`badge badge-${selectedDetails.category}`}>{selectedDetails.category}</span>
                </div>
                <div className="details-row">
                  <span className="lbl">Total Usages:</span>
                  <span className="val bold text-success">{selectedDetails.count} times</span>
                </div>
                <div className="details-row">
                  <span className="lbl">Unique Files:</span>
                  <span className="val bold text-indigo">{groupedFileUsages.length} files</span>
                </div>
              </div>

              <h3>Component File Usages ({selectedDetails.count})</h3>
              <div className="usages-stack">
                {groupedFileUsages.map((group, groupIdx) => (
                  <div key={groupIdx} className="usage-item glass-nested mb-3" style={{ padding: '12px' }}>
                    <div className="usage-header" style={{ borderBottom: '1px solid rgba(255,255,255,0.08)', paddingBottom: '6px', marginBottom: '8px' }}>
                      <span className="comp-name" style={{ fontSize: '0.8rem', color: '#818cf8', wordBreak: 'break-all' }} title={group.filePath}>
                        {group.filePath}
                      </span>
                      <span className="usage-badge" style={{ backgroundColor: 'rgba(99,102,241,0.15)', color: '#a5b4fc' }}>
                        {group.count} {group.count === 1 ? 'usage' : 'usages'}
                      </span>
                    </div>
                    <div className="grouped-usages-list" style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                      {group.occurrences.map((usage, idx) => (
                        <div key={idx} className="nested-usage-item" style={{ borderLeft: '2px solid rgba(99,102,241,0.4)', paddingLeft: '8px' }}>
                          <div className="usage-header" style={{ fontSize: '0.75rem', color: '#d1d5db', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                            <span>Line {usage.line} ({usage.component})</span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <div className="empty-details">
              <Sparkles size={36} className="text-muted" />
              <p>Select a Tailwind utility class from the table to view the file and line occurrences.</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
