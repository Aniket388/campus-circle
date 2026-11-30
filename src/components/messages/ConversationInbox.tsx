import React, { useState, useEffect, useRef } from 'react';
import { Conversation, DirectMessage } from '../../types';
import { Avatar } from '../common/Avatar';
import { useAuth } from '../../context/AuthContext';
import {
  ArrowUp,
  MessageSquare,
  ArrowLeft,
  MoreVertical,
  ShieldAlert,
  UserX,
  Search,
  ExternalLink,
  Lock,
} from 'lucide-react';
import { api } from '../../lib/api';

interface ConversationInboxProps {
  initialConversationId?: string;
  onOpenRequests: () => void;
  onReport: (alias: string) => void;
  onBlock: (alias: string) => void;
}

export const ConversationInbox: React.FC<ConversationInboxProps> = ({
  initialConversationId,
  onOpenRequests,
  onReport,
  onBlock,
}) => {
  const { currentUser, navigateTo, pendingRequestsCount } = useAuth();
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [selectedConvId, setSelectedConvId] = useState<string | null>(
    initialConversationId || null
  );
  const [activePartner, setActivePartner] = useState<{
    id: string;
    alias: string;
    avatar_seed: string;
  } | null>(null);
  const [messages, setMessages] = useState<DirectMessage[]>([]);
  const [inputText, setInputText] = useState('');
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [showMenu, setShowMenu] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);

  const messagesEndRef = useRef<HTMLDivElement>(null);

  const fetchConversations = async () => {
    try {
      const res = await api.getConversations();
      setConversations(res.conversations);
      if (!selectedConvId && res.conversations.length > 0) {
        setSelectedConvId(res.conversations[0].id);
      }
    } catch (err: any) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const fetchMessages = async (convId: string) => {
    try {
      const res = await api.getConversation(convId);
      setActivePartner(res.conversation.partner);
      setMessages(res.conversation.messages);
      setTimeout(() => {
        messagesEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      }, 50);
    } catch (err: any) {
      console.error(err);
    }
  };

  useEffect(() => {
    fetchConversations();
  }, []);

  useEffect(() => {
    if (selectedConvId) {
      fetchMessages(selectedConvId);
      const timer = setInterval(() => {
        fetchMessages(selectedConvId);
      }, 4000);
      return () => clearInterval(timer);
    }
  }, [selectedConvId]);

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedConvId || !inputText.trim()) return;

    const text = inputText.trim();
    setInputText('');
    setSendError(null);

    try {
      const res = await api.sendMessage(selectedConvId, text);
      setMessages((prev) => [...prev, res.message]);
      setTimeout(() => {
        messagesEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      }, 50);
      fetchConversations();
    } catch (err: any) {
      setSendError(err.message || 'Failed to send message');
    }
  };

  const filteredConversations = conversations.filter((c) =>
    c.partner_alias.toLowerCase().includes(searchTerm.toLowerCase())
  );

  return (
    <div className="card p-0 overflow-hidden h-[calc(100dvh-165px)] md:h-[740px] md:max-h-[84vh] flex">
      {/* Left Pane: Conversations List */}
      <div
        className={`w-full md:w-80 border-r border-[var(--neu-border)] flex flex-col shrink-0 ${
          selectedConvId ? 'hidden md:flex' : 'flex'
        }`}
      >
        {/* Inbox Header */}
        <div className="px-5 py-4 border-b border-[var(--neu-border)] space-y-3 shrink-0">
          <div className="flex items-center justify-between">
            <h1 className="text-base font-bold text-[var(--neu-heading)]">Direct Messages</h1>

            <button
              type="button"
              onClick={onOpenRequests}
              className="text-xs font-semibold text-[var(--neu-accent)] hover:underline flex items-center gap-1.5"
            >
              <span>Requests</span>
              {pendingRequestsCount > 0 && (
                <span className="px-1.5 py-0.5 rounded-full text-[10px] font-mono bg-[#7B68EE] text-white font-bold tabular-nums">
                  {pendingRequestsCount}
                </span>
              )}
            </button>
          </div>

          <div className="relative">
            <Search className="w-3.5 h-3.5 text-[var(--neu-muted)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search conversations..."
              aria-label="Search conversations"
              className="w-full pl-9 pr-3 py-2 neu-input text-xs"
            />
          </div>
        </div>

        {/* Conversation Items */}
        <div className="flex-1 overflow-y-auto p-2.5 space-y-1.5">
          {loading ? (
            <div className="p-8 text-center text-xs text-[var(--neu-muted)]">Loading conversations...</div>
          ) : filteredConversations.length === 0 ? (
            <div className="p-8 text-center text-xs text-[var(--neu-muted)] space-y-2">
              <p className="font-semibold text-[var(--neu-heading)]">No conversations yet</p>
              <p>Send a chat request from a student's profile to start chatting.</p>
            </div>
          ) : (
            filteredConversations.map((c) => {
              const isSelected = selectedConvId === c.id;
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setSelectedConvId(c.id)}
                  className={`w-full text-left p-3 rounded-2xl flex items-center gap-3 cursor-pointer transition-all ${
                    isSelected
                      ? 'neu-active-item'
                      : 'hover:bg-[var(--neu-hover)]/60 text-[var(--neu-text)]'
                  }`}
                >
                  <Avatar seed={c.partner_avatar_seed || c.partner_alias} size="sm" />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between text-xs mb-0.5">
                      <span
                        className={`truncate font-semibold ${
                          isSelected ? 'text-[var(--neu-accent)]' : 'text-[var(--neu-heading)]'
                        }`}
                      >
                        {c.partner_alias}
                      </span>
                      {c.last_message_time && (
                        <span className="text-[10px] font-mono text-[var(--neu-muted)] shrink-0 tabular-nums">
                          {new Date(c.last_message_time).toLocaleTimeString([], {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-[var(--neu-muted)] truncate font-normal">
                      {c.last_message_body || 'Conversation started'}
                    </p>
                  </div>
                </button>
              );
            })
          )}
        </div>
      </div>

      {/* Right Pane: Active Chat Room */}
      <div
        className={`flex-1 flex flex-col ${
          !selectedConvId ? 'hidden md:flex items-center justify-center' : 'flex'
        }`}
      >
        {selectedConvId && activePartner ? (
          <>
            {/* Conversation Header */}
            <div className="px-5 py-3.5 border-b border-[var(--neu-border)] flex items-center justify-between shrink-0 min-h-[64px]">
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setSelectedConvId(null)}
                  aria-label="Back to conversations list"
                  className="md:hidden neu-icon-btn w-8 h-8 flex items-center justify-center"
                >
                  <ArrowLeft className="w-4 h-4" />
                </button>

                <button
                  type="button"
                  onClick={() => navigateTo('profile', { alias: activePartner.alias })}
                  className="flex items-center gap-2.5 hover:opacity-85 text-left rounded-xl"
                >
                  <Avatar seed={activePartner.avatar_seed || activePartner.alias} size="sm" />
                  <div>
                    <h2 className="font-semibold text-sm text-[var(--neu-heading)]">
                      {activePartner.alias}
                    </h2>
                    <p className="text-[11px] font-medium text-[var(--neu-success)]">
                      Verified NIET Student
                    </p>
                  </div>
                </button>
              </div>

              {/* Header Options */}
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setShowMenu(!showMenu)}
                  className="neu-icon-btn w-8 h-8 flex items-center justify-center"
                  aria-label="Conversation options"
                >
                  <MoreVertical className="w-4 h-4" />
                </button>

                {showMenu && (
                  <div className="absolute right-0 mt-2 w-44 neu-popover p-1.5 z-30 space-y-0.5">
                    <button
                      type="button"
                      onClick={() => {
                        setShowMenu(false);
                        navigateTo('profile', { alias: activePartner.alias });
                      }}
                      className="w-full text-left px-3 py-2 rounded-xl text-xs font-medium text-[var(--neu-text)] hover:text-[var(--neu-heading)] hover:bg-[var(--neu-hover)] flex items-center gap-2"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      View Profile
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setShowMenu(false);
                        onReport(activePartner.alias);
                      }}
                      className="w-full text-left px-3 py-2 rounded-xl text-xs font-medium text-[var(--neu-danger)] hover:bg-[var(--neu-danger-bg)] flex items-center gap-2"
                    >
                      <ShieldAlert className="w-3.5 h-3.5" />
                      Report Student
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setShowMenu(false);
                        onBlock(activePartner.alias);
                      }}
                      className="w-full text-left px-3 py-2 rounded-xl text-xs font-medium text-[var(--neu-text)] hover:text-[var(--neu-heading)] hover:bg-[var(--neu-hover)] flex items-center gap-2"
                    >
                      <UserX className="w-3.5 h-3.5" />
                      Block Student
                    </button>
                  </div>
                )}
              </div>
            </div>

            {/* Messages Body */}
            <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-3.5">
              <div className="py-1 text-center">
                <span className="neu-inset-sm text-[11px] text-[var(--neu-muted)] px-3.5 py-1.5 inline-flex items-center gap-1.5">
                  <Lock className="w-3 h-3 text-[var(--neu-accent)]" />
                  Consent-verified student chat · Pseudonymous & private
                </span>
              </div>

              {messages.map((m) => {
                const isMe = Boolean(
                  (m as any).is_self ||
                    m.sender_id === 'self' ||
                    m.sender_id === currentUser?.id
                );
                return (
                  <div
                    key={m.id}
                    className={`flex flex-col ${isMe ? 'items-end' : 'items-start'}`}
                  >
                    <div
                      className={`max-w-[82%] sm:max-w-md px-4 py-2.5 text-xs sm:text-sm leading-relaxed rounded-2xl ${
                        isMe
                          ? 'bg-gradient-to-br from-[#8674F4] to-[#6F5CE6] text-white shadow-[-3px_-3px_10px_var(--neu-light),4px_4px_12px_rgba(123,104,238,0.3)]'
                          : 'neu-inset-sm text-[var(--neu-heading)]'
                      }`}
                    >
                      {m.body}
                    </div>
                    <span className="text-[10px] font-mono text-[var(--neu-muted)] mt-1 px-1 tabular-nums">
                      {new Date(m.created_at).toLocaleTimeString([], {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </span>
                  </div>
                );
              })}
              <div ref={messagesEndRef} />
            </div>

            {sendError && (
              <div className="mx-4 mb-2 px-3 py-2 rounded-xl bg-[var(--neu-danger-bg)] text-[var(--neu-danger-strong)] text-xs">
                {sendError}
              </div>
            )}

            {/* Message Composer */}
            <form
              onSubmit={handleSendMessage}
              className="p-3.5 sm:p-4 border-t border-[var(--neu-border)] flex items-center gap-2.5"
            >
              <input
                type="text"
                value={inputText}
                onChange={(e) => setInputText(e.target.value)}
                placeholder={`Message ${activePartner.alias}...`}
                aria-label={`Message ${activePartner.alias}`}
                className="flex-1 px-4 py-2.5 neu-input text-xs sm:text-sm"
              />
              <button
                type="submit"
                disabled={!inputText.trim()}
                className="w-10 h-10 neu-btn-accent disabled:opacity-40 flex items-center justify-center shrink-0"
                aria-label="Send Message"
              >
                <ArrowUp className="w-4 h-4 stroke-[2.5]" />
              </button>
            </form>
          </>
        ) : (
          <div className="text-center p-8 space-y-3 text-[var(--neu-muted)]">
            <div className="chip mx-auto">
              <MessageSquare className="w-5 h-5 text-[var(--neu-accent)]" />
            </div>
            <p className="font-bold text-sm text-[var(--neu-heading)]">Your Personal Conversations</p>
            <p className="text-xs max-w-xs leading-relaxed">
              Select a conversation from the sidebar or accept an incoming chat request to message.
            </p>
          </div>
        )}
      </div>
    </div>
  );
};
