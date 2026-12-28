import { MessageSquare, Send, Users, X } from 'lucide-react';
import { FormEvent, useEffect, useRef, useState } from 'react';
import { RoomChatMessage } from '../game/firestoreMultiplayer';
import { RemotePlayerState } from '../game/netProtocol';

interface RoomChatPanelProps {
  messages: RoomChatMessage[];
  players: RemotePlayerState[];
  youId: string | null;
  onSendMessage: (text: string) => Promise<boolean>;
}

export function RoomChatPanel({
  messages,
  players,
  youId,
  onSendMessage,
}: RoomChatPanelProps) {
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<'chat' | 'players'>('chat');
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const listEndRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const onlinePlayers = players.filter((p) => p.connected);

  useEffect(() => {
    if (open && tab === 'chat') {
      listEndRef.current?.scrollIntoView({ block: 'end' });
    }
  }, [open, tab, messages.length]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = draft.trim();
    if (!trimmed || sending) return;
    setSending(true);
    const ok = await onSendMessage(trimmed);
    setSending(false);
    if (ok) {
      setDraft('');
      inputRef.current?.focus();
    }
  };

  if (!open) {
    return (
      <div className="fixed left-3 bottom-24 sm:bottom-20 z-20 pointer-events-auto safe-pl">
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-label="Buka Chat dan Daftar Pemain"
          className="voxel-panel h-9 px-2.5 flex items-center gap-1.5 text-xs font-semibold text-slate-100 hover:text-white cursor-pointer"
        >
          <MessageSquare className="w-3.5 h-3.5 text-emerald-300" />
          <span>Chat</span>
          {onlinePlayers.length > 0 && (
            <span className="font-mono text-[10px] text-sky-300">{onlinePlayers.length}</span>
          )}
        </button>
      </div>
    );
  }

  return (
    <div
      className="fixed left-3 bottom-24 sm:bottom-20 z-30 w-[268px] sm:w-[300px] voxel-panel p-2.5 flex flex-col gap-2 pointer-events-auto safe-pl"
      onKeyDown={(e) => {
        // Prevent WASD/E/Space while typing in chat from controlling the player
        e.stopPropagation();
        if (e.key === 'Escape') setOpen(false);
      }}
      onKeyUp={(e) => e.stopPropagation()}
    >
      <div className="flex items-center justify-between gap-1">
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setTab('chat')}
            className={`px-2 py-1 text-[11px] font-semibold flex items-center gap-1 border cursor-pointer ${
              tab === 'chat'
                ? 'bg-emerald-700 border-emerald-400 text-white'
                : 'bg-slate-900/70 border-slate-700 text-slate-300'
            }`}
          >
            <MessageSquare className="w-3 h-3" />
            <span>Chat</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('players')}
            className={`px-2 py-1 text-[11px] font-semibold flex items-center gap-1 border cursor-pointer ${
              tab === 'players'
                ? 'bg-sky-700 border-sky-400 text-white'
                : 'bg-slate-900/70 border-slate-700 text-slate-300'
            }`}
          >
            <Users className="w-3 h-3" />
            <span>Pemain ({onlinePlayers.length})</span>
          </button>
        </div>
        <button
          type="button"
          onClick={() => setOpen(false)}
          aria-label="Tutup panel chat"
          className="w-7 h-7 flex items-center justify-center voxel-slot text-slate-300 hover:text-white cursor-pointer"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      {tab === 'chat' ? (
        <>
          <div className="h-[138px] overflow-y-auto bg-slate-950/65 border border-white/10 p-2 flex flex-col gap-1.5 text-[11px]">
            {messages.length === 0 ? (
              <div className="text-slate-400 text-center my-auto">Belum ada pesan di room ini.</div>
            ) : (
              messages.map((m) => (
                <div key={m.id} className="leading-snug break-words">
                  <span
                    className="font-semibold mr-1"
                    style={{ color: m.skinColor || '#86efac' }}
                  >
                    {m.senderName}:
                  </span>
                  <span className="text-slate-100">{m.text}</span>
                </div>
              ))
            )}
            <div ref={listEndRef} />
          </div>
          <form onSubmit={handleSubmit} className="flex items-center gap-1">
            <input
              ref={inputRef}
              type="text"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              maxLength={160}
              placeholder="Ketik pesan..."
              aria-label="Tulis pesan chat room"
              className="flex-1 h-8 px-2 bg-slate-900/90 border border-white/15 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-emerald-400"
            />
            <button
              type="submit"
              disabled={sending || !draft.trim()}
              aria-label="Kirim pesan"
              className="w-8 h-8 flex items-center justify-center bg-emerald-600 hover:bg-emerald-500 disabled:opacity-45 border border-emerald-300/70 text-white cursor-pointer"
            >
              <Send className="w-3.5 h-3.5" />
            </button>
          </form>
        </>
      ) : (
        <div className="max-h-[172px] overflow-y-auto bg-slate-950/65 border border-white/10 p-2 flex flex-col gap-1.5">
          {onlinePlayers.map((p) => (
            <div key={p.id} className="flex items-center justify-between gap-2 text-xs text-slate-100">
              <div className="flex items-center gap-2 min-w-0">
                <span
                  className="w-3 h-3 shrink-0 border border-black/40"
                  style={{ backgroundColor: p.skinColor }}
                />
                <span className="truncate font-medium">
                  {p.name}
                  {p.id === youId ? ' (Kamu)' : ''}
                </span>
              </div>
              {p.isHost && (
                <span className="px-1.5 py-0.5 text-[9px] font-bold bg-amber-600/80 text-white shrink-0">
                  HOST
                </span>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
