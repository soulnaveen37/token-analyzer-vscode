import React, { useState, useEffect } from 'react';
import { ReportProvider } from './components/ReportProvider.js';
import { Overview } from './pages/Overview.js';
import { Tokens } from './pages/Tokens.js';
import { Components } from './pages/Components.js';
import { Files } from './pages/Files.js';
import { Validation } from './pages/Validation.js';
import { Settings } from './pages/Settings.js';
import { Layout, CheckSquare, Layers, FileCode, ShieldCheck, Sun, Moon, Settings as SettingsIcon } from 'lucide-react';

type TabType = 'overview' | 'tokens' | 'components' | 'files' | 'validation' | 'settings';

export const App: React.FC = () => {
  const [activeTab, setActiveTab] = useState<TabType>('overview');
  const [isDark, setIsDark] = useState(() => {
    // Check local storage or system preference
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem('theme');
      if (saved) return saved === 'dark';
      return window.matchMedia('(prefers-color-scheme: dark)').matches;
    }
    return false;
  });

  useEffect(() => {
    const root = window.document.documentElement;
    if (isDark) {
      root.classList.add('dark-theme');
      localStorage.setItem('theme', 'dark');
    } else {
      root.classList.remove('dark-theme');
      localStorage.setItem('theme', 'light');
    }
  }, [isDark]);

  const renderContent = () => {
    switch (activeTab) {
      case 'overview':
        return <Overview />;
      case 'tokens':
        return <Tokens />;
      case 'components':
        return <Components />;
      case 'files':
        return <Files />;
      case 'validation':
        return <Validation />;
      case 'settings':
        return <Settings />;
      default:
        return <Overview />;
    }
  };

  return (
    <ReportProvider>
      <div className="app-container">
        {/* Left Sidebar Nav */}
        <aside className="sidebar">
          <div className="sidebar-top">
            <div className="brand-section">
              <div className="brand-logo">Δ</div>
              <div className="brand-name">Token Analyzer</div>
            </div>

            <nav className="nav-links">
              <a
                onClick={() => setActiveTab('overview')}
                className={`nav-item ${activeTab === 'overview' ? 'active' : ''}`}
              >
                <Layout size={18} />
                <span>Overview</span>
              </a>
              <a
                onClick={() => setActiveTab('tokens')}
                className={`nav-item ${activeTab === 'tokens' ? 'active' : ''}`}
              >
                <Layers size={18} />
                <span>Token Explorer</span>
              </a>
              <a
                onClick={() => setActiveTab('components')}
                className={`nav-item ${activeTab === 'components' ? 'active' : ''}`}
              >
                <CheckSquare size={18} />
                <span>Components</span>
              </a>
              <a
                onClick={() => setActiveTab('files')}
                className={`nav-item ${activeTab === 'files' ? 'active' : ''}`}
              >
                <FileCode size={18} />
                <span>Files</span>
              </a>
              <a
                onClick={() => setActiveTab('validation')}
                className={`nav-item ${activeTab === 'validation' ? 'active' : ''}`}
              >
                <ShieldCheck size={18} />
                <span>Diagnostics</span>
              </a>
              <a
                onClick={() => setActiveTab('settings')}
                className={`nav-item ${activeTab === 'settings' ? 'active' : ''}`}
              >
                <SettingsIcon size={18} />
                <span>Settings</span>
              </a>
            </nav>
          </div>

          {/* Theme Toggle Button */}
          <div className="sidebar-footer">
            <button
              onClick={() => setIsDark(!isDark)}
              className="theme-toggle-btn"
            >
              {isDark ? (
                <>
                  <Sun size={18} />
                  <span>Light Mode</span>
                </>
              ) : (
                <>
                  <Moon size={18} />
                  <span>Dark Mode</span>
                </>
              )}
            </button>
          </div>
        </aside>

        {/* Right main workspace content */}
        <main className="main-content">
          {renderContent()}
        </main>
      </div>
    </ReportProvider>
  );
};
