import {
  LayoutDashboard,
  Image as ImageIcon,
  Mic2,
  MessageSquare,
  Wrench,
  List,
  X,
} from 'lucide-react';
import React from 'react';
import { cn } from '../lib/utils';
import { NexusWordmark } from './brand/NexusMark';

interface SidebarProps {
  activeView: string;
  setActiveView: (view: string) => void;
  isOpen?: boolean;
  onClose?: () => void;
}

const navItems = [
  { id: 'overview', label: 'Home', icon: LayoutDashboard },
  { id: 'chat', label: 'Chat', icon: MessageSquare },
  { id: 'vision', label: 'Vision', icon: ImageIcon },
  { id: 'speechGen', label: 'Speech', icon: Mic2 },
  { id: 'tools', label: 'Tools', icon: Wrench },
  { id: 'features', label: 'About', icon: List },
];

export function Sidebar({ activeView, setActiveView, isOpen, onClose }: SidebarProps) {
  const handleNavClick = (id: string) => {
    setActiveView(id);
    onClose?.();
  };

  return (
    <>
      {isOpen ? (
        <button
          type="button"
          aria-label="Close menu"
          onClick={onClose}
          className="fixed inset-0 z-40 bg-ink/40 lg:hidden"
        />
      ) : null}

      <aside
        className={cn(
          'fixed inset-y-0 left-0 z-50 flex h-full w-[248px] flex-col border-r border-border bg-paper transition-transform duration-200 lg:relative lg:translate-x-0',
          isOpen ? 'translate-x-0' : '-translate-x-full'
        )}
      >
        <div className="flex h-16 items-center justify-between border-b border-border px-4">
          <NexusWordmark />
          {onClose ? (
            <button type="button" onClick={onClose} className="btn-ghost p-1.5 lg:hidden">
              <X className="h-4 w-4" />
            </button>
          ) : null}
        </div>

        <nav className="flex-1 space-y-1 px-3 py-4">
          <p className="mb-2 px-2 text-[10px] font-semibold uppercase tracking-[0.16em] text-olive">
            Modules
          </p>
          {navItems.map((item) => {
            const isActive = activeView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNavClick(item.id)}
                className={cn(
                  'flex w-full items-center gap-2.5 rounded-lg px-3 py-2.5 text-left text-[13px] transition-colors',
                  isActive
                    ? 'bg-olive text-cream'
                    : 'font-medium text-muted hover:bg-cream-deep hover:text-ink'
                )}
              >
                <item.icon className={cn('h-4 w-4', isActive ? 'text-cream' : 'text-olive-soft')} />
                {item.label}
              </button>
            );
          })}
        </nav>
      </aside>
    </>
  );
}
