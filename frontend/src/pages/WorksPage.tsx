import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  ArrowLeft,
  Bookmark,
  ExternalLink,
  FileSignature,
  Lock,
  MapPin,
  MessageCircle,
  Paperclip,
  Send,
  Sparkles,
  Store,
} from 'lucide-react';
import { SeoHead } from '../components/ui/SeoHead';
import { ErrorBanner } from '../components/ui/ErrorBanner';
import { MarkdownText } from '../components/ui/MarkdownText';
import { LottieVisual } from '../components/ui/LottieVisual';
import { Modal } from '../components/ui/Modal';
import { SignaturePad } from '../components/ui/SignaturePad';
import { WatermelonSeedPulse } from '../components/ui/WatermelonLoader';
import { API_BASE_URL, api, getStoredSessionToken, USE_MOCKS } from '../services/api';
import { useAuth } from '../context/AuthContext';
import type {
  ChatDetailResponse,
  ChatMessage,
  FeedShop,
  WorksResponse,
} from '../types/api';
import { getCategoryLabel, getContractStatusBadge } from '../utils/labels';

function getAiQuickReplies(content: string): string[] {
  const lower = content.toLowerCase();
  const asksPrice =
    lower.includes('stipend') || lower.includes('price') || lower.includes('₹');
  const asksDeadline =
    lower.includes('deadline') || lower.includes('hours') || lower.includes('days');

  if (asksPrice && asksDeadline) {
    return ['₹500 • 48 hours', '₹750 • 48 hours', '₹1,000 • 24 hours'];
  }
  if (asksPrice) {
    return ['₹500', '₹750', '₹1,000'];
  }
  if (asksDeadline) {
    return ['24 hours', '48 hours', '3 days'];
  }
  if (lower.includes('?') || lower.includes('confirm') || lower.includes('agree')) {
    return ['Yes, I agree ✓', 'No, let’s adjust'];
  }
  return [];
}

function buildChatWsUrl(chatId: string): string {
  const encoded = encodeURIComponent(chatId);
  const token = getStoredSessionToken();
  const qs = token ? `?token=${encodeURIComponent(token)}` : '';
  if (API_BASE_URL) {
    const wsBase = API_BASE_URL.replace(/^http:/i, 'ws:').replace(/^https:/i, 'wss:');
    return `${wsBase}/api/v1/ws/chats/${encoded}${qs}`;
  }
  const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${proto}//${window.location.host}/api/v1/ws/chats/${encoded}${qs}`;
}

export function WorksPage() {
  const { user } = useAuth();
  const isVendor = user?.role === 'vendor';
  const githubHandle = user?.github_handle ?? 'maazkole';
  const studentName = user?.name ?? 'Maaz Kole';

  const [searchParams, setSearchParams] = useSearchParams();
  const activeChatId = searchParams.get('chat');

  const [tab, setTab] = useState<'chats' | 'bucket' | 'posts'>(
    isVendor ? 'posts' : 'chats'
  );
  const [works, setWorks] = useState<WorksResponse | null>(null);
  const [vendorPosts, setVendorPosts] = useState<FeedShop[]>([]);
  const [chatDetail, setChatDetail] = useState<ChatDetailResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [chatLoading, setChatLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Chat composer & AI contract controls
  const [messageInput, setMessageInput] = useState('');
  const senderRole: 'student' | 'vendor' = user?.role ?? 'student';
  const [sending, setSending] = useState(false);
  const [initiating, setInitiating] = useState(false);
  const [signingParty, setSigningParty] = useState<'vendor' | 'student' | null>(null);
  const [signModalParty, setSignModalParty] = useState<'vendor' | 'student' | null>(null);
  const [signatures, setSignatures] = useState<{ vendor?: string; student?: string }>({});
  const [wsConnected, setWsConnected] = useState(false);
  const [replyingTo, setReplyingTo] = useState<{
    id: string;
    sender_name: string;
    isAi: boolean;
    preview: string;
  } | null>(null);
  const wsRef = useRef<WebSocket | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setTab((prev) => {
      if (isVendor && prev === 'bucket') return 'posts';
      if (!isVendor && prev === 'posts') return 'chats';
      return prev;
    });
  }, [isVendor]);

  const loadWorks = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      if (!silent) setError(null);
      try {
        const data = await api.getWorks(githubHandle);
        setWorks(data);

        if (isVendor && user) {
          const matched: FeedShop[] = [];
          if (user.shop_slug) {
            try {
              const detail = await api.getShopBySlug(user.shop_slug);
              matched.push(detail.shop);
            } catch {
              // Ignore if shop slug not found
            }
          }
          try {
            const feed = await api.getFeed(10, 'maazkole');
            const ownerLower = user.name.trim().toLowerCase();
            const bizLower = user.business_name?.trim().toLowerCase();
            for (const shop of feed.shops) {
              if (matched.some((m) => m.id === shop.id)) continue;
              const matchesOwner =
                ownerLower.length > 0 &&
                shop.owner_name.trim().toLowerCase() === ownerLower;
              const matchesBiz =
                Boolean(bizLower) &&
                shop.name.trim().toLowerCase() === bizLower;
              const matchesSlug =
                Boolean(user.shop_slug) && shop.slug === user.shop_slug;
              if (matchesOwner || matchesBiz || matchesSlug) {
                matched.push(shop);
              }
            }
          } catch {
            // Ignore feed fallback errors
          }
          setVendorPosts(matched);
        } else {
          setVendorPosts([]);
        }
      } catch (err) {
        if (!silent) {
          setError(err instanceof Error ? err.message : 'Unable to load works');
        }
      } finally {
        setLoading(false);
      }
    },
    [githubHandle, isVendor, user]
  );

  const loadChat = useCallback(async (chatId: string, silent = false) => {
    if (!silent) setChatLoading(true);
    if (!silent) setError(null);
    try {
      const detail = await api.getChatMessages(chatId);
      setChatDetail(detail);
    } catch (err) {
      if (!silent) {
        setError(err instanceof Error ? err.message : 'Unable to load chat');
      }
    } finally {
      setChatLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadWorks();
    const timer = window.setInterval(() => void loadWorks(true), 15000);
    return () => window.clearInterval(timer);
  }, [loadWorks]);

  useEffect(() => {
    if (!activeChatId) {
      setChatDetail(null);
      setWsConnected(false);
      return undefined;
    }

    void loadChat(activeChatId);

    if (USE_MOCKS) return undefined;

    const ws = new WebSocket(buildChatWsUrl(activeChatId));
    wsRef.current = ws;

    ws.onopen = () => setWsConnected(true);
    ws.onclose = () => setWsConnected(false);
    ws.onerror = () => setWsConnected(false);

    ws.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data as string) as {
          type?: string;
          chat_id?: string;
          message?: ChatMessage;
        };
        // Strict isolation: ignore any event not matching activeChatId
        if (data.chat_id !== activeChatId) return;

        if (data.type === 'message' && data.message) {
          const incoming = data.message;
          setChatDetail((prev) => {
            if (!prev || prev.chat_id !== activeChatId) return prev;
            if (prev.messages.some((m) => m.id === incoming.id)) return prev;
            return {
              ...prev,
              messages: [
                ...prev.messages,
                {
                  ...incoming,
                  sender_name:
                    incoming.sender_role === 'ai_cofounder'
                      ? 'AI Co-Founder'
                      : incoming.sender_role === 'vendor'
                        ? prev.owner_name
                        : prev.candidates[0]?.student_name || 'Student',
                },
              ],
            };
          });
        } else if (data.type === 'contract_update') {
          void loadChat(activeChatId, true);
        }
      } catch {
        // Ignore malformed WS frame
      }
    };

    return () => {
      wsRef.current = null;
      setWsConnected(false);
      ws.close();
    };
  }, [activeChatId, loadChat]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [chatDetail?.messages.length]);

  const handleSendMessage = async (
    textOverride?: string,
    forceReplyToAi = false
  ) => {
    if (!chatDetail || !activeChatId || chatDetail.chat_id !== activeChatId) return;
    const content = (textOverride ?? messageInput).trim();
    if (!content) return;

    const isReplyToAi = forceReplyToAi || Boolean(replyingTo?.isAi);
    setSending(true);
    try {
      if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
        wsRef.current.send(
          JSON.stringify({
            chat_id: activeChatId,
            sender_role: senderRole,
            content,
            reply_to_ai: isReplyToAi,
          })
        );
      } else {
        const msg = await api.sendChatMessage(activeChatId, {
          sender_role: senderRole,
          sender_name: senderRole === 'student' ? studentName : chatDetail.owner_name,
          content,
          reply_to_ai: isReplyToAi,
        });
        setChatDetail((prev) => {
          if (!prev || prev.chat_id !== activeChatId) return prev;
          if (prev.messages.some((m) => m.id === msg.id)) return prev;
          return { ...prev, messages: [...prev.messages, msg] };
        });
      }
      if (!textOverride) setMessageInput('');
      setReplyingTo(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to send message');
    } finally {
      setSending(false);
    }
  };

  const handleCreateContract = async (priceInr?: number, deadlineHours?: number) => {
    if (!chatDetail) return;
    setInitiating(true);
    setError(null);
    try {
      const res = await api.initiateContract(chatDetail.chat_id, {
        price_inr: priceInr,
        deadline_hours: deadlineHours,
      });
      setChatDetail((prev) =>
        prev
          ? {
              ...prev,
              messages: [...prev.messages, res.ai_message],
              contract: res.contract ?? prev.contract,
            }
          : prev
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to draft contract');
    } finally {
      setInitiating(false);
    }
  };

  const handleSign = async (party: 'vendor' | 'student', signatureDataUrl?: string) => {
    if (!chatDetail) return;
    setSigningParty(party);
    setError(null);
    try {
      const res = await api.signContract(chatDetail.chat_id, { party });
      if (signatureDataUrl) {
        setSignatures((prev) => ({ ...prev, [party]: signatureDataUrl }));
      }
      setSignModalParty(null);
      setChatDetail((prev) => (prev ? { ...prev, contract: res.contract } : prev));
      void loadWorks();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'E-Sign failed');
    } finally {
      setSigningParty(null);
    }
  };

  const handleStartChatFromBucket = async (shopId: string) => {
    try {
      const res = await api.swipeShop(shopId, {
        action: 'right',
        github_handle: 'maazkole',
        student_name: 'Maaz Kole',
      });
      await loadWorks();
      if (res.chat_id) {
        setSearchParams({ chat: res.chat_id });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to open chat');
    }
  };

  // Detailed AI Chat-to-Contract View
  if (activeChatId) {
    return (
      <div className="flex flex-col h-[calc(100vh-11.5rem)] min-h-[460px] gap-2.5">
        <SeoHead
          title="AI Chat-to-Contract | SkillSwap Street"
          description="Collaborate in 3-slot vendor-student sprint rooms and draft 1-click e-signed Micro-Contracts with AI Co-Founder."
          canonicalPath="/works"
        />

        {/* Sticky Chat Header */}
        <div className="flex shrink-0 items-center justify-between gap-2 rounded-3xl border border-[#FFE4E9] bg-white p-3 shadow-xs">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => setSearchParams({})}
              aria-label="Back to Works"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#FFF5F7] text-[#1E1B18] hover:bg-[#FFE4E9] cursor-pointer"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            </button>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <h1 className="truncate text-sm font-extrabold text-[#1E1B18]">
                  {chatDetail?.shop_name ?? 'Sprint Chat'}
                </h1>
                <span
                  className={`h-2 w-2 shrink-0 rounded-full ${
                    wsConnected ? 'bg-[#10B981] animate-pulse' : 'bg-[#F59E0B]'
                  }`}
                  title={wsConnected ? 'Live WebSocket connected' : 'Connecting…'}
                />
              </div>
              <p className="truncate text-[11px] text-[#57534E]">
                {chatDetail?.owner_name} • {wsConnected ? 'Live WS' : 'Syncing'}
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={initiating || chatDetail?.contract?.status === 'locked'}
            onClick={() => void handleCreateContract()}
            className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#FF4D6D] px-3 py-1.5 text-[11px] font-bold text-white shadow-sm hover:bg-[#E11D48] disabled:opacity-50 transition-colors cursor-pointer"
          >
            <FileSignature className="h-3.5 w-3.5" aria-hidden="true" />
            {initiating ? 'Drafting…' : 'Create Contract'}
          </button>
        </div>

        {error && (
          <ErrorBanner message={error} onDismiss={() => setError(null)} />
        )}

        {chatLoading || !chatDetail ? (
          <div className="flex-1 flex items-center justify-center">
            <WatermelonSeedPulse label="Opening sprint room…" />
          </div>
        ) : (
          <>
            {/* Scrollable Messages + Contract Area */}
            <div className="flex-1 overflow-y-auto space-y-2.5 rounded-3xl border border-[#FFE4E9] bg-[#FFF5F7]/50 p-3">
              {chatDetail.messages.length === 0 && (
                <div className="rounded-2xl bg-white/90 border border-[#FFE4E9] p-4 text-center space-y-1">
                  <p className="text-xs font-bold text-[#1E1B18]">
                    Chat started with {chatDetail.owner_name}
                  </p>
                  <p className="text-[11px] text-[#57534E]">
                    Discuss scope, price &amp; timeline directly. Tag{' '}
                    <span className="font-bold text-[#10B981]">@ai</span> anytime for help!
                  </p>
                </div>
              )}

              {chatDetail.messages.map((msg) => {
                const isAi = msg.sender_role === 'ai_cofounder';
                const isMine = msg.sender_role === senderRole;
                const quickChoices = isAi ? getAiQuickReplies(msg.content) : [];

                return (
                  <div
                    key={msg.id}
                    className={`flex flex-col ${
                      isMine ? 'items-end' : 'items-start'
                    }`}
                  >
                    <div className="mb-0.5 flex items-center gap-2 px-1">
                      <span className="text-[10px] font-bold text-[#57534E]">
                        {isAi ? '🍉 AI Co-Founder' : msg.sender_name}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setReplyingTo({
                            id: msg.id,
                            sender_name: isAi ? '🍉 AI Co-Founder' : msg.sender_name,
                            isAi,
                            preview: msg.content.slice(0, 60),
                          });
                          inputRef.current?.focus();
                        }}
                        className="text-[10px] font-bold text-[#FF4D6D] hover:underline cursor-pointer"
                      >
                        ↩ Reply
                      </button>
                    </div>
                    <div
                      className={`max-w-[88%] rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed shadow-xs ${
                        isAi
                          ? 'bg-[#ECFDF5] border border-[#A7F3D0] text-[#1E1B18]'
                          : isMine
                            ? 'bg-[#FF4D6D] text-white'
                            : 'bg-white border border-[#FFE4E9] text-[#1E1B18]'
                      }`}
                    >
                      <MarkdownText content={msg.content} />

                      {isAi &&
                        quickChoices.length > 0 &&
                        chatDetail.contract?.status !== 'locked' && (
                          <div className="mt-2.5 flex flex-wrap gap-1.5">
                            {quickChoices.map((choice) => (
                              <button
                                key={choice}
                                type="button"
                                onClick={() => void handleSendMessage(choice, true)}
                                className="rounded-full border border-[#10B981] bg-white px-2.5 py-1 text-[11px] font-bold text-[#047857] hover:bg-[#10B981] hover:text-white transition-colors cursor-pointer"
                              >
                                {choice}
                              </button>
                            ))}
                          </div>
                        )}
                    </div>
                  </div>
                );
              })}

              {/* 1-Page Micro-Contract Card */}
              {chatDetail.contract && (
                <section
                  aria-label="1-Page Micro-Contract"
                  className={`rounded-3xl border-2 p-3.5 space-y-2.5 shadow-sm ${
                    chatDetail.contract.status === 'locked'
                      ? 'border-[#10B981] bg-[#ECFDF5]'
                      : 'border-[#FF4D6D] bg-white'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#1E1B18]">
                      {chatDetail.contract.status === 'locked' ? (
                        <Lock className="h-4 w-4 text-[#10B981]" aria-hidden="true" />
                      ) : (
                        <Sparkles className="h-4 w-4 text-[#FF4D6D]" aria-hidden="true" />
                      )}
                      1-Page Micro-Contract
                    </span>
                    <span className="rounded-full bg-[#FEF3C7] px-2.5 py-0.5 text-[11px] font-extrabold text-[#B45309]">
                      ₹{chatDetail.contract.price_inr.toLocaleString('en-IN')} •{' '}
                      {chatDetail.contract.deadline_hours}h
                    </span>
                  </div>

                  <p className="text-xs text-[#57534E]">
                    {chatDetail.contract.scope_summary}
                  </p>

                  <div className="grid grid-cols-2 gap-2 pt-1">
                    <div className="space-y-1.5">
                      {signatures.vendor && (
                        <div className="rounded-xl border border-[#A7F3D0] bg-[#FFFDF9] p-1.5 text-center">
                          <img
                            src={signatures.vendor}
                            alt="Vendor signature"
                            className="mx-auto h-10 object-contain"
                          />
                        </div>
                      )}
                      <button
                        type="button"
                        disabled={
                          chatDetail.contract.vendor_signed ||
                          signingParty === 'vendor' ||
                          senderRole !== 'vendor'
                        }
                        title={
                          senderRole !== 'vendor'
                            ? 'Switch to a Vendor account to sign as Vendor'
                            : undefined
                        }
                        onClick={() => setSignModalParty('vendor')}
                        className={`w-full rounded-full py-2 text-xs font-bold transition-colors disabled:opacity-50 ${
                          chatDetail.contract.vendor_signed
                            ? 'bg-[#10B981] text-white'
                            : 'border border-[#FECDD3] bg-[#FFF5F7] text-[#FF4D6D] hover:bg-[#FFE4E9] cursor-pointer'
                        }`}
                      >
                        {chatDetail.contract.vendor_signed
                          ? '✓ Vendor Signed'
                          : signingParty === 'vendor'
                            ? 'Signing…'
                            : 'Vendor Sign ✍'}
                      </button>
                    </div>

                    <div className="space-y-1.5">
                      {signatures.student && (
                        <div className="rounded-xl border border-[#A7F3D0] bg-[#FFFDF9] p-1.5 text-center">
                          <img
                            src={signatures.student}
                            alt="Student signature"
                            className="mx-auto h-10 object-contain"
                          />
                        </div>
                      )}
                      <button
                        type="button"
                        disabled={
                          chatDetail.contract.student_signed ||
                          signingParty === 'student' ||
                          senderRole !== 'student'
                        }
                        title={
                          senderRole !== 'student'
                            ? 'Switch to a Student account to sign as Student'
                            : undefined
                        }
                        onClick={() => setSignModalParty('student')}
                        className={`w-full rounded-full py-2 text-xs font-bold transition-colors disabled:opacity-50 ${
                          chatDetail.contract.student_signed
                            ? 'bg-[#10B981] text-white'
                            : 'bg-[#FF4D6D] text-white hover:bg-[#E11D48] cursor-pointer'
                        }`}
                      >
                        {chatDetail.contract.student_signed
                          ? '✓ Student Signed'
                          : signingParty === 'student'
                            ? 'Signing…'
                            : 'Student Sign ✍'}
                      </button>
                    </div>
                  </div>

                  {chatDetail.contract.status === 'locked' && (
                    <div className="flex items-center justify-between rounded-2xl bg-white/90 px-3 py-2 text-xs font-bold text-[#047857]">
                      <div className="flex items-center gap-2">
                        <LottieVisual preset="success" loop={false} className="h-8 w-8" />
                        <span>Gig Locked!</span>
                      </div>
                      <Link
                        to={`/shop/${chatDetail.shop_slug}`}
                        className="underline hover:text-[#1E1B18]"
                      >
                        Open Storefront →
                      </Link>
                    </div>
                  )}
                </section>
              )}

              <div ref={messagesEndRef} />
            </div>

            {/* Reply-to Banner + Pinned Chat Composer */}
            <div className="shrink-0 space-y-1.5">
              {replyingTo && (
                <div className="flex items-center justify-between gap-2 rounded-2xl border border-[#A7F3D0] bg-[#ECFDF5] px-3 py-1.5 text-[11px]">
                  <span className="truncate font-semibold text-[#047857]">
                    Replying to <strong>{replyingTo.sender_name}</strong>: “{replyingTo.preview}…”
                  </span>
                  <button
                    type="button"
                    onClick={() => setReplyingTo(null)}
                    className="font-extrabold text-[#57534E] hover:text-[#1E1B18] cursor-pointer"
                  >
                    ✕
                  </button>
                </div>
              )}

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void handleSendMessage();
                }}
                className="flex items-center gap-1.5 rounded-full border border-[#FFE4E9] bg-white p-1.5 shadow-sm"
              >
                <button
                  type="button"
                  onClick={() => {
                    setMessageInput((prev) =>
                      prev.toLowerCase().includes('@ai') ? prev : `@ai ${prev}`.trimStart()
                    );
                    inputRef.current?.focus();
                  }}
                  title="Tag AI Co-Founder"
                  className="shrink-0 rounded-full bg-[#ECFDF5] border border-[#A7F3D0] px-2.5 py-1.5 text-[11px] font-extrabold text-[#047857] hover:bg-[#D1FAE5] cursor-pointer"
                >
                  @AI
                </button>
                <label
                  title="Upload deliverable to Supabase bucket"
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#FFF5F7] text-[#FF4D6D] hover:bg-[#FFE4E9] cursor-pointer"
                >
                  <Paperclip className="h-4 w-4" aria-hidden="true" />
                  <input
                    type="file"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f && activeChatId) {
                        void api.uploadChatDeliverable(activeChatId, senderRole, f);
                        e.target.value = '';
                      }
                    }}
                  />
                </label>
                <input
                  ref={inputRef}
                  type="text"
                  value={messageInput}
                  onChange={(e) => setMessageInput(e.target.value)}
                  placeholder={`Message as ${senderRole}…`}
                  className="flex-1 rounded-full bg-transparent px-2 py-2 text-xs font-medium text-[#1E1B18] focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={sending || !messageInput.trim()}
                  aria-label="Send message"
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#FF4D6D] text-white hover:bg-[#E11D48] disabled:opacity-40 cursor-pointer"
                >
                  <Send className="h-4 w-4" aria-hidden="true" />
                </button>
              </form>
            </div>
          </>
        )}

        <Modal
          open={signModalParty !== null}
          onClose={() => setSignModalParty(null)}
          title={
            signModalParty === 'vendor'
              ? 'Vendor Digital Signature'
              : 'Student Digital Signature'
          }
        >
          {signModalParty && (
            <SignaturePad
              signerLabel={
                signModalParty === 'vendor'
                  ? chatDetail?.owner_name || 'Vendor'
                  : studentName
              }
              submitting={signingParty === signModalParty}
              onCancel={() => setSignModalParty(null)}
              onConfirm={(dataUrl) => void handleSign(signModalParty, dataUrl)}
            />
          )}
        </Modal>
      </div>
    );
  }

  // Works Overview: Vendor Posts / Active Chats / Bucket Tabs
  return (
    <div className="space-y-4 pb-4">
      <SeoHead
        title={
          isVendor
            ? 'My Shop Posts & Builder Chats | SkillSwap Street'
            : 'Current Works & Sprint Chats | SkillSwap Street'
        }
        description={
          isVendor
            ? 'View your posted shop requirements, active 3-slot builder chats, and e-signed AI Micro-Contracts.'
            : 'Manage active 3-slot vendor-student chats, saved Bucket shops, and e-signed AI Micro-Contracts.'
        }
        canonicalPath="/works"
      />

      <section className="flex items-center justify-between gap-2">
        <div>
          <h1 className="text-lg font-extrabold tracking-tight text-[#1E1B18]">
            {isVendor ? 'Vendor Works' : 'Current Works'}
          </h1>
          <p className="text-xs text-[#57534E]">
            {isVendor
              ? 'Your posted shops & 3-slot builder chats'
              : '3-slot sprint chats & saved bucket'}
          </p>
        </div>

        <div className="inline-flex rounded-full border border-[#FFE4E9] bg-[#FFF5F7] p-1">
          {isVendor ? (
            <>
              <button
                type="button"
                onClick={() => setTab('posts')}
                className={`rounded-full px-3 py-1 text-xs font-bold transition-colors cursor-pointer ${
                  tab === 'posts'
                    ? 'bg-[#10B981] text-white shadow-xs'
                    : 'text-[#57534E]'
                }`}
              >
                My Posts ({vendorPosts.length})
              </button>
              <button
                type="button"
                onClick={() => setTab('chats')}
                className={`rounded-full px-3 py-1 text-xs font-bold transition-colors cursor-pointer ${
                  tab === 'chats'
                    ? 'bg-[#FF4D6D] text-white shadow-xs'
                    : 'text-[#57534E]'
                }`}
              >
                Chats ({works?.active_chats.length ?? 0})
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={() => setTab('chats')}
                className={`rounded-full px-3 py-1 text-xs font-bold transition-colors cursor-pointer ${
                  tab === 'chats'
                    ? 'bg-[#FF4D6D] text-white shadow-xs'
                    : 'text-[#57534E]'
                }`}
              >
                Chats ({works?.active_chats.length ?? 0})
              </button>
              <button
                type="button"
                onClick={() => setTab('bucket')}
                className={`rounded-full px-3 py-1 text-xs font-bold transition-colors cursor-pointer ${
                  tab === 'bucket'
                    ? 'bg-[#F59E0B] text-white shadow-xs'
                    : 'text-[#57534E]'
                }`}
              >
                Bucket ({works?.bucket.length ?? 0})
              </button>
            </>
          )}
        </div>
      </section>

      {error && (
        <ErrorBanner
          message={error}
          onRetry={() => void loadWorks()}
          onDismiss={() => setError(null)}
        />
      )}

      {loading || !works ? (
        <WatermelonSeedPulse
          label={isVendor ? 'Loading your posted shops…' : 'Loading your active sprints…'}
        />
      ) : isVendor && tab === 'posts' ? (
        <div className="space-y-3">
          {vendorPosts.length === 0 ? (
            <div className="rounded-3xl border border-[#A7F3D0] bg-[#ECFDF5]/50 p-6 text-center space-y-2">
              <Store className="mx-auto h-6 w-6 text-[#10B981]" aria-hidden="true" />
              <p className="text-sm font-extrabold text-[#1E1B18]">
                No shop posts yet
              </p>
              <p className="text-xs text-[#57534E]">
                Post your shop photo and 30s voice note from your Profile to go live in Discover.
              </p>
              <Link
                to="/profile"
                className="inline-block rounded-full bg-[#FF4D6D] px-4 py-2 text-xs font-bold text-white"
              >
                Post a Shop →
              </Link>
            </div>
          ) : (
            vendorPosts.map((shop) => {
              const matchingChat = works.active_chats.find(
                (c) => c.shop_id === shop.id || c.shop_slug === shop.slug
              );
              return (
                <div
                  key={shop.id}
                  className="rounded-3xl border border-[#A7F3D0] bg-white p-3.5 shadow-sm space-y-3"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <img
                        src={shop.photo_url}
                        alt={shop.name}
                        width={52}
                        height={52}
                        className="h-13 w-13 shrink-0 rounded-2xl object-cover border border-[#A7F3D0]"
                      />
                      <div className="min-w-0">
                        <span className="text-[10px] font-bold uppercase text-[#10B981]">
                          {getCategoryLabel(shop.category)}
                        </span>
                        <h2 className="text-sm font-extrabold text-[#1E1B18] truncate">
                          {shop.name}
                        </h2>
                        <p className="text-[11px] text-[#57534E] flex items-center gap-1 truncate">
                          <MapPin className="h-3 w-3 text-[#FF4D6D] shrink-0" aria-hidden="true" />
                          <span>
                            {shop.location_area} • {shop.active_chat_count}/{shop.max_chat_slots} builder slots
                          </span>
                        </p>
                      </div>
                    </div>
                    <span className="shrink-0 rounded-full border border-[#A7F3D0] bg-[#ECFDF5] px-2.5 py-0.5 text-[10px] font-bold text-[#047857] capitalize">
                      {shop.status}
                    </span>
                  </div>

                  {shop.requirements_highlights.length > 0 && (
                    <div className="rounded-2xl bg-[#FFFDF9] border border-[#F5F5F4] px-3 py-2 space-y-1">
                      <span className="block text-[10px] font-bold uppercase tracking-wider text-[#57534E]">
                        Posted Requirements
                      </span>
                      <ul className="space-y-0.5 text-xs text-[#1E1B18]">
                        {shop.requirements_highlights.slice(0, 3).map((hl, idx) => (
                          <li key={`${shop.id}-hl-${idx}`} className="truncate">
                            • {hl}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {shop.menu_preview.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {shop.menu_preview.slice(0, 4).map((item, idx) => (
                        <span
                          key={`${shop.id}-menu-${idx}`}
                          className="rounded-full bg-[#FFF5F7] border border-[#FFE4E9] px-2.5 py-0.5 text-[10px] font-semibold text-[#1E1B18]"
                        >
                          {item.name} · ₹{item.price_inr}
                        </span>
                      ))}
                    </div>
                  )}

                  <div className="flex gap-2">
                    <Link
                      to={`/shop/${shop.slug}`}
                      className="flex flex-1 items-center justify-center gap-1 rounded-full bg-[#10B981] py-2 text-xs font-extrabold text-white hover:bg-[#059669]"
                    >
                      Open Storefront
                      <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                    </Link>
                    {matchingChat ? (
                      <button
                        type="button"
                        onClick={() => setSearchParams({ chat: matchingChat.chat_id })}
                        className="flex items-center justify-center gap-1 rounded-full bg-[#FF4D6D] px-3.5 py-2 text-xs font-extrabold text-white hover:bg-[#E11D48] cursor-pointer"
                      >
                        <MessageCircle className="h-3.5 w-3.5" aria-hidden="true" />
                        Builder Chat
                      </button>
                    ) : (
                      <Link
                        to="/profile"
                        className="flex items-center justify-center gap-1 rounded-full border border-[#FFE4E9] bg-[#FFF5F7] px-3.5 py-2 text-xs font-bold text-[#FF4D6D] hover:bg-[#FFE4E9]"
                      >
                        Post Another
                      </Link>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      ) : tab === 'chats' ? (
        <div className="space-y-3">
          {works.active_chats.length === 0 ? (
            <div className="rounded-3xl border border-[#FFE4E9] bg-[#FFF5F7] p-6 text-center space-y-2">
              <p className="text-sm font-extrabold text-[#1E1B18]">
                No active sprint chats yet
              </p>
              <p className="text-xs text-[#57534E]">
                Swipe right on a nearby shop in Discover to open a 3-slot chat!
              </p>
              <Link
                to="/"
                className="inline-block rounded-full bg-[#FF4D6D] px-4 py-2 text-xs font-bold text-white"
              >
                Go to Discover
              </Link>
            </div>
          ) : (
            works.active_chats.map((chat) => {
              const badge = getContractStatusBadge(chat.contract_status);
              return (
                <button
                  key={chat.chat_id}
                  type="button"
                  onClick={() => setSearchParams({ chat: chat.chat_id })}
                  className="w-full text-left rounded-3xl border border-[#FFE4E9] bg-white p-3.5 shadow-sm hover:border-[#FF4D6D] transition-all cursor-pointer space-y-2.5"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <img
                        src={chat.shop_photo_url}
                        alt={chat.shop_name}
                        width={52}
                        height={52}
                        className="h-13 w-13 rounded-2xl object-cover border border-[#FFE4E9]"
                      />
                      <div>
                        <h2 className="text-sm font-extrabold text-[#1E1B18]">
                          {chat.shop_name}
                        </h2>
                        <p className="text-[11px] text-[#57534E]">
                          {chat.owner_name} • {chat.distance_km.toFixed(1)} km
                        </p>
                      </div>
                    </div>
                    <span
                      className={`rounded-full border px-2.5 py-0.5 text-[10px] font-bold ${badge.classes}`}
                    >
                      {badge.label}
                    </span>
                  </div>

                  {/* Candidate Trust Pills */}
                  <div className="flex flex-wrap items-center gap-1.5">
                    {chat.candidates.map((cand) => (
                      <span
                        key={cand.github_handle}
                        className="inline-flex items-center gap-1 rounded-full bg-[#ECFDF5] px-2 py-0.5 text-[10px] font-bold text-[#047857]"
                      >
                        @{cand.github_handle} • {cand.shipped_count} shipped
                      </span>
                    ))}
                    <span className="text-[10px] font-semibold text-[#57534E]">
                      ({chat.candidate_count}/{chat.max_candidates} slots)
                    </span>
                  </div>

                  <p className="line-clamp-1 rounded-2xl bg-[#FFF5F7] px-3 py-1.5 text-xs text-[#57534E]">
                    {chat.last_message}
                  </p>
                </button>
              );
            })
          )}
        </div>
      ) : (
        /* Bucket Tab */
        <div className="space-y-3">
          {works.bucket.length === 0 ? (
            <div className="rounded-3xl border border-[#FDE68A] bg-[#FEF3C7]/40 p-6 text-center space-y-2">
              <Bookmark className="mx-auto h-6 w-6 text-[#F59E0B]" aria-hidden="true" />
              <p className="text-sm font-extrabold text-[#1E1B18]">
                Your Bucket is empty
              </p>
              <p className="text-xs text-[#57534E]">
                Swipe down on any shop in Discover to save it here for later.
              </p>
            </div>
          ) : (
            works.bucket.map((shop) => (
              <div
                key={shop.id}
                className="flex items-center justify-between gap-3 rounded-3xl border border-[#FDE68A] bg-white p-3.5 shadow-xs"
              >
                <div className="flex items-center gap-3">
                  <img
                    src={shop.photo_url}
                    alt={shop.name}
                    width={48}
                    height={48}
                    className="h-12 w-12 rounded-2xl object-cover"
                  />
                  <div>
                    <h2 className="text-sm font-extrabold text-[#1E1B18]">
                      {shop.name}
                    </h2>
                    <p className="text-[11px] text-[#57534E]">
                      {shop.location_area} • {shop.distance_km.toFixed(1)} km
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => void handleStartChatFromBucket(shop.id)}
                  className="inline-flex items-center gap-1 rounded-full bg-[#FF4D6D] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#E11D48] cursor-pointer"
                >
                  <MessageCircle className="h-3.5 w-3.5" aria-hidden="true" />
                  Chat
                </button>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
}
