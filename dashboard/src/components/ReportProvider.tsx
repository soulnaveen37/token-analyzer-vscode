import React, { createContext, useContext, useState, useEffect } from 'react';
import type { ReportData } from '../types/report.js';

// Static import fallback
import rawReport from '../report.json';

interface ReportContextType {
  report: ReportData | null;
  error: string | null;
  loading: boolean;
}

const ReportContext = createContext<ReportContextType | undefined>(undefined);

export const ReportProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [report, setReport] = useState<ReportData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchReport = async () => {
      try {
        setLoading(true);
        const res = await fetch('/api/report');
        if (!res.ok) {
          throw new Error(`Server returned status ${res.status}`);
        }
        const data = await res.json();
        if (!data.summary || !data.tokens || !data.usages) {
          throw new Error('Invalid report structure from backend.');
        }
        setReport(data as ReportData);
        setError(null);
      } catch (err: any) {
        console.warn('Failed to fetch dynamic report from API, falling back to static report.json:', err);
        // Fallback
        try {
          if (rawReport && rawReport.summary && rawReport.tokens) {
            setReport((rawReport as unknown) as ReportData);
            setError(null);
          } else {
            setError(err.message || 'Failed to load static analyzer database report.');
          }
        } catch {
          setError(err.message || 'Failed to load static analyzer database report.');
        }
      } finally {
        setLoading(false);
      }
    };

    fetchReport();

    // Connect to WebSocket Server for Live updates
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${protocol}//${window.location.host}`;
    const ws = new WebSocket(wsUrl);

    ws.onmessage = (event) => {
      try {
        const message = JSON.parse(event.data);
        if (message.type === 'report-update' && message.data) {
          setReport(message.data);
        }
      } catch (err) {
        console.error('Error parsing live reload message:', err);
      }
    };

    return () => {
      ws.close();
    };
  }, []);

  return (
    <ReportContext.Provider value={{ report, error, loading }}>
      {children}
    </ReportContext.Provider>
  );
};

export const useReport = (): ReportContextType => {
  const context = useContext(ReportContext);
  if (!context) {
    throw new Error('useReport must be used within a ReportProvider');
  }
  return context;
};
