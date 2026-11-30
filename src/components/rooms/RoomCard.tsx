import React from 'react';
import { Room } from '../../types';
import { useAuth } from '../../context/AuthContext';
import { Users, Lock, Unlock, ShieldAlert, CheckCircle, Clock } from 'lucide-react';
import { getCategoryTheme } from '../../lib/theme';

interface RoomCardProps {
  room: Room;
  onJoin: (roomId: string) => void;
}

export const RoomCard: React.FC<RoomCardProps> = ({ room, onJoin }) => {
  const { navigateTo } = useAuth();
  const theme = getCategoryTheme(room.category);
  const ThemeIcon = theme.icon;

  const getPolicyLabel = () => {
    switch (room.join_policy) {
      case 'open':
        return (
          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--neu-success)]">
            <Unlock className="w-3 h-3" />
            Open
          </span>
        );
      case 'request':
        return (
          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--neu-accent-text)]">
            <Lock className="w-3 h-3" />
            Request
          </span>
        );
      case 'invite':
        return (
          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--neu-muted)]">
            <ShieldAlert className="w-3 h-3" />
            Invite
          </span>
        );
    }
  };

  return (
    <div className="neu-card-interactive p-5 sm:p-6 flex flex-col justify-between group/room">
      <div>
        <div className="flex items-center justify-between gap-2 mb-3.5">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className={`chip--sm ${theme.chipTint === 'pink' ? 'chip--pink' : ''} shrink-0`} aria-hidden="true">
              <ThemeIcon className={`w-4 h-4 ${theme.color}`} />
            </span>
            <span className={`text-xs font-semibold truncate ${theme.color}`}>
              {room.category}
            </span>
          </div>
          {getPolicyLabel()}
        </div>

        <button
          type="button"
          onClick={() => navigateTo('room_detail', { slug: room.slug })}
          className="text-left font-bold text-base text-[var(--neu-heading)] group-hover/room:text-[var(--neu-accent)] cursor-pointer transition-colors leading-snug tracking-tight"
        >
          {room.name}
        </button>

        <p className="mt-2 text-xs sm:text-[13px] text-[var(--neu-text)] line-clamp-3 leading-relaxed">
          {room.description}
        </p>
      </div>

      <div className="mt-5 pt-4 border-t border-[var(--neu-border)] flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs text-[var(--neu-muted)] min-w-0">
          <span className="flex items-center gap-1 text-[var(--neu-heading)] font-mono font-semibold tabular-nums shrink-0">
            <Users className="w-3.5 h-3.5 text-[var(--neu-accent)]" />
            {room.member_count}
          </span>
          <span aria-hidden="true">·</span>
          <span className="truncate">
            by <strong className="text-[var(--neu-heading)] font-medium">{room.owner_alias}</strong>
          </span>
        </div>

        <div className="shrink-0">
          {room.is_member ? (
            <button
              type="button"
              onClick={() => navigateTo('room_detail', { slug: room.slug })}
              className="button px-4 py-1.5 min-h-[2.25rem] min-w-0 text-xs inline-flex items-center gap-1.5"
            >
              <CheckCircle className="w-3.5 h-3.5 text-[var(--neu-success)]" />
              <span>Open</span>
            </button>
          ) : room.pending_request ? (
            <span className="neu-inset-sm inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[var(--neu-accent-text)]">
              <Clock className="w-3.5 h-3.5" />
              <span>Requested</span>
            </span>
          ) : (
            <button
              type="button"
              onClick={() => onJoin(room.id)}
              className="neu-btn-accent px-4 py-1.5 text-xs"
            >
              {room.join_policy === 'open' ? 'Join' : 'Request'}
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
