import React from 'react';
import { cn } from '../../lib/utils';

/** Olive tile + cream capital N + charcoal node. Matches favicon.svg */
export function NexusMark({ className, size = 32 }: { className?: string; size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={cn('shrink-0', className)}
      role="img"
      aria-label="Nexus AI"
    >
      <title>N</title>
      <rect width="32" height="32" rx="7" fill="#4A5D23" />
      <rect x="8" y="9" width="3.2" height="14" fill="#F3EBDD" />
      <rect x="18.8" y="9" width="3.2" height="14" fill="#F3EBDD" />
      <polygon points="11.2,9 14.6,9 22,23 18.6,23" fill="#F3EBDD" />
      <circle cx="24.5" cy="10.5" r="2.8" fill="#1C1914" />
    </svg>
  );
}

export function NexusWordmark({ className }: { className?: string }) {
  return (
    <div className={cn('flex items-center gap-2.5', className)}>
      <NexusMark size={30} />
      <div className="leading-none">
        <p className="font-display text-[15px] font-semibold tracking-tight text-ink">Nexus AI</p>
        <p className="mt-1 text-[10px] font-medium uppercase tracking-[0.14em] text-olive">Workspace</p>
      </div>
    </div>
  );
}
