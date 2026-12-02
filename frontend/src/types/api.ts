export type LanguageCode = 'kn' | 'hi' | 'mr' | 'en';

export type ShopCategory =
  | 'food_stall'
  | 'kirana'
  | 'tailor'
  | 'bakery'
  | 'pharmacy'
  | 'hardware';

export type ShopStatus = 'scaffolded' | 'claimed' | 'live';

export type RadiusTierKm = 2 | 5 | 10;

export type SwipeAction = 'right' | 'left' | 'down' | 'undo';

export type PaymentMethod = 'upi' | 'cash';

export type ChatSenderRole = 'vendor' | 'student' | 'ai_cofounder';

export type ContractStatus =
  | 'none'
  | 'questioning'
  | 'drafted'
  | 'signed_partial'
  | 'locked';

export interface ApiErrorPayload {
  detail: string;
  code: string;
}

export interface HealthResponse {
  status: string;
  database?: string;
  ai_key_pools?: {
    voice_keys_ready: number;
    contract_keys_ready: number;
  };
}

export interface MenuItem {
  id: string;
  shop_id: string;
  name: string;
  local_name: string;
  price_inr: number;
  category: string;
  in_stock: boolean;
  is_popular: boolean;
}

export interface FeedShop {
  id: string;
  slug: string;
  name: string;
  category: ShopCategory | string;
  owner_name: string;
  whatsapp_number: string;
  upi_id: string;
  language: LanguageCode;
  location_area: string;
  distance_km: number;
  radius_tier_km: RadiusTierKm;
  lat: number;
  lng: number;
  timings: string;
  photo_url: string;
  voice_note_duration_sec: number;
  voice_transcript: string;
  requirements_md: string;
  requirements_highlights: string[];
  menu_preview: Array<{
    name: string;
    price_inr: number;
  }>;
  status: ShopStatus;
  is_bucketed: boolean;
  active_chat_count: number;
  max_chat_slots: number;
  created_at: string;
}

export interface FeedResponse {
  radius_km: RadiusTierKm;
  expanded_from_km?: RadiusTierKm | null;
  total_available: number;
  shops: FeedShop[];
}

export interface IntakeScaffoldRequest {
  shop_name: string;
  category: ShopCategory | string;
  owner_name: string;
  whatsapp_number: string;
  upi_id: string;
  language: LanguageCode;
  location_area: string;
  lat: number;
  lng: number;
  photo_hint: string;
  brochure_hint?: string;
  voice_transcript: string;
  voice_duration_sec?: number;
}

export interface IntakeScaffoldResponse {
  shop: FeedShop;
  menu_items: MenuItem[];
  requirements_md: string;
  chat_slots_opened: number;
}

export interface SwipeRequest {
  action: SwipeAction;
  github_handle: string;
  student_name: string;
}

export interface SwipeResponse {
  shop_id: string;
  action: SwipeAction;
  chat_id?: string | null;
  bucket_count: number;
  message: string;
}

export interface CandidatePreview {
  github_handle: string;
  student_name: string;
  distance_km: number;
  shipped_count: number;
  avatar_initials: string;
  is_me?: boolean;
}

export interface ChatThreadSummary {
  chat_id: string;
  shop_id: string;
  shop_name: string;
  shop_slug: string;
  shop_photo_url: string;
  owner_name: string;
  location_area: string;
  distance_km: number;
  requirements_highlights: string[];
  candidate_count: number;
  max_candidates: number;
  candidates: CandidatePreview[];
  last_message: string;
  last_message_at: string;
  contract_status: ContractStatus;
  unread_count: number;
}

export interface AwardedContract {
  id: string;
  chat_id: string;
  shop_id: string;
  shop_name: string;
  shop_slug: string;
  student_github: string;
  price_inr: number;
  deadline_hours: number;
  signed_at: string;
}

export interface WorksResponse {
  active_chats: ChatThreadSummary[];
  bucket: FeedShop[];
  awarded_contracts: AwardedContract[];
}

export interface ChatMessage {
  id: string;
  sender_role: ChatSenderRole;
  sender_name: string;
  content: string;
  created_at: string;
  missing_fields?: string[];
}

export interface MicroContract {
  id: string;
  chat_id: string;
  shop_name: string;
  student_github: string;
  student_name: string;
  scope_summary: string;
  deliverables: string[];
  price_inr: number;
  deadline_hours: number;
  vendor_signed: boolean;
  student_signed: boolean;
  status: 'draft' | 'locked';
  signed_at?: string | null;
}

export interface ChatDetailResponse {
  chat_id: string;
  shop_id: string;
  shop_name: string;
  shop_slug: string;
  owner_name: string;
  location_area: string;
  requirements_md: string;
  candidates: CandidatePreview[];
  messages: ChatMessage[];
  contract: MicroContract | null;
}

export interface SendChatMessageRequest {
  sender_role: 'vendor' | 'student';
  sender_name: string;
  content: string;
  reply_to_ai?: boolean;
}

export interface InitiateContractRequest {
  price_inr?: number;
  deadline_hours?: number;
}

export interface InitiateContractResponse {
  status: 'needs_info' | 'drafted';
  ai_message: ChatMessage;
  contract: MicroContract | null;
}

export interface SignContractRequest {
  party: 'vendor' | 'student';
}

export interface SignContractResponse {
  contract: MicroContract;
  locked: boolean;
  closed_competing_chats: number;
}

export interface ProfileBadge {
  id: string;
  title: string;
  subtitle: string;
  icon: 'watermelon' | 'zap' | 'mic' | 'award';
  earned_at: string;
}

export interface ShippedShopEndorsement {
  shop_id: string;
  shop_slug: string;
  shop_name: string;
  location_area: string;
  category: string;
  shipped_at: string;
  badge_hash: string;
}

export interface StudentProfileResponse {
  github_handle: string;
  name: string;
  college: string;
  location_area: string;
  bio: string;
  avatar_initials: string;
  stats: {
    shipped_shops: number;
    active_chats: number;
    streak_days: number;
    total_commits: number;
  };
  badges: ProfileBadge[];
  shipped_shops: ShippedShopEndorsement[];
}

export interface ShopEndorsement {
  github_handle: string;
  student_name: string;
  shipped_at: string;
  badge_hash: string;
}

export interface ShopDetailResponse {
  shop: FeedShop;
  menu_items: MenuItem[];
  endorsement: ShopEndorsement | null;
  whatsapp_url: string;
  upi_url: string;
}

export interface VoiceUpdateRequest {
  voice_command: string;
  language: LanguageCode;
}

export interface VoiceUpdateResponse {
  shop_id: string;
  parsed_action: string;
  updated_items: MenuItem[];
  message: string;
}

export interface OrderItemInput {
  menu_item_id: string;
  quantity: number;
}

export interface CreateOrderRequest {
  customer_name: string;
  customer_phone: string;
  items: OrderItemInput[];
  payment_method: PaymentMethod;
  notes?: string;
}

export interface CreateOrderResponse {
  order_id: string;
  shop_id: string;
  total_inr: number;
  whatsapp_url: string;
  upi_url: string;
  status: string;
}

export interface AuthUser {
  id: string;
  name: string;
  role: 'student' | 'vendor';
  provider: 'google' | 'phone';
  github_handle: string;
  email?: string | null;
  phone?: string | null;
  college: string;
  avatar_url?: string | null;
  avatar_initials: string;
  business_name?: string | null;
  business_address?: string | null;
  shop_slug?: string | null;
}

export interface AuthLoginRequest {
  role: 'student' | 'vendor';
  provider: 'google' | 'phone';
  name: string;
  github_handle?: string;
  email?: string;
  phone?: string;
  otp_code?: string;
  college?: string;
  avatar_url?: string;
  avatar_initials?: string;
  business_name?: string;
  business_address?: string;
  shop_slug?: string;
}

export interface AuthSessionResponse {
  user: AuthUser;
  expires_at: string;
  session_token?: string | null;
}

export interface LogoutResponse {
  status: string;
  message: string;
}
