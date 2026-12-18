import { LogOut, Menu, User } from 'lucide-react';
import React from 'react';
import { useAuth } from './AuthProvider';

interface HeaderProps {
  onMenuToggle: () => void;
  title?: string;
}

export function Header({ onMenuToggle, title = 'Home' }: HeaderProps) {
  const { user, logout } = useAuth();
  const displayName = user?.displayName?.trim() || 'Signed in';

  return (
    <header className="sticky top-0 z-40 flex h-16 items-center justify-between border-b border-border bg-paper/95 px-4 sm:px-6">
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={onMenuToggle}
          className="btn-ghost -ml-1 p-2 lg:hidden"
          aria-label="Open menu"
        >
          <Menu className="h-5 w-5" />
        </button>
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-olive">Nexus AI</p>
          <h1 className="font-display text-lg font-semibold leading-tight text-ink">{title}</h1>
        </div>
      </div>

      <div className="flex items-center gap-2.5 sm:gap-3">
        <button type="button" onClick={logout} className="btn-signout" aria-label="Sign out">
          <LogOut className="h-4 w-4" />
          <span className="hidden sm:inline">Sign out</span>
        </button>

        <div className="hidden h-8 w-px bg-border sm:block" />

        <div className="flex items-center gap-2.5">
          <p className="hidden max-w-[160px] truncate text-sm font-semibold text-ink sm:block">
            {displayName}
          </p>
          <div className="flex h-10 w-10 items-center justify-center overflow-hidden rounded-full border border-border bg-cream ring-2 ring-ink/10">
            {user?.photoURL ? (
              <img
                src={user.photoURL}
                alt=""
                className="h-full w-full object-cover"
                referrerPolicy="no-referrer"
              />
            ) : (
              <User className="h-4 w-4 text-olive" />
            )}
          </div>
        </div>
      </div>
    </header>
  );
}
