/* eslint-disable @typescript-eslint/no-explicit-any */
export function formatCsv(data: any): string {
  const headers = [
    'Type',
    'Rule Name',
    'Severity',
    'Component',
    'File Path',
    'Line',
    'Column',
    'Message',
    'Current Value',
    'Suggestion'
  ];

  const rows: string[][] = [headers];

  // Helper to escape values for CSV compatibility
  const escape = (val: any) => {
    if (val === null || val === undefined) return '""';
    const str = String(val).replace(/"/g, '""');
    return `"${str}"`;
  };

  // Add Violations
  if (Array.isArray(data.violations)) {
    data.violations.forEach((v: any) => {
      rows.push([
        'Hardcoded Violation',
        v.ruleName || 'Hardcoded Value',
        v.severity || 'error',
        v.component || 'Global',
        v.filePath || '',
        v.line ? String(v.line) : '',
        v.column ? String(v.column) : '',
        v.message || '',
        v.currentValue || '',
        v.suggestion || ''
      ]);
    });
  }

  // Add Unused Tokens
  if (Array.isArray(data.unusedTokens)) {
    data.unusedTokens.forEach((ut: any) => {
      rows.push([
        'Unused Token',
        'Unused Token',
        'warning',
        'Global',
        ut.filePath || '',
        ut.line ? String(ut.line) : '',
        '',
        ut.message || '',
        ut.currentValue || '',
        ut.suggestion || ''
      ]);
    });
  }

  return rows.map(r => r.map(escape).join(',')).join('\n');
}
