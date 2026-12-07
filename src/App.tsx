/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AppShell } from './components/layout/AppShell';
import { LoadingState } from './components/ui/EmptyState';
import { ToastProvider } from './components/ui/Toast';
import { useDatabaseInitialization } from './hooks';
import {
  AllComplaintsPage,
  AnalyticsPage,
  DashboardPage,
  DuplicatesPage,
  MyComplaintsPage,
  ReportsPage,
  SettingsPage,
  StudentSubmitPage,
} from './pages';

function AppRoutes() {
  const { ready, error } = useDatabaseInitialization();

  if (error) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 p-6">
        <div className="max-w-md w-full bg-white border border-rose-200 rounded-lg p-6 space-y-3">
          <h1 className="text-base font-semibold text-rose-800">
            Local Storage Initialization Error
          </h1>
          <p className="text-sm text-slate-600">{error}</p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="px-4 py-2 text-xs font-medium text-white bg-blue-700 hover:bg-blue-800 rounded-md"
          >
            Retry Initialization
          </button>
        </div>
      </div>
    );
  }

  if (!ready) {
    return (
      <div className="min-h-screen bg-slate-50 p-8 max-w-4xl mx-auto">
        <LoadingState rows={6} />
      </div>
    );
  }

  return (
    <AppShell>
      <Routes>
        <Route path="/" element={<Navigate to="/dashboard" replace />} />
        <Route path="/dashboard" element={<DashboardPage />} />
        <Route path="/student/submit" element={<StudentSubmitPage />} />
        <Route path="/student/my-complaints" element={<MyComplaintsPage />} />
        <Route path="/complaints" element={<AllComplaintsPage />} />
        <Route path="/complaints/:id" element={<AllComplaintsPage />} />
        <Route path="/duplicates" element={<DuplicatesPage />} />
        <Route path="/analytics" element={<AnalyticsPage />} />
        <Route path="/reports" element={<ReportsPage />} />
        <Route path="/settings" element={<SettingsPage />} />
        <Route path="*" element={<Navigate to="/dashboard" replace />} />
      </Routes>
    </AppShell>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <ToastProvider>
        <AppRoutes />
      </ToastProvider>
    </BrowserRouter>
  );
}
