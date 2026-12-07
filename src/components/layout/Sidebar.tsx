import { useState } from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import {
  BarChart3,
  CopyCheck,
  FileSpreadsheet,
  FileText,
  LayoutDashboard,
  MessageSquarePlus,
  Settings,
  UserCheck,
  X,
} from 'lucide-react';

interface NavItem {
  label: string;
  to: string;
  icon: React.ComponentType<{ className?: string }>;
  group: 'Administration' | 'Student Portal' | 'System';
}

const NAV_ITEMS: NavItem[] = [
  {
    label: 'Overview',
    to: '/dashboard',
    icon: LayoutDashboard,
    group: 'Administration',
  },
  {
    label: 'Submit Grievance',
    to: '/student/submit',
    icon: MessageSquarePlus,
    group: 'Student Portal',
  },
  {
    label: 'My Complaints',
    to: '/student/my-complaints',
    icon: UserCheck,
    group: 'Student Portal',
  },
  {
    label: 'All Complaints',
    to: '/complaints',
    icon: FileText,
    group: 'Administration',
  },
  {
    label: 'Duplicate Groups',
    to: '/duplicates',
    icon: CopyCheck,
    group: 'Administration',
  },
  {
    label: 'Analytics',
    to: '/analytics',
    icon: BarChart3,
    group: 'Administration',
  },
  {
    label: 'Reports',
    to: '/reports',
    icon: FileSpreadsheet,
    group: 'System',
  },
  {
    label: 'Settings',
    to: '/settings',
    icon: Settings,
    group: 'System',
  },
];

interface SidebarProps {
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

export function Sidebar({ mobileOpen, onCloseMobile }: SidebarProps) {
  const navigate = useNavigate();
  const [demoRole, setDemoRole] = useState<'admin' | 'student'>(() => {
    try {
      return window.localStorage.getItem('campuspulse_demo_role') === 'student'
        ? 'student'
        : 'admin';
    } catch {
      return 'admin';
    }
  });

  const handleSelectRole = (role: 'admin' | 'student') => {
    setDemoRole(role);
    try {
      window.localStorage.setItem('campuspulse_demo_role', role);
    } catch {
      // Ignore storage availability errors
    }
    if (role === 'student') {
      navigate('/student/submit');
    } else {
      navigate('/dashboard');
    }
    onCloseMobile();
  };

  const visibleItems =
    demoRole === 'student'
      ? NAV_ITEMS.filter((item) => item.group === 'Student Portal')
      : NAV_ITEMS;

  const navContent = (
    <div className="flex flex-col h-full bg-white border-r border-slate-200 w-[248px]">
      <div className="h-16 px-5 flex items-center justify-between border-b border-slate-200 shrink-0">
        <NavLink
          to={demoRole === 'student' ? '/student/submit' : '/dashboard'}
          onClick={onCloseMobile}
          className="text-base font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
        >
          CampusPulse AI
        </NavLink>
        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Close navigation menu"
          className="lg:hidden p-1.5 rounded-md text-slate-500 hover:text-slate-800 hover:bg-slate-100"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <nav
        aria-label="Primary Navigation"
        className="flex-1 overflow-y-auto px-3 py-4 space-y-1"
      >
        {visibleItems.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              onClick={onCloseMobile}
              className={({ isActive }) =>
                `flex items-center gap-3 px-3 py-2.5 rounded-md text-sm font-medium transition-colors whitespace-nowrap ${
                  isActive
                    ? 'bg-blue-50 text-blue-700'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
                }`
              }
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span className="truncate">{item.label}</span>
            </NavLink>
          );
        })}
      </nav>

      <div className="px-3.5 py-3 border-t border-slate-200 space-y-2 bg-slate-50/70">
        <div className="flex items-center justify-between text-[11px] font-medium text-slate-600">
          <span>Demo Role View</span>
          <span className="text-[10px] text-slate-400">Local UI</span>
        </div>
        <div
          role="group"
          aria-label="Switch demonstration view"
          className="grid grid-cols-2 gap-1 p-0.5 bg-slate-200/70 rounded-md"
        >
          <button
            type="button"
            onClick={() => handleSelectRole('admin')}
            className={`px-2 py-1 text-[11px] font-medium rounded transition-colors ${
              demoRole === 'admin'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Admin Demo
          </button>
          <button
            type="button"
            onClick={() => handleSelectRole('student')}
            className={`px-2 py-1 text-[11px] font-medium rounded transition-colors ${
              demoRole === 'student'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Student Demo
          </button>
        </div>
        <p className="text-[10px] leading-snug text-slate-500">
          Demonstration preview switcher only — no user authentication.
        </p>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop persistent rail */}
      <aside className="hidden lg:block shrink-0 print:hidden">{navContent}</aside>

      {/* Mobile overlay drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-40 lg:hidden flex print:hidden">
          <div
            className="fixed inset-0 bg-slate-900/35"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside className="relative z-50 h-full">{navContent}</aside>
        </div>
      )}
    </>
  );
}
