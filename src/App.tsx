/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import { Sidebar } from './components/Sidebar';
import { Header } from './components/Header';
import { OverviewView } from './components/OverviewView';
import { ChatView } from './components/ChatView';
import { VisionView } from './components/VisionView';
import { ToolsView } from './components/ToolsView';
import { SpeechGenView } from './components/SpeechGenView';
import { FeaturesView } from './components/FeaturesView';
import { AuthProvider, useAuth, LoginScreen, RegisterScreen } from './components/AuthProvider';
import { Toaster } from 'sonner';

const titles: Record<string, string> = {
  overview: 'Home',
  chat: 'Chat',
  vision: 'Vision',
  speechGen: 'Speech',
  tools: 'Tools',
  features: 'About',
};

function DashboardContent() {
  const [activeView, setActiveView] = useState('overview');
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [authMode, setAuthMode] = useState<'login' | 'register'>('login');
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <div className="flex h-screen w-screen flex-col items-center justify-center gap-4 bg-cream">
        <div className="skeleton h-11 w-11 rounded-lg" />
        <p className="text-sm text-muted">Loading session…</p>
      </div>
    );
  }

  if (!user) {
    return authMode === 'register' ? (
      <RegisterScreen onSwitchToLogin={() => setAuthMode('login')} />
    ) : (
      <LoginScreen onSwitchToRegister={() => setAuthMode('register')} />
    );
  }

  const renderView = () => {
    switch (activeView) {
      case 'overview':
        return <OverviewView onNavigate={setActiveView} />;
      case 'chat':
        return <ChatView />;
      case 'vision':
        return <VisionView />;
      case 'speechGen':
        return <SpeechGenView />;
      case 'tools':
        return <ToolsView />;
      case 'features':
        return <FeaturesView />;
      default:
        return <OverviewView onNavigate={setActiveView} />;
    }
  };

  return (
    <div className="flex h-screen w-full overflow-hidden bg-cream">
      <Sidebar
        activeView={activeView}
        setActiveView={setActiveView}
        isOpen={isSidebarOpen}
        onClose={() => setIsSidebarOpen(false)}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        <Header
          onMenuToggle={() => setIsSidebarOpen(true)}
          title={titles[activeView] || 'Workspace'}
        />
        <main className="relative flex-1 overflow-hidden">
          <div className="absolute inset-0 overflow-y-auto">{renderView()}</div>
        </main>
      </div>
    </div>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <DashboardContent />
      <Toaster position="top-right" theme="light" richColors={false} />
    </AuthProvider>
  );
}
