import React, { useState } from 'react';
import { ChevronDown, LogOut, User as UserIcon } from 'lucide-react';
import { WorkspaceTab } from '../types/concept';

interface NavbarProps {
  activeView: 'home' | 'workspace' | 'papers' | 'notes' | 'progress';
  activeTab: WorkspaceTab;
  userDisplayName: string | null;
  userEmail: string | null;
  savedCount: number;
  isVerifiedUser: boolean;
  onNavigateHome: () => void;
  onQuickJumpTab: (tab: WorkspaceTab) => void;
  onOpenPapers: () => void;
  onOpenNotes: () => void;
  onOpenProgress: () => void;
  onOpenAuth: () => void;
  onSignOut: () => void;
}

export const Navbar: React.FC<NavbarProps> = ({
  activeView,
  activeTab,
  userDisplayName,
  userEmail,
  savedCount,
  isVerifiedUser,
  onNavigateHome,
  onQuickJumpTab,
  onOpenPapers,
  onOpenNotes,
  onOpenProgress,
  onOpenAuth,
  onSignOut,
}) => {
  const [menuOpen, setMenuOpen] = useState(false);

  const firstName = userDisplayName?.split(' ')[0] || 'Account';

  return (
    <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-sm">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-8 px-4 py-3.5 sm:px-6">
        <button
          type="button"
          onClick={onNavigateHome}
          className="font-display text-xl font-bold tracking-tight text-slate-900 hover:text-sky-700 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-sky-600 rounded"
        >
          Clarify
        </button>

        <nav
          aria-label="Primary Navigation"
          className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600"
        >
          <button
            type="button"
            onClick={onNavigateHome}
            className={`whitespace-nowrap shrink-0 transition-colors py-1 border-b-2 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-sky-600 ${
              activeView === 'home'
                ? 'border-sky-600 text-slate-900'
                : 'border-transparent hover:text-slate-900 hover:border-slate-300'
            }`}
          >
            Home
          </button>
          <button
            type="button"
            onClick={onOpenNotes}
            className={`whitespace-nowrap shrink-0 transition-colors py-1 border-b-2 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-sky-600 ${
              activeView === 'notes'
                ? 'border-sky-600 text-slate-900'
                : 'border-transparent hover:text-slate-900 hover:border-slate-300'
            }`}
          >
            Notes Quiz
          </button>
          <button
            type="button"
            onClick={() => onQuickJumpTab('practice')}
            className={`whitespace-nowrap shrink-0 transition-colors py-1 border-b-2 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-sky-600 ${
              activeView === 'workspace' && activeTab === 'practice'
                ? 'border-sky-600 text-slate-900'
                : 'border-transparent hover:text-slate-900 hover:border-slate-300'
            }`}
          >
            Practice
          </button>
          <button
            type="button"
            onClick={onOpenPapers}
            className={`whitespace-nowrap shrink-0 transition-colors py-1 border-b-2 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-sky-600 ${
              activeView === 'papers'
                ? 'border-sky-600 text-slate-900'
                : 'border-transparent hover:text-slate-900 hover:border-slate-300'
            }`}
          >
            Past Papers
          </button>
          <button
            type="button"
            onClick={onOpenProgress}
            className={`whitespace-nowrap shrink-0 transition-colors py-1 border-b-2 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-sky-600 ${
              activeView === 'progress'
                ? 'border-sky-600 text-slate-900'
                : 'border-transparent hover:text-slate-900 hover:border-slate-300'
            }`}
          >
            Progress
          </button>
        </nav>

        <div className="relative flex items-center shrink-0">
          {isVerifiedUser ? (
            <>
              <button
                type="button"
                onClick={() => setMenuOpen((prev) => !prev)}
                aria-expanded={menuOpen}
                className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium text-slate-800 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 min-h-[40px]"
              >
                <UserIcon className="h-4 w-4 text-sky-600 shrink-0" aria-hidden="true" />
                <span className="max-w-[110px] truncate">{firstName}</span>
                <ChevronDown className="h-3.5 w-3.5 text-slate-400 shrink-0" aria-hidden="true" />
              </button>

              {menuOpen && (
                <div className="absolute right-0 top-full mt-2 w-64 rounded-xl border border-slate-200 bg-white p-4 shadow-lg space-y-3 z-40">
                  <div className="space-y-0.5 border-b border-slate-100 pb-3">
                    <p className="text-sm font-semibold text-slate-900 truncate">
                      {userDisplayName || 'Student'}
                    </p>
                    <p className="text-xs text-slate-500 truncate">{userEmail}</p>
                  </div>
                  <div className="flex items-center justify-between text-xs text-slate-600">
                    <span>Saved topics</span>
                    <span className="font-mono tabular-nums font-semibold text-slate-900">
                      {savedCount}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      onOpenProgress();
                    }}
                    className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-slate-900 px-3 py-2 text-xs font-medium text-white hover:bg-slate-800 transition-colors"
                  >
                    <span>View Study Progress</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      onSignOut();
                    }}
                    className="w-full inline-flex items-center justify-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors"
                  >
                    <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Sign Out</span>
                  </button>
                </div>
              )}
            </>
          ) : (
            <button
              type="button"
              onClick={onOpenAuth}
              className="inline-flex items-center gap-2 rounded-lg bg-sky-600 px-4 py-2 text-sm font-medium text-white hover:bg-sky-700 active:scale-[0.99] transition-all whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-600 min-h-[40px]"
            >
              <span>Sign In</span>
            </button>
          )}
        </div>
      </div>
    </header>
  );
};
