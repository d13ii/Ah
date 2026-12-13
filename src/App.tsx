/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */
import React from 'react';
import { AppShell } from './components/AppShell';
import { ErrorBoundary } from './components/ErrorBoundary';
import { IntroVideoOverlay } from './components/IntroVideoOverlay';
import { LoginView } from './components/LoginView';
import { AuthProvider, useAuth } from './context/AuthContext';
import { DataProvider } from './context/DataContext';
import { LanguageProvider } from './context/LanguageContext';
import { ThemeProvider } from './context/ThemeContext';

const RootGate: React.FC = () => {
  const { authReady, firebaseUser, profile, authError } = useAuth();

  if (!authReady || (firebaseUser && !profile && !authError)) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-white dark:bg-[#08080A] text-[#09090B] dark:text-white" dir="rtl">
        <div className="text-center space-y-3">
          <div className="w-10 h-10 mx-auto rounded-full border-2 border-[#D4AF37] border-t-transparent animate-spin" />
          <div className="text-sm font-semibold">جاري تهيئة النظام والمزامنة...</div>
        </div>
      </div>
    );
  }

  if (!firebaseUser || !profile || !profile.isActive || profile.role === 'pending') {
    return <LoginView />;
  }

  return (
    <DataProvider>
      <AppShell />
    </DataProvider>
  );
};

export default function App() {
  return (
    <ErrorBoundary>
      <LanguageProvider>
        <ThemeProvider>
          <AuthProvider>
            <IntroVideoOverlay />
            <RootGate />
          </AuthProvider>
        </ThemeProvider>
      </LanguageProvider>
    </ErrorBoundary>
  );
}
