import React from 'react';
import { useAuth } from '../../context/AuthContext';
import { Flame, Users, ShieldCheck, ChevronRight } from 'lucide-react';
import { Room } from '../../types';
import { getCategoryTheme } from '../../lib/theme';

interface RightSidebarProps {
  rooms: Room[];
  onOpenThread: (postId: string) => void;
}

export const RightSidebar: React.FC<RightSidebarProps> = ({ rooms }) => {
  const { navigateTo } = useAuth();

  return (
    <aside className="w-76 shrink-0 hidden xl:block sticky top-22 self-start space-y-6">

      {/* Trending Circles (Single-elevation card with clean dividers, no nested cards) */}
      <div className="card p-5 space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <span className="chip--sm chip--pink" aria-hidden="true">
              <Flame className="w-4 h-4 text-[var(--neu-warn)]" />
            </span>
            <h2 className="text-sm font-semibold text-[var(--neu-heading)]">Trending Circles</h2>
          </div>
          <button
            type="button"
            onClick={() => navigateTo('rooms')}
            className="text-xs font-semibold text-[var(--neu-accent)] hover:underline flex items-center gap-0.5"
          >
            <span>All</span>
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="divide-y divide-[var(--neu-border)]">
          {rooms.slice(0, 4).map((room) => {
            const theme = getCategoryTheme(room.category);
            return (
              <button
                key={room.id}
                type="button"
                onClick={() => navigateTo('room_detail', { slug: room.slug })}
                className="w-full text-left py-3 first:pt-1 last:pb-1 cursor-pointer group/circle transition-colors"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-xs text-[var(--neu-heading)] group-hover/circle:text-[var(--neu-accent)] truncate transition-colors">
                    {room.name}
                  </span>
                  <span className="text-[11px] text-[var(--neu-muted)] shrink-0">
                    {room.join_policy === 'open' ? 'Open' : 'Request'}
                  </span>
                </div>
                <p className="text-[11px] text-[var(--neu-text)] truncate mt-1">{room.description}</p>
                <div className="flex items-center gap-2 text-[11px] text-[var(--neu-muted)] mt-1.5">
                  <span className="inline-flex items-center gap-1 font-mono tabular-nums text-[var(--neu-heading)]">
                    <Users className="w-3 h-3 text-[var(--neu-muted)]" />
                    {room.member_count}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className={`font-medium ${theme.color}`}>
                    {room.category}
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Consolidated NIET Verified Network & Safety Card (Decluttered) */}
      <div className="card p-5 space-y-3.5">
        <div className="flex items-center gap-2.5">
          <span className="chip--sm" aria-hidden="true">
            <ShieldCheck className="w-4 h-4 text-[var(--neu-success)]" />
          </span>
          <h2 className="text-sm font-semibold text-[var(--neu-heading)]">NIET Verified Network</h2>
        </div>

        <p className="text-xs text-[var(--neu-text)] leading-relaxed">
          Exclusively for verified <strong className="text-[var(--neu-heading)] font-mono">@niet.co.in</strong> students. Real emails and internal user IDs are isolated and never visible to peers.
        </p>

        <ul className="space-y-1.5 text-xs text-[var(--neu-text)] pt-2 border-t border-[var(--neu-border)]">
          <li>Zero tolerance for doxxing or personal info sharing.</li>
          <li>Constructive campus feedback is protected.</li>
        </ul>

        <button
          type="button"
          onClick={() => navigateTo('rules')}
          className="text-xs font-semibold text-[var(--neu-accent)] hover:underline inline-flex items-center gap-1 pt-1"
        >
          <span>Community Guidelines</span>
          <ChevronRight className="w-3.5 h-3.5" />
        </button>
      </div>

    </aside>
  );
};
