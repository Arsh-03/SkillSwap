import type {
  ApiErrorPayload,
  AuthLoginRequest,
  AuthSessionResponse,
  AuthUser,
  AwardedContract,
  ChatDetailResponse,
  ChatMessage,
  ChatSenderRole,
  ChatThreadSummary,
  ContractStatus,
  CreateOrderRequest,
  CreateOrderResponse,
  FeedResponse,
  FeedShop,
  HealthResponse,
  InitiateContractRequest,
  InitiateContractResponse,
  IntakeScaffoldRequest,
  IntakeScaffoldResponse,
  LanguageCode,
  LogoutResponse,
  MenuItem,
  MicroContract,
  ProfileBadge,
  RadiusTierKm,
  SendChatMessageRequest,
  ShopDetailResponse,
  ShopStatus,
  SignContractRequest,
  SignContractResponse,
  StudentProfileResponse,
  SwipeRequest,
  SwipeResponse,
  VoiceUpdateRequest,
  VoiceUpdateResponse,
  WorksResponse,
} from '../types/api';
import { mockEngine } from './mockData';

const HOSTED_API_URL = 'https://skillswap-street-api.onrender.com';

function resolveApiBaseUrl(): string {
  const configured =
    (import.meta.env.VITE_API_URL as string | undefined)?.replace(/\/+$/, '') ||
    HOSTED_API_URL;
  if (typeof window === 'undefined') return configured;
  const { hostname } = window.location;
  if (hostname.startsWith('10.') || hostname.startsWith('192.168.')) {
    return '';
  }
  return configured;
}

export const API_BASE_URL: string = resolveApiBaseUrl();

export const USE_MOCKS: boolean =
  import.meta.env.VITE_USE_MOCKS === 'true';

export class ApiError extends Error {
  public readonly status: number;
  public readonly code: string;

  constructor(message: string, status: number, code = 'API_ERROR') {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
  }
}

type UnauthorizedHandler = (status: number, code: string) => void;
let unauthorizedHandler: UnauthorizedHandler | null = null;

export function setUnauthorizedHandler(handler: UnauthorizedHandler | null): void {
  unauthorizedHandler = handler;
}

interface RequestOptions extends RequestInit {
  skipAuthRedirect?: boolean;
}

const SESSION_TOKEN_KEY = 'skillswap_session_token';

export function getStoredSessionToken(): string | null {
  try {
    return localStorage.getItem(SESSION_TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setStoredSessionToken(token: string | null): void {
  try {
    if (token) {
      localStorage.setItem(SESSION_TOKEN_KEY, token);
    } else {
      localStorage.removeItem(SESSION_TOKEN_KEY);
    }
  } catch {
    // Ignore storage error
  }
}

async function requestJson<T>(
  path: string,
  options: RequestOptions = {}
): Promise<T> {
  const { skipAuthRedirect = false, headers, ...rest } = options;
  const token = getStoredSessionToken();
  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...rest,
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(headers ?? {}),
    },
  });

  if (!response.ok) {
    let payload: ApiErrorPayload = {
      detail: `Request failed with status ${response.status}`,
      code: 'HTTP_ERROR',
    };
    try {
      const parsed = (await response.json()) as Partial<ApiErrorPayload>;
      if (parsed.detail) {
        payload = {
          detail: parsed.detail,
          code: parsed.code ?? 'HTTP_ERROR',
        };
      }
    } catch {
      // Ignore non-JSON error body
    }
    if (!skipAuthRedirect && (response.status === 401 || response.status === 403)) {
      unauthorizedHandler?.(response.status, payload.code);
    }
    throw new ApiError(payload.detail, response.status, payload.code);
  }

  return (await response.json()) as T;
}

function mockDelay<T>(value: T, ms = 180): Promise<T> {
  return new Promise((resolve) => {
    setTimeout(() => resolve(value), ms);
  });
}

// --- Backend-to-Frontend Payload Adapters ---

interface BackendMenuItem {
  id: string;
  shop_id: string;
  name: string;
  local_name: string;
  price_inr: number;
  category: string;
  in_stock: boolean;
  is_popular: boolean;
}

interface BackendShop {
  id: string;
  slug: string;
  name: string;
  category: string;
  owner_name: string;
  whatsapp_number: string;
  upi_id: string;
  language: string;
  location_area: string;
  distance_km: number;
  latitude?: number;
  longitude?: number;
  lat?: number;
  lng?: number;
  timings: string;
  voice_transcript: string;
  requirements_md?: string;
  photo_url?: string;
  radius_km_stage?: number;
  status: string;
  created_at: string;
  menu_items?: BackendMenuItem[];
  active_chat_count?: number;
  max_chats?: number;
  is_bucketed?: boolean;
}

interface BackendChatThread {
  id: string;
  shop_id: string;
  shop_name?: string | null;
  shop_slug?: string | null;
  shop_category?: string | null;
  shop_owner_name?: string | null;
  student_name: string;
  student_github: string;
  student_college: string;
  student_distance_km: number;
  student_shipped_count: number;
  status: string;
  contract_status: string;
  contract_md?: string | null;
  agreed_price_inr?: number | null;
  agreed_deadline?: string | null;
  vendor_signed: boolean;
  student_signed: boolean;
  created_at: string;
  last_message?: string | null;
}

interface BackendChatMessage {
  id: string;
  chat_id: string;
  sender_role: string;
  content: string;
  created_at: string;
}

const FALLBACK_PHOTOS: Record<string, string> = {
  food_stall:
    'https://images.unsplash.com/photo-1589301760014-d929f3979dbc?auto=format&fit=crop&w=800&q=80',
  chai_tapri:
    'https://images.unsplash.com/photo-1561336313-0bd5e0b27ec8?auto=format&fit=crop&w=800&q=80',
  tailor:
    'https://images.unsplash.com/photo-1556905055-8f358a7a47b2?auto=format&fit=crop&w=800&q=80',
  stationery:
    'https://images.unsplash.com/photo-1456735190827-d1262f71b8a3?auto=format&fit=crop&w=800&q=80',
};

const DEFAULT_PHOTO =
  'https://images.unsplash.com/photo-1555396273-367ea4eb4db5?auto=format&fit=crop&w=800&q=80';

const menuCache = new Map<string, MenuItem>();

function extractHighlights(md?: string, timings?: string): string[] {
  if (md) {
    const bullets = md
      .split('\n')
      .map((line) => line.trim())
      .filter((line) => line.startsWith('- ') || line.startsWith('* '))
      .map((line) => line.replace(/^[-*]\s+/, '').replace(/\*\*/g, '').trim())
      .filter(Boolean);
    if (bullets.length > 0) {
      return bullets.slice(0, 3);
    }
  }
  return [
    timings ? `Open ${timings}` : 'Mobile menu & UPI QR',
    'WhatsApp direct ordering',
    'Printable counter QR poster',
  ];
}

function mapShopStatus(rawStatus: string): ShopStatus {
  if (rawStatus === 'live') return 'live';
  if (rawStatus === 'sprint_active' || rawStatus === 'claimed') return 'claimed';
  return 'scaffolded';
}

function mapContractStatus(
  rawStatus: string,
  vendorSigned: boolean,
  studentSigned: boolean
): ContractStatus {
  if (rawStatus === 'signed' || (vendorSigned && studentSigned)) return 'locked';
  if (rawStatus === 'drafted' && (vendorSigned || studentSigned)) {
    return 'signed_partial';
  }
  if (rawStatus === 'drafted') return 'drafted';
  if (rawStatus === 'gathering_info') return 'questioning';
  return 'none';
}

function adaptFeedShop(raw: BackendShop): FeedShop {
  const menuItems = raw.menu_items ?? [];
  for (const item of menuItems) {
    menuCache.set(item.id, item);
  }
  const tier = raw.radius_km_stage === 10 ? 10 : raw.radius_km_stage === 5 ? 5 : 2;
  return {
    id: raw.id,
    slug: raw.slug,
    name: raw.name,
    category: raw.category,
    owner_name: raw.owner_name,
    whatsapp_number: raw.whatsapp_number,
    upi_id: raw.upi_id,
    language: (raw.language as LanguageCode) || 'kn',
    location_area: raw.location_area,
    distance_km: raw.distance_km ?? 0.4,
    radius_tier_km: tier,
    lat: raw.latitude ?? raw.lat ?? 15.815,
    lng: raw.longitude ?? raw.lng ?? 74.488,
    timings: raw.timings,
    photo_url: raw.photo_url || FALLBACK_PHOTOS[raw.category] || DEFAULT_PHOTO,
    voice_note_duration_sec: 28,
    voice_transcript: raw.voice_transcript,
    requirements_md:
      raw.requirements_md ||
      `# ${raw.name}\n\n- Hours: ${raw.timings}\n- Location: ${raw.location_area}`,
    requirements_highlights: extractHighlights(raw.requirements_md, raw.timings),
    menu_preview: menuItems.slice(0, 4).map((m) => ({
      name: m.name,
      price_inr: m.price_inr,
    })),
    status: mapShopStatus(raw.status),
    is_bucketed: Boolean(raw.is_bucketed),
    active_chat_count: raw.active_chat_count ?? 0,
    max_chat_slots: raw.max_chats ?? 3,
    created_at: raw.created_at,
  };
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/);
  return parts
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('') || 'ST';
}

function adaptChatSummary(raw: BackendChatThread): ChatThreadSummary {
  const slug = raw.shop_slug || 'shop';
  return {
    chat_id: raw.id,
    shop_id: raw.shop_id,
    shop_name: raw.shop_name || 'Neighborhood Shop',
    shop_slug: slug,
    shop_photo_url:
      FALLBACK_PHOTOS[raw.shop_category || 'food_stall'] || DEFAULT_PHOTO,
    owner_name: raw.shop_owner_name || 'Shop Owner',
    location_area: 'Near KLS GIT, Belagavi',
    distance_km: raw.student_distance_km ?? 0.6,
    requirements_highlights: [
      'Mobile menu + local language',
      'WhatsApp order & UPI QR',
    ],
    candidate_count: 1,
    max_candidates: 3,
    candidates: [
      {
        github_handle: raw.student_github,
        student_name: raw.student_name,
        distance_km: raw.student_distance_km,
        shipped_count: raw.student_shipped_count,
        avatar_initials: getInitials(raw.student_name),
        is_me: raw.student_github === 'maazkole',
      },
    ],
    last_message: raw.last_message || 'Tap to start chatting & draft contract',
    last_message_at: raw.created_at,
    contract_status: mapContractStatus(
      raw.contract_status,
      raw.vendor_signed,
      raw.student_signed
    ),
    unread_count: 0,
  };
}

function adaptAwardedContract(raw: BackendChatThread): AwardedContract {
  const deadlineHours =
    raw.agreed_deadline && raw.agreed_deadline.includes('24') ? 24 : 48;
  return {
    id: raw.id,
    chat_id: raw.id,
    shop_id: raw.shop_id,
    shop_name: raw.shop_name || 'Neighborhood Shop',
    shop_slug: raw.shop_slug || 'shop',
    student_github: raw.student_github,
    price_inr: raw.agreed_price_inr ?? 500,
    deadline_hours: deadlineHours,
    signed_at: raw.created_at,
  };
}

function adaptChatMessage(
  raw: BackendChatMessage,
  ownerName = 'Shop Owner',
  studentName = 'Student'
): ChatMessage {
  const role = raw.sender_role as ChatSenderRole;
  const sender_name =
    role === 'ai_cofounder'
      ? 'AI Co-Founder'
      : role === 'vendor'
      ? ownerName
      : studentName;
  return {
    id: raw.id,
    sender_role: role,
    sender_name,
    content: raw.content,
    created_at: raw.created_at,
  };
}

function adaptMicroContract(
  chat: BackendChatThread,
  shop?: BackendShop
): MicroContract | null {
  if (
    chat.contract_status === 'none' ||
    chat.contract_status === 'gathering_info'
  ) {
    return null;
  }
  const deadlineHours =
    chat.agreed_deadline && chat.agreed_deadline.includes('24') ? 24 : 48;
  const locked =
    chat.contract_status === 'signed' ||
    (chat.vendor_signed && chat.student_signed);
  return {
    id: `contract-${chat.id.slice(0, 8)}`,
    chat_id: chat.id,
    shop_name: shop?.name || chat.shop_name || 'Neighborhood Shop',
    student_github: chat.student_github,
    student_name: chat.student_name,
    scope_summary:
      'Mobile storefront, WhatsApp ordering, UPI QR & printable counter poster',
    deliverables: [
      'Mobile menu in local language',
      'WhatsApp + UPI checkout',
      'Printable counter QR poster',
    ],
    price_inr: chat.agreed_price_inr ?? 500,
    deadline_hours: deadlineHours,
    vendor_signed: chat.vendor_signed,
    student_signed: chat.student_signed,
    status: locked ? 'locked' : 'draft',
    signed_at: locked ? chat.created_at : null,
  };
}

export function clearClientCaches(): void {
  menuCache.clear();
}

export const api = {
  async login(payload: AuthLoginRequest): Promise<AuthSessionResponse> {
    if (USE_MOCKS) {
      return mockDelay(
        {
          user: {
            id: `mock-${Date.now()}`,
            name: payload.name,
            role: payload.role,
            provider: payload.provider,
            github_handle: payload.github_handle || 'maazkole',
            email: payload.email ?? null,
            phone: payload.phone ?? null,
            college: payload.college || 'KLS Gogte Institute of Technology, Belagavi',
            avatar_url: payload.avatar_url ?? null,
            avatar_initials: payload.avatar_initials || 'SS',
            business_name: payload.business_name ?? null,
            business_address: payload.business_address ?? null,
            shop_slug: payload.shop_slug ?? null,
          },
          expires_at: new Date(Date.now() + 7 * 24 * 3600 * 1000).toISOString(),
        },
        120
      );
    }
    const res = await requestJson<AuthSessionResponse>('/api/v1/auth/login', {
      method: 'POST',
      body: JSON.stringify(payload),
      skipAuthRedirect: true,
    });
    if (res.session_token) {
      setStoredSessionToken(res.session_token);
    }
    return res;
  },

  async getMe(signal?: AbortSignal): Promise<AuthUser> {
    if (USE_MOCKS) {
      throw new ApiError('No mock session', 401, 'AUTH_REQUIRED');
    }
    return requestJson<AuthUser>('/api/v1/auth/me', {
      method: 'GET',
      signal,
      skipAuthRedirect: true,
    });
  },

  async logout(): Promise<LogoutResponse> {
    if (USE_MOCKS) {
      setStoredSessionToken(null);
      return mockDelay({ status: 'logged_out', message: 'Signed out.' }, 80);
    }
    try {
      return await requestJson<LogoutResponse>('/api/v1/auth/logout', {
        method: 'POST',
        skipAuthRedirect: true,
      });
    } finally {
      setStoredSessionToken(null);
    }
  },

  async checkHealth(signal?: AbortSignal): Promise<HealthResponse> {
    if (USE_MOCKS) {
      return mockDelay(
        {
          status: 'ok',
          database: 'mock',
          ai_key_pools: { voice_keys_ready: 3, contract_keys_ready: 3 },
        },
        80
      );
    }
    return requestJson<HealthResponse>('/health', { method: 'GET', signal });
  },

  async getFeed(
    radiusKm: RadiusTierKm = 2,
    githubHandle = 'maazkole',
    signal?: AbortSignal
  ): Promise<FeedResponse> {
    if (USE_MOCKS) {
      return mockDelay(mockEngine.getFeed(radiusKm), 220);
    }
    const qs = new URLSearchParams({
      radius_km: String(radiusKm),
      github_handle: githubHandle,
    });
    const raw = await requestJson<{
      current_radius_km: number;
      items: BackendShop[];
      total_available: number;
    }>(`/api/v1/feed?${qs.toString()}`, { method: 'GET', signal });

    const tier =
      raw.current_radius_km === 10 ? 10 : raw.current_radius_km === 5 ? 5 : 2;
    return {
      radius_km: tier,
      total_available: raw.total_available ?? raw.items.length,
      shops: (raw.items ?? []).map(adaptFeedShop),
    };
  },

  async scaffoldShop(
    payload: IntakeScaffoldRequest
  ): Promise<IntakeScaffoldResponse> {
    if (USE_MOCKS) {
      return mockDelay(mockEngine.scaffoldShop(payload), 350);
    }
    const backendPayload = {
      shop_name: payload.shop_name,
      category: payload.category,
      owner_name: payload.owner_name,
      whatsapp_number: payload.whatsapp_number,
      upi_id: payload.upi_id,
      language: payload.language,
      location_area: payload.location_area,
      distance_km: 0.4,
      latitude: payload.lat,
      longitude: payload.lng,
      voice_transcript: payload.voice_transcript,
      menu_image_hint: payload.photo_hint,
      brochure_name: payload.brochure_hint ?? null,
    };
    const raw = await requestJson<{
      shop: BackendShop;
      menu_items: BackendMenuItem[];
    }>('/api/v1/intake/scaffold', {
      method: 'POST',
      body: JSON.stringify(backendPayload),
    });

    const adaptedShop = adaptFeedShop({
      ...raw.shop,
      menu_items: raw.menu_items,
    });
    return {
      shop: adaptedShop,
      menu_items: raw.menu_items,
      requirements_md: adaptedShop.requirements_md,
      chat_slots_opened: 3,
    };
  },

  async swipeShop(
    shopId: string,
    payload: SwipeRequest
  ): Promise<SwipeResponse> {
    if (USE_MOCKS) {
      return mockDelay(mockEngine.swipe(shopId, payload), 140);
    }
    const raw = await requestJson<{
      action: string;
      shop_id: string;
      chat_thread?: BackendChatThread | null;
      message: string;
    }>(`/api/v1/feed/${encodeURIComponent(shopId)}/swipe`, {
      method: 'POST',
      body: JSON.stringify({
        action: payload.action,
        student_github: payload.github_handle,
        student_name: payload.student_name,
      }),
    });

    return {
      shop_id: raw.shop_id,
      action: payload.action,
      chat_id: raw.chat_thread?.id ?? null,
      bucket_count: 0,
      message: raw.message,
    };
  },

  async getWorks(
    githubHandle = 'maazkole',
    signal?: AbortSignal
  ): Promise<WorksResponse> {
    if (USE_MOCKS) {
      return mockDelay(mockEngine.getWorks(), 180);
    }
    const raw = await requestJson<{
      active_chats: BackendChatThread[];
      bucketed_shops: BackendShop[];
      awarded_contracts: BackendChatThread[];
    }>(`/api/v1/works?student_github=${encodeURIComponent(githubHandle)}`, {
      method: 'GET',
      signal,
    });

    return {
      active_chats: (raw.active_chats ?? []).map(adaptChatSummary),
      bucket: (raw.bucketed_shops ?? []).map(adaptFeedShop),
      awarded_contracts: (raw.awarded_contracts ?? []).map(adaptAwardedContract),
    };
  },

  async getChatMessages(
    chatId: string,
    signal?: AbortSignal
  ): Promise<ChatDetailResponse> {
    if (USE_MOCKS) {
      const detail = mockEngine.getChatDetail(chatId);
      if (!detail) {
        throw new ApiError('Chat thread not found', 404, 'CHAT_NOT_FOUND');
      }
      return mockDelay(detail, 140);
    }
    const raw = await requestJson<{
      chat: BackendChatThread;
      shop: BackendShop;
      messages: BackendChatMessage[];
    }>(`/api/v1/chats/${encodeURIComponent(chatId)}/messages`, {
      method: 'GET',
      signal,
    });

    return {
      chat_id: raw.chat.id,
      shop_id: raw.shop.id,
      shop_name: raw.shop.name,
      shop_slug: raw.shop.slug,
      owner_name: raw.shop.owner_name,
      location_area: raw.shop.location_area,
      requirements_md: raw.shop.requirements_md || '',
      candidates: [
        {
          github_handle: raw.chat.student_github,
          student_name: raw.chat.student_name,
          distance_km: raw.chat.student_distance_km,
          shipped_count: raw.chat.student_shipped_count,
          avatar_initials: getInitials(raw.chat.student_name),
          is_me: raw.chat.student_github === 'maazkole',
        },
      ],
      messages: (raw.messages ?? []).map((m) =>
        adaptChatMessage(m, raw.shop.owner_name, raw.chat.student_name)
      ),
      contract: adaptMicroContract(raw.chat, raw.shop),
    };
  },

  async sendChatMessage(
    chatId: string,
    payload: SendChatMessageRequest
  ): Promise<ChatMessage> {
    if (USE_MOCKS) {
      return mockDelay(mockEngine.sendMessage(chatId, payload), 120);
    }
    const raw = await requestJson<BackendChatMessage>(
      `/api/v1/chats/${encodeURIComponent(chatId)}/messages`,
      {
        method: 'POST',
        body: JSON.stringify({
          sender_role: payload.sender_role,
          content: payload.content,
          reply_to_ai: Boolean(payload.reply_to_ai),
        }),
      }
    );
    return adaptChatMessage(raw, payload.sender_name, payload.sender_name);
  },

  async uploadChatDeliverable(
    chatId: string,
    senderRole: 'vendor' | 'student',
    file: File
  ): Promise<{ url: string; filename: string; message: ChatMessage }> {
    if (USE_MOCKS) {
      return mockDelay(
        {
          url: `/uploads/chats/${chatId}/${file.name}`,
          filename: file.name,
          message: mockEngine.sendMessage(chatId, {
            sender_role: senderRole,
            sender_name: senderRole,
            content: `📎 Uploaded deliverable: **${file.name}**`,
          }),
        },
        200
      );
    }
    const formData = new FormData();
    formData.append('sender_role', senderRole);
    formData.append('file', file);
    const resp = await fetch(
      `${API_BASE_URL}/api/v1/chats/${encodeURIComponent(chatId)}/deliverables`,
      {
        method: 'POST',
        credentials: 'include',
        body: formData,
      }
    );
    if (!resp.ok) {
      if (resp.status === 401 || resp.status === 403) {
        unauthorizedHandler?.(resp.status, 'HTTP_ERROR');
      }
      throw new ApiError('Deliverable upload failed', resp.status);
    }
    return (await resp.json()) as {
      url: string;
      filename: string;
      message: ChatMessage;
    };
  },

  async initiateContract(
    chatId: string,
    payload: InitiateContractRequest = {}
  ): Promise<InitiateContractResponse> {
    if (USE_MOCKS) {
      return mockDelay(mockEngine.initiateContract(chatId, payload), 300);
    }
    const raw = await requestJson<{
      chat: BackendChatThread;
      new_message: BackendChatMessage;
      missing_fields: string[];
    }>(`/api/v1/chats/${encodeURIComponent(chatId)}/contract/initiate`, {
      method: 'POST',
      body: JSON.stringify({}),
    });

    return {
      status: raw.missing_fields.length > 0 ? 'needs_info' : 'drafted',
      ai_message: {
        ...adaptChatMessage(raw.new_message),
        missing_fields: raw.missing_fields,
      },
      contract: adaptMicroContract(raw.chat),
    };
  },

  async signContract(
    chatId: string,
    payload: SignContractRequest
  ): Promise<SignContractResponse> {
    if (USE_MOCKS) {
      return mockDelay(mockEngine.signContract(chatId, payload), 200);
    }
    const raw = await requestJson<{
      chat: BackendChatThread;
      shop_status: string;
      competing_chats_closed: number;
    }>(`/api/v1/chats/${encodeURIComponent(chatId)}/contract/sign`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });

    const contract = adaptMicroContract(raw.chat) ?? {
      id: `contract-${raw.chat.id.slice(0, 8)}`,
      chat_id: raw.chat.id,
      shop_name: raw.chat.shop_name || 'Neighborhood Shop',
      student_github: raw.chat.student_github,
      student_name: raw.chat.student_name,
      scope_summary: 'Digital storefront & QR poster',
      deliverables: ['Mobile menu', 'WhatsApp + UPI', 'QR poster'],
      price_inr: raw.chat.agreed_price_inr ?? 500,
      deadline_hours: 48,
      vendor_signed: raw.chat.vendor_signed,
      student_signed: raw.chat.student_signed,
      status: 'locked',
      signed_at: raw.chat.created_at,
    };

    return {
      contract,
      locked: contract.status === 'locked',
      closed_competing_chats: raw.competing_chats_closed,
    };
  },

  async getProfile(
    githubHandle = 'maazkole',
    signal?: AbortSignal
  ): Promise<StudentProfileResponse> {
    if (USE_MOCKS) {
      return mockDelay(mockEngine.getProfile(githubHandle), 160);
    }
    const raw = await requestJson<{
      github_handle: string;
      name: string;
      college: string;
      shipped_count: number;
      active_gigs_count: number;
      contributions_last_year: number;
      badges: string[];
      shipped_shops: Array<{
        shop_id: string;
        shop_name: string;
        shop_slug: string;
        category: string;
        location_area: string;
        badge_hash?: string | null;
        completed_at?: string | null;
      }>;
    }>(`/api/v1/profile/${encodeURIComponent(githubHandle)}`, {
      method: 'GET',
      signal,
    });

    const icons: Array<ProfileBadge['icon']> = ['watermelon', 'zap', 'mic', 'award'];
    return {
      github_handle: raw.github_handle,
      name: raw.name,
      college: raw.college,
      location_area: 'Belagavi, Karnataka',
      bio: 'Building zero-cost, local-language digital storefronts for neighborhood micro-businesses in 48-hour sprints.',
      avatar_initials: getInitials(raw.name),
      stats: {
        shipped_shops: raw.shipped_count,
        active_chats: raw.active_gigs_count,
        streak_days: 14,
        total_commits: raw.contributions_last_year,
      },
      badges: (raw.badges ?? []).map((title, idx) => ({
        id: `badge-${idx}`,
        title,
        subtitle: 'Verified on SkillSwap Street',
        icon: icons[idx % icons.length],
        earned_at: new Date().toISOString(),
      })),
      shipped_shops: (raw.shipped_shops ?? []).map((s) => ({
        shop_id: s.shop_id,
        shop_slug: s.shop_slug,
        shop_name: s.shop_name,
        location_area: s.location_area,
        category: s.category,
        shipped_at: s.completed_at || new Date().toISOString(),
        badge_hash: s.badge_hash || 'gh-badge-verified',
      })),
    };
  },

  async getShopBySlug(
    slug: string,
    signal?: AbortSignal
  ): Promise<ShopDetailResponse> {
    if (USE_MOCKS) {
      const detail = mockEngine.getShopBySlug(slug);
      if (!detail) {
        throw new ApiError('Shop not found', 404, 'SHOP_NOT_FOUND');
      }
      return mockDelay(detail, 150);
    }
    const raw = await requestJson<{
      shop: BackendShop;
      menu_items: BackendMenuItem[];
      sprint?: {
        student_1_name?: string | null;
        student_1_github?: string | null;
        badge_hash?: string | null;
        completed_at?: string | null;
      } | null;
      whatsapp_url: string;
      upi_url: string;
    }>(`/api/v1/shops/${encodeURIComponent(slug)}`, {
      method: 'GET',
      signal,
    });

    for (const item of raw.menu_items ?? []) {
      menuCache.set(item.id, item);
    }

    return {
      shop: adaptFeedShop({ ...raw.shop, menu_items: raw.menu_items }),
      menu_items: raw.menu_items ?? [],
      endorsement: raw.sprint?.student_1_github
        ? {
            github_handle: raw.sprint.student_1_github,
            student_name: raw.sprint.student_1_name || raw.sprint.student_1_github,
            shipped_at: raw.sprint.completed_at || raw.shop.created_at,
            badge_hash: raw.sprint.badge_hash || 'gh-badge-verified',
          }
        : null,
      whatsapp_url: raw.whatsapp_url,
      upi_url: raw.upi_url,
    };
  },

  async applyVoiceUpdate(
    shopId: string,
    payload: VoiceUpdateRequest
  ): Promise<VoiceUpdateResponse> {
    if (USE_MOCKS) {
      return mockDelay(mockEngine.applyVoiceUpdate(shopId, payload), 250);
    }
    const raw = await requestJson<{
      updated_items: string[];
      menu_items: BackendMenuItem[];
    }>(`/api/v1/shops/${encodeURIComponent(shopId)}/voice-update`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });

    for (const item of raw.menu_items ?? []) {
      menuCache.set(item.id, item);
    }

    return {
      shop_id: shopId,
      parsed_action:
        raw.updated_items.length > 0
          ? `Updated: ${raw.updated_items.join(', ')}`
          : 'Menu synced',
      updated_items: raw.menu_items ?? [],
      message:
        raw.updated_items.length > 0
          ? `Updated ${raw.updated_items.join(', ')}`
          : 'No matching items updated',
    };
  },

  async placeOrder(
    shopId: string,
    payload: CreateOrderRequest
  ): Promise<CreateOrderResponse> {
    if (USE_MOCKS) {
      return mockDelay(mockEngine.placeOrder(shopId, payload), 220);
    }
    const items = payload.items.map((item) => {
      const cached = menuCache.get(item.menu_item_id);
      return {
        menu_item_id: item.menu_item_id,
        name: cached?.name || 'Menu Item',
        qty: item.quantity,
        price_inr: cached?.price_inr ?? 0,
      };
    });
    const raw = await requestJson<{
      order_id: string;
      total_inr: number;
      whatsapp_url: string;
      upi_url: string;
    }>(`/api/v1/shops/${encodeURIComponent(shopId)}/orders`, {
      method: 'POST',
      body: JSON.stringify({
        customer_name: payload.customer_name,
        customer_phone: payload.customer_phone,
        payment_method: payload.payment_method,
        items,
      }),
    });

    return {
      order_id: raw.order_id,
      shop_id: shopId,
      total_inr: raw.total_inr,
      whatsapp_url: raw.whatsapp_url,
      upi_url: raw.upi_url,
      status: 'pending',
    };
  },

  async transcribeVoice(params: {
    audio?: Blob | null;
    language: LanguageCode;
    shop_name?: string;
    owner_name?: string;
    draft_transcript?: string;
  }): Promise<{ transcript: string; source: string }> {
    if (USE_MOCKS) {
      return mockDelay(
        {
          transcript: params.draft_transcript?.trim() || '',
          source: 'mock',
        },
        150
      );
    }

    const form = new FormData();
    if (params.audio && params.audio.size > 0) {
      form.append('audio', params.audio, 'voice-note.webm');
    }
    form.append('language', params.language);
    form.append('shop_name', params.shop_name ?? '');
    form.append('owner_name', params.owner_name ?? '');
    form.append('draft_transcript', params.draft_transcript ?? '');

    const response = await fetch(`${API_BASE_URL}/api/v1/intake/transcribe`, {
      method: 'POST',
      body: form,
    });
    if (!response.ok) {
      throw new ApiError(
        `Transcription failed with status ${response.status}`,
        response.status,
        'TRANSCRIBE_ERROR'
      );
    }
    return (await response.json()) as { transcript: string; source: string };
  },
};
