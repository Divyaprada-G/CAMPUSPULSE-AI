import React from 'react';
import { Menu } from 'lucide-react';

interface TopBarProps {
  title: string;
  breadcrumb?: string;
  onOpenMobileMenu: () => void;
  primaryAction?: React.ReactNode;
}

export function TopBar({
  title,
  breadcrumb,
  onOpenMobileMenu,
  primaryAction,
}: TopBarProps) {
  return (
    <header className="h-16 bg-white border-b border-slate-200 px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4 shrink-0 print:hidden">
      <div className="flex items-center gap-3 min-w-0">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          aria-label="Open navigation menu"
          className="lg:hidden p-2 -ml-2 rounded-md text-slate-600 hover:text-slate-900 hover:bg-slate-100 shrink-0"
        >
          <Menu className="w-5 h-5" />
        </button>
        <div className="min-w-0">
          {breadcrumb && (
            <p className="text-xs text-slate-500 truncate">{breadcrumb}</p>
          )}
          <h1 className="text-base sm:text-lg font-semibold text-slate-900 truncate">
            {title}
          </h1>
        </div>
      </div>

      {primaryAction && (
        <div className="flex items-center gap-3 shrink-0">{primaryAction}</div>
      )}
    </header>
  );
}
