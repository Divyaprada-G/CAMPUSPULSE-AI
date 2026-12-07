import React, { useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Sidebar } from './Sidebar';
import { TopBar } from './TopBar';

interface RouteMeta {
  title: string;
  breadcrumb: string;
}

const ROUTE_META: Record<string, RouteMeta> = {
  '/dashboard': {
    title: 'Overview',
    breadcrumb: 'CampusPulse AI / Administration',
  },
  '/student/submit': {
    title: 'Submit Grievance',
    breadcrumb: 'CampusPulse AI / Student Portal',
  },
  '/student/my-complaints': {
    title: 'My Complaints',
    breadcrumb: 'CampusPulse AI / Student Portal',
  },
  '/complaints': {
    title: 'All Complaints',
    breadcrumb: 'CampusPulse AI / Administration',
  },
  '/duplicates': {
    title: 'Duplicate Groups',
    breadcrumb: 'CampusPulse AI / Administration',
  },
  '/analytics': {
    title: 'Analytics',
    breadcrumb: 'CampusPulse AI / Intelligence',
  },
  '/reports': {
    title: 'Reports',
    breadcrumb: 'CampusPulse AI / Exports',
  },
  '/settings': {
    title: 'Settings',
    breadcrumb: 'CampusPulse AI / Configuration',
  },
};

export function AppShell({ children }: { children: React.ReactNode }) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();

  const meta =
    ROUTE_META[location.pathname] ??
    (location.pathname.startsWith('/complaints/')
      ? {
          title: 'Complaint Detail',
          breadcrumb: 'CampusPulse AI / Administration',
        }
      : {
          title: 'CampusPulse AI',
          breadcrumb: 'Workspace',
        });

  const primaryAction =
    location.pathname !== '/student/submit' ? (
      <button
        type="button"
        onClick={() => navigate('/student/submit')}
        className="px-3.5 py-2 text-xs font-medium text-white bg-blue-700 hover:bg-blue-800 rounded-md transition-colors whitespace-nowrap shrink-0"
      >
        Submit Grievance
      </button>
    ) : null;

  return (
    <div className="min-h-screen flex bg-slate-50 text-slate-900 print:bg-white">
      <Sidebar
        mobileOpen={mobileOpen}
        onCloseMobile={() => setMobileOpen(false)}
      />
      <div className="flex-1 flex flex-col min-w-0">
        <TopBar
          title={meta.title}
          breadcrumb={meta.breadcrumb}
          onOpenMobileMenu={() => setMobileOpen(true)}
          primaryAction={primaryAction}
        />
        <main className="flex-1 px-4 sm:px-6 lg:px-8 py-6 max-w-[1400px] w-full mx-auto print:px-0 print:py-0 print:max-w-none">
          {children}
        </main>
      </div>
    </div>
  );
}
