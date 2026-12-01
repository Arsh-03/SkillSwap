import type {
  AwardedContract,
  ChatDetailResponse,
  ChatMessage,
  ChatThreadSummary,
  CreateOrderRequest,
  CreateOrderResponse,
  FeedResponse,
  FeedShop,
  InitiateContractRequest,
  InitiateContractResponse,
  IntakeScaffoldRequest,
  IntakeScaffoldResponse,
  MenuItem,
  MicroContract,
  RadiusTierKm,
  SendChatMessageRequest,
  ShopDetailResponse,
  SignContractRequest,
  SignContractResponse,
  StudentProfileResponse,
  SwipeRequest,
  SwipeResponse,
  VoiceUpdateRequest,
  VoiceUpdateResponse,
  WorksResponse,
} from '../types/api';

function makeShopArt(emoji: string, bgStart: string, bgEnd: string, label: string): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="720" height="480" viewBox="0 0 720 480">
    <defs>
      <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="${bgStart}"/>
        <stop offset="100%" stop-color="${bgEnd}"/>
      </linearGradient>
    </defs>
    <rect width="720" height="480" fill="url(#g)" rx="36"/>
    <circle cx="590" cy="95" r="110" fill="#FFFFFF" fill-opacity="0.16"/>
    <circle cx="110" cy="390" r="85" fill="#FFFFFF" fill-opacity="0.14"/>
    <text x="360" y="220" text-anchor="middle" font-size="112">${emoji}</text>
    <text x="360" y="315" text-anchor="middle" font-family="Plus Jakarta Sans, sans-serif" font-weight="800" font-size="30" fill="#1E1B18" opacity="0.86">${label}</text>
  </svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

const INITIAL_SHOPS: FeedShop[] = [
  {
    id: 'shop-1',
    slug: 'kaveri-benne-dosa-corner',
    name: 'Kaveri Benne Dosa Corner',
    category: 'food_stall',
    owner_name: 'Ramesh Kulkarni',
    whatsapp_number: '+919845011223',
    upi_id: 'kaveridosa@okaxis',
    language: 'kn',
    location_area: 'KLS GIT Gate, Udyambag',
    distance_km: 0.6,
    radius_tier_km: 2,
    lat: 15.8145,
    lng: 74.4879,
    timings: '7:00 AM – 11:30 AM, 4:30 PM – 9:30 PM',
    photo_url: makeShopArt('🥞', '#FFE4E9', '#D1FAE5', 'Benne Dosa • KLS GIT'),
    voice_note_duration_sec: 28,
    voice_transcript:
      'ನಮ್ಮಲ್ಲಿ ಬೆಣ್ಣೆ ದೋಸೆ 50 ರೂಪಾಯಿ, ಮಸಾಲೆ ದೋಸೆ 60 ರೂಪಾಯಿ, ಫಿಲ್ಟರ್ ಕಾಫಿ 20 ರೂಪಾಯಿ. ವಿದ್ಯಾರ್ಥಿಗಳಿಗೆ ಪಾರ್ಸೆಲ್ ರೆಡಿ ಇರುತ್ತೆ.',
    requirements_md:
      '# Kaveri Benne Dosa Corner\n- Mobile menu with 1-tap WhatsApp hostel parcel\n- UPI QR counter poster for morning rush\n- Voice stock toggle for evening Mysore Pak',
    requirements_highlights: [
      'Mobile menu + WhatsApp hostel parcel',
      'UPI QR counter poster for morning rush',
      'Voice stock toggle for evening snacks',
    ],
    menu_preview: [
      { name: 'Davangere Benne Dosa', price_inr: 50 },
      { name: 'Masala Benne Dosa', price_inr: 60 },
      { name: 'Filter Coffee', price_inr: 20 },
    ],
    status: 'scaffolded',
    is_bucketed: false,
    active_chat_count: 2,
    max_chat_slots: 3,
    created_at: '2026-12-01T08:00:00Z',
  },
  {
    id: 'shop-2',
    slug: 'mahalaxmi-fresh-bakery',
    name: 'Mahalaxmi Fresh Bakery',
    category: 'bakery',
    owner_name: 'Sunita Patil',
    whatsapp_number: '+919886022334',
    upi_id: 'mahalaxmibakery@ybl',
    language: 'mr',
    location_area: 'Tilakwadi 1st Gate',
    distance_km: 1.4,
    radius_tier_km: 2,
    lat: 15.8392,
    lng: 74.5041,
    timings: '8:00 AM – 10:00 PM',
    photo_url: makeShopArt('🥐', '#FEF3C7', '#FFE4E9', 'Fresh Puffs & Cakes • Tilakwadi'),
    voice_note_duration_sec: 24,
    voice_transcript:
      'आमच्याकडे गरमागरम व्हेज पफ २५ रुपये, बटर खारी ४० रुपये आणि फ्रेश पाइनॅपल केक ३५० रुपये.',
    requirements_md:
      '# Mahalaxmi Fresh Bakery\n- Pre-order birthday cakes via WhatsApp\n- Daily hot-puff batch alert\n- UPI QR checkout',
    requirements_highlights: [
      'Pre-order birthday cakes via WhatsApp',
      'Daily hot-puff batch alert',
      'UPI QR counter checkout',
    ],
    menu_preview: [
      { name: 'Hot Veg Puff', price_inr: 25 },
      { name: 'Butter Khari (200g)', price_inr: 40 },
      { name: 'Pineapple Cake (500g)', price_inr: 350 },
    ],
    status: 'live',
    is_bucketed: false,
    active_chat_count: 1,
    max_chat_slots: 3,
    created_at: '2026-12-01T09:15:00Z',
  },
  {
    id: 'shop-3',
    slug: 'rpd-campus-chai-adda',
    name: 'RPD Campus Chai & Bun',
    category: 'food_stall',
    owner_name: 'Imran Nadaf',
    whatsapp_number: '+919740033445',
    upi_id: 'imranchai@okicici',
    language: 'hi',
    location_area: 'RPD College Road',
    distance_km: 3.1,
    radius_tier_km: 5,
    lat: 15.8316,
    lng: 74.5067,
    timings: '6:30 AM – 10:30 PM',
    photo_url: makeShopArt('☕', '#ECFDF5', '#FEF3C7', 'Irani Chai & Bun • RPD'),
    voice_note_duration_sec: 19,
    voice_transcript:
      'ईरानी चाय 15 रुपये, बन मस्का 30 रुपये, और शाम को समोसा प्लेट 25 रुपये। कॉलेज के बच्चों के लिए जल्दी डिलीवरी।',
    requirements_highlights: [
      'Group chai order link for study groups',
      'Evening samosa stock toggle',
      'Zero-commission UPI deep link',
    ],
    requirements_md:
      '# RPD Campus Chai & Bun\n- Group chai order link for study groups\n- Evening samosa stock toggle\n- Zero-commission UPI deep link',
    menu_preview: [
      { name: 'Irani Chai', price_inr: 15 },
      { name: 'Bun Maska', price_inr: 30 },
      { name: 'Punjabi Samosa (2 pcs)', price_inr: 25 },
    ],
    status: 'scaffolded',
    is_bucketed: true,
    active_chat_count: 1,
    max_chat_slots: 3,
    created_at: '2026-12-01T10:00:00Z',
  },
  {
    id: 'shop-4',
    slug: 'shree-ganesh-kirana-mart',
    name: 'Shree Ganesh Kirana Mart',
    category: 'kirana',
    owner_name: 'Prakash Desai',
    whatsapp_number: '+919900144556',
    upi_id: 'ganeshkirana@sbi',
    language: 'kn',
    location_area: 'Hindwadi Cross',
    distance_km: 4.4,
    radius_tier_km: 5,
    lat: 15.8442,
    lng: 74.4955,
    timings: '7:30 AM – 9:30 PM',
    photo_url: makeShopArt('🧺', '#D1FAE5', '#FFF5F7', 'Hostel Essentials • Hindwadi'),
    voice_note_duration_sec: 22,
    voice_transcript:
      'ಮ್ಯಾಗಿ ಪ್ಯಾಕ್, ಬಿಸ್ಕೆಟ್, ಹಾಲು ಮತ್ತು ಹಾಸ್ಟೆಲ್ ಸಾಮಾನುಗಳು ವಾಟ್ಸಾಪ್ ಆರ್ಡರ್ ಮೇಲೆ ಸಿಗುತ್ತವೆ.',
    requirements_highlights: [
      'Hostel snack & dairy quick-reorder list',
      'Voice price update for daily veggies',
      'WhatsApp pickup slot confirmation',
    ],
    requirements_md:
      '# Shree Ganesh Kirana Mart\n- Hostel snack & dairy quick-reorder list\n- Voice price update for daily veggies\n- WhatsApp pickup slot confirmation',
    menu_preview: [
      { name: 'Nandini Milk (500ml)', price_inr: 24 },
      { name: 'Masala Noodles Pack', price_inr: 14 },
      { name: 'Hostel Snack Combo', price_inr: 99 },
    ],
    status: 'scaffolded',
    is_bucketed: false,
    active_chat_count: 0,
    max_chat_slots: 3,
    created_at: '2026-12-01T11:20:00Z',
  },
  {
    id: 'shop-5',
    slug: 'tilakwadi-stitch-studio',
    name: 'Tilakwadi Stitch & Alter',
    category: 'tailor',
    owner_name: 'Meena Joshi',
    whatsapp_number: '+919611255667',
    upi_id: 'meenastitch@ybl',
    language: 'mr',
    location_area: 'Congress Road, Tilakwadi',
    distance_km: 7.2,
    radius_tier_km: 10,
    lat: 15.8489,
    lng: 74.5132,
    timings: '10:00 AM – 8:00 PM',
    photo_url: makeShopArt('🧵', '#FFE4E9', '#FEF3C7', 'Express Alterations • Congress Rd'),
    voice_note_duration_sec: 26,
    voice_transcript:
      'पॅन्ट ऑल्टरेशन ८० रुपये, शर्ट फिटिंग १०० रुपये आणि कॉलेज युनिफॉर्म अर्जंट स्टिचिंग २४ तासात.',
    requirements_highlights: [
      '24-hour alteration booking form',
      'Transparent rate card for students',
      'WhatsApp ready-for-pickup ping',
    ],
    requirements_md:
      '# Tilakwadi Stitch & Alter\n- 24-hour alteration booking form\n- Transparent rate card for students\n- WhatsApp ready-for-pickup ping',
    menu_preview: [
      { name: 'Jeans Hemming', price_inr: 80 },
      { name: 'Shirt Slim Fit', price_inr: 100 },
      { name: 'Urgent 24h Alter', price_inr: 150 },
    ],
    status: 'claimed',
    is_bucketed: false,
    active_chat_count: 2,
    max_chat_slots: 3,
    created_at: '2026-12-01T12:10:00Z',
  },
];

const INITIAL_MENUS: Record<string, MenuItem[]> = {
  'shop-1': [
    { id: 'm-101', shop_id: 'shop-1', name: 'Davangere Benne Dosa', local_name: 'ದಾವಣಗೆರೆ ಬೆಣ್ಣೆ ದೋಸೆ', price_inr: 50, category: 'Dosa', in_stock: true, is_popular: true },
    { id: 'm-102', shop_id: 'shop-1', name: 'Masala Benne Dosa', local_name: 'ಮಸಾಲೆ ಬೆಣ್ಣೆ ದೋಸೆ', price_inr: 60, category: 'Dosa', in_stock: true, is_popular: true },
    { id: 'm-103', shop_id: 'shop-1', name: 'Open Butter Dosa', local_name: 'ಓಪನ್ ಬೆಣ್ಣೆ ದೋಸೆ', price_inr: 65, category: 'Dosa', in_stock: true, is_popular: false },
    { id: 'm-104', shop_id: 'shop-1', name: 'Filter Coffee', local_name: 'ಫಿಲ್ಟರ್ ಕಾಫಿ', price_inr: 20, category: 'Drinks', in_stock: true, is_popular: true },
  ],
  'shop-2': [
    { id: 'm-201', shop_id: 'shop-2', name: 'Hot Veg Puff', local_name: 'व्हेज पफ', price_inr: 25, category: 'Snacks', in_stock: true, is_popular: true },
    { id: 'm-202', shop_id: 'shop-2', name: 'Butter Khari (200g)', local_name: 'बटर खारी', price_inr: 40, category: 'Bakery', in_stock: true, is_popular: false },
    { id: 'm-203', shop_id: 'shop-2', name: 'Pineapple Cake (500g)', local_name: 'पाइनॅपल केक', price_inr: 350, category: 'Cakes', in_stock: true, is_popular: true },
  ],
  'shop-3': [
    { id: 'm-301', shop_id: 'shop-3', name: 'Irani Chai', local_name: 'ईरानी चाय', price_inr: 15, category: 'Drinks', in_stock: true, is_popular: true },
    { id: 'm-302', shop_id: 'shop-3', name: 'Bun Maska', local_name: 'बन मस्का', price_inr: 30, category: 'Snacks', in_stock: true, is_popular: true },
    { id: 'm-303', shop_id: 'shop-3', name: 'Punjabi Samosa (2 pcs)', local_name: 'समोसा', price_inr: 25, category: 'Snacks', in_stock: true, is_popular: false },
  ],
  'shop-4': [
    { id: 'm-401', shop_id: 'shop-4', name: 'Nandini Milk (500ml)', local_name: 'ನಂದಿನಿ ಹಾಲು', price_inr: 24, category: 'Dairy', in_stock: true, is_popular: true },
    { id: 'm-402', shop_id: 'shop-4', name: 'Masala Noodles Pack', local_name: 'ಮ್ಯಾಗಿ', price_inr: 14, category: 'Snacks', in_stock: true, is_popular: false },
    { id: 'm-403', shop_id: 'shop-4', name: 'Hostel Snack Combo', local_name: 'ಹಾಸ್ಟೆಲ್ ಕಾಂಬೋ', price_inr: 99, category: 'Combos', in_stock: true, is_popular: true },
  ],
  'shop-5': [
    { id: 'm-501', shop_id: 'shop-5', name: 'Jeans Hemming', local_name: 'जीन्स ऑल्टरेशन', price_inr: 80, category: 'Alteration', in_stock: true, is_popular: true },
    { id: 'm-502', shop_id: 'shop-5', name: 'Shirt Slim Fit', local_name: 'शर्ट फिटिंग', price_inr: 100, category: 'Alteration', in_stock: true, is_popular: false },
    { id: 'm-503', shop_id: 'shop-5', name: 'Urgent 24h Alter', local_name: 'अर्जंट स्टिचिंग', price_inr: 150, category: 'Express', in_stock: true, is_popular: true },
  ],
};

const INITIAL_CHATS: Record<string, ChatDetailResponse> = {
  'chat-1': {
    chat_id: 'chat-1',
    shop_id: 'shop-1',
    shop_name: 'Kaveri Benne Dosa Corner',
    shop_slug: 'kaveri-benne-dosa-corner',
    owner_name: 'Ramesh Kulkarni',
    location_area: 'KLS GIT Gate, Udyambag',
    requirements_md: INITIAL_SHOPS[0].requirements_md,
    candidates: [
      { github_handle: 'maazkole', student_name: 'Maaz Kole', distance_km: 0.6, shipped_count: 4, avatar_initials: 'MK', is_me: true },
      { github_handle: 'ananya_dev', student_name: 'Ananya Rao', distance_km: 1.1, shipped_count: 2, avatar_initials: 'AR' },
    ],
    messages: [
      {
        id: 'msg-1',
        sender_role: 'vendor',
        sender_name: 'Ramesh Kulkarni',
        content: 'Namaskara! Need a fast mobile menu for GIT students morning rush + UPI QR poster.',
        created_at: '2026-12-01T10:15:00Z',
      },
      {
        id: 'msg-2',
        sender_role: 'student',
        sender_name: 'Maaz Kole',
        content: 'Hi Ramesh uncle! I am 600m away at KLS GIT. I can ship your WhatsApp + UPI storefront and print the QR poster by tomorrow evening.',
        created_at: '2026-12-01T10:17:00Z',
      },
    ],
    contract: null,
  },
};

const INITIAL_AWARDED: AwardedContract[] = [
  {
    id: 'ctr-awarded-1',
    chat_id: 'chat-awarded-1',
    shop_id: 'shop-2',
    shop_name: 'Mahalaxmi Fresh Bakery',
    shop_slug: 'mahalaxmi-fresh-bakery',
    student_github: 'maazkole',
    price_inr: 1200,
    deadline_hours: 48,
    signed_at: '2026-11-28T17:30:00Z',
  },
];

let shopsStore: FeedShop[] = structuredClone(INITIAL_SHOPS);
const menusStore: Record<string, MenuItem[]> = structuredClone(INITIAL_MENUS);
const chatsStore: Record<string, ChatDetailResponse> = structuredClone(INITIAL_CHATS);
const awardedStore: AwardedContract[] = structuredClone(INITIAL_AWARDED);
const swipeHistory: Array<{ shopId: string; prevBucket: boolean }> = [];

function summarizeChat(chat: ChatDetailResponse): ChatThreadSummary {
  const shop = shopsStore.find((s) => s.id === chat.shop_id);
  const last = chat.messages[chat.messages.length - 1];
  let contractStatus: ChatThreadSummary['contract_status'] = 'none';
  if (chat.contract) {
    if (chat.contract.status === 'locked') contractStatus = 'locked';
    else if (chat.contract.vendor_signed || chat.contract.student_signed) contractStatus = 'signed_partial';
    else contractStatus = 'drafted';
  } else if (last?.sender_role === 'ai_cofounder' && last.missing_fields?.length) {
    contractStatus = 'questioning';
  }

  return {
    chat_id: chat.chat_id,
    shop_id: chat.shop_id,
    shop_name: chat.shop_name,
    shop_slug: chat.shop_slug,
    shop_photo_url: shop?.photo_url ?? makeShopArt('🏪', '#FFE4E9', '#D1FAE5', chat.shop_name),
    owner_name: chat.owner_name,
    location_area: chat.location_area,
    distance_km: shop?.distance_km ?? 0.9,
    requirements_highlights: shop?.requirements_highlights ?? [],
    candidate_count: chat.candidates.length,
    max_candidates: 3,
    candidates: chat.candidates,
    last_message: last?.content ?? 'Tap to start sprint chat',
    last_message_at: last?.created_at ?? new Date().toISOString(),
    contract_status: contractStatus,
    unread_count: 0,
  };
}

export const mockEngine = {
  getFeed(radiusKm: RadiusTierKm = 2): FeedResponse {
    const withinRadius = shopsStore.filter((s) => s.distance_km <= radiusKm);
    if (withinRadius.length === 0 && radiusKm < 10) {
      const nextRadius: RadiusTierKm = radiusKm === 2 ? 5 : 10;
      return {
        radius_km: nextRadius,
        expanded_from_km: radiusKm,
        total_available: shopsStore.length,
        shops: shopsStore.filter((s) => s.distance_km <= nextRadius),
      };
    }
    return {
      radius_km: radiusKm,
      expanded_from_km: null,
      total_available: shopsStore.length,
      shops: withinRadius,
    };
  },

  swipe(shopId: string, payload: SwipeRequest): SwipeResponse {
    const shop = shopsStore.find((s) => s.id === shopId);
    if (!shop) {
      return {
        shop_id: shopId,
        action: payload.action,
        bucket_count: shopsStore.filter((s) => s.is_bucketed).length,
        message: 'Shop not found',
      };
    }

    if (payload.action === 'undo') {
      const last = swipeHistory.pop();
      if (last) {
        const target = shopsStore.find((s) => s.id === last.shopId);
        if (target) target.is_bucketed = last.prevBucket;
      }
      return {
        shop_id: shopId,
        action: 'undo',
        bucket_count: shopsStore.filter((s) => s.is_bucketed).length,
        message: 'Last swipe undone',
      };
    }

    swipeHistory.push({ shopId: shop.id, prevBucket: shop.is_bucketed });

    if (payload.action === 'down') {
      shop.is_bucketed = true;
      return {
        shop_id: shop.id,
        action: 'down',
        bucket_count: shopsStore.filter((s) => s.is_bucketed).length,
        message: `Saved ${shop.name} to your Bucket`,
      };
    }

    if (payload.action === 'right') {
      let existingChat = Object.values(chatsStore).find((c) => c.shop_id === shop.id);
      if (!existingChat) {
        const chatId = `chat-${Date.now()}`;
        existingChat = {
          chat_id: chatId,
          shop_id: shop.id,
          shop_name: shop.name,
          shop_slug: shop.slug,
          owner_name: shop.owner_name,
          location_area: shop.location_area,
          requirements_md: shop.requirements_md,
          candidates: [
            {
              github_handle: payload.github_handle,
              student_name: payload.student_name,
              distance_km: shop.distance_km,
              shipped_count: 4,
              avatar_initials: payload.student_name
                .split(' ')
                .map((p) => p[0])
                .join('')
                .slice(0, 2)
                .toUpperCase(),
              is_me: true,
            },
          ],
          messages: [
            {
              id: `msg-${Date.now()}`,
              sender_role: 'ai_cofounder',
              sender_name: 'AI Co-Founder',
              content: `Opened 3-slot sprint room for ${shop.name}. Say hello and align on scope before tapping "Create Contract".`,
              created_at: new Date().toISOString(),
            },
          ],
          contract: null,
        };
        chatsStore[chatId] = existingChat;
        shop.active_chat_count = Math.min(shop.max_chat_slots, shop.active_chat_count + 1);
      }
      return {
        shop_id: shop.id,
        action: 'right',
        chat_id: existingChat.chat_id,
        bucket_count: shopsStore.filter((s) => s.is_bucketed).length,
        message: `Joined sprint chat for ${shop.name}`,
      };
    }

    return {
      shop_id: shop.id,
      action: 'left',
      bucket_count: shopsStore.filter((s) => s.is_bucketed).length,
      message: `Skipped ${shop.name}`,
    };
  },

  scaffoldShop(payload: IntakeScaffoldRequest): IntakeScaffoldResponse {
    const id = `shop-${Date.now()}`;
    const slug = `${payload.shop_name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '')}-${Math.floor(100 + Math.random() * 900)}`;

    const newShop: FeedShop = {
      id,
      slug,
      name: payload.shop_name,
      category: payload.category,
      owner_name: payload.owner_name,
      whatsapp_number: payload.whatsapp_number,
      upi_id: payload.upi_id,
      language: payload.language,
      location_area: payload.location_area,
      distance_km: 0.7,
      radius_tier_km: 2,
      lat: payload.lat,
      lng: payload.lng,
      timings: '8:00 AM – 9:30 PM',
      photo_url: makeShopArt('🍉', '#FFE4E9', '#D1FAE5', payload.shop_name),
      voice_note_duration_sec: payload.voice_duration_sec ?? 25,
      voice_transcript: payload.voice_transcript,
      requirements_md: `# ${payload.shop_name}\n- AI-parsed menu from voice & ${payload.photo_hint}\n- WhatsApp + UPI QR checkout\n- 48-hour student campus sprint`,
      requirements_highlights: [
        'AI-parsed menu from voice note',
        'WhatsApp + UPI QR counter checkout',
        '48h campus sprint ready',
      ],
      menu_preview: [
        { name: 'House Special', price_inr: 50 },
        { name: 'Campus Combo', price_inr: 90 },
      ],
      status: 'scaffolded',
      is_bucketed: false,
      active_chat_count: 0,
      max_chat_slots: 3,
      created_at: new Date().toISOString(),
    };

    const items: MenuItem[] = [
      { id: `m-${Date.now()}-1`, shop_id: id, name: 'House Special', local_name: 'ಸ್ಪೆಷಲ್', price_inr: 50, category: 'Popular', in_stock: true, is_popular: true },
      { id: `m-${Date.now()}-2`, shop_id: id, name: 'Campus Combo', local_name: 'ಕಾಂಬೋ', price_inr: 90, category: 'Combos', in_stock: true, is_popular: true },
    ];

    shopsStore = [newShop, ...shopsStore];
    menusStore[id] = items;

    return {
      shop: newShop,
      menu_items: items,
      requirements_md: newShop.requirements_md,
      chat_slots_opened: 3,
    };
  },

  getWorks(): WorksResponse {
    return {
      active_chats: Object.values(chatsStore).map(summarizeChat),
      bucket: shopsStore.filter((s) => s.is_bucketed),
      awarded_contracts: awardedStore,
    };
  },

  getChatDetail(chatId: string): ChatDetailResponse | null {
    return chatsStore[chatId] ?? null;
  },

  sendMessage(chatId: string, payload: SendChatMessageRequest): ChatMessage {
    const chat = chatsStore[chatId];
    const msg: ChatMessage = {
      id: `msg-${Date.now()}`,
      sender_role: payload.sender_role,
      sender_name: payload.sender_name,
      content: payload.content,
      created_at: new Date().toISOString(),
    };
    if (chat) {
      chat.messages.push(msg);
    }
    return msg;
  },

  initiateContract(chatId: string, payload: InitiateContractRequest): InitiateContractResponse {
    const chat = chatsStore[chatId];
    if (!chat) {
      return {
        status: 'needs_info',
        ai_message: {
          id: `msg-${Date.now()}`,
          sender_role: 'ai_cofounder',
          sender_name: 'AI Co-Founder',
          content: 'Chat thread not found.',
          created_at: new Date().toISOString(),
          missing_fields: ['price_inr', 'deadline_hours'],
        },
        contract: null,
      };
    }

    const joinedText = chat.messages.map((m) => m.content).join(' ');
    const priceMatch = joinedText.match(/(?:₹|rs\.?\s*|inr\s*)(\d{3,5})/i);
    const hoursMatch = joinedText.match(/(\d{2})\s*(?:h|hr|hrs|hours)/i);

    const resolvedPrice = payload.price_inr ?? (priceMatch ? Number(priceMatch[1]) : undefined);
    const resolvedHours = payload.deadline_hours ?? (hoursMatch ? Number(hoursMatch[1]) : undefined);

    if (!resolvedPrice || !resolvedHours) {
      const missing: string[] = [];
      if (!resolvedPrice) missing.push('price_inr');
      if (!resolvedHours) missing.push('deadline_hours');

      const aiMsg: ChatMessage = {
        id: `msg-${Date.now()}`,
        sender_role: 'ai_cofounder',
        sender_name: 'AI Co-Founder',
        content: `Before I draft the 1-page Micro-Contract for ${chat.shop_name}, please confirm: ${
          !resolvedPrice ? 'Sprint fee in ₹ (e.g. ₹1,500)' : ''
        }${!resolvedPrice && !resolvedHours ? ' & ' : ''}${
          !resolvedHours ? 'Delivery deadline in hours (e.g. 48h)' : ''
        }.`,
        created_at: new Date().toISOString(),
        missing_fields: missing,
      };
      chat.messages.push(aiMsg);
      return { status: 'needs_info', ai_message: aiMsg, contract: null };
    }

    const contract: MicroContract = {
      id: `ctr-${Date.now()}`,
      chat_id: chat.chat_id,
      shop_name: chat.shop_name,
      student_github: chat.candidates[0]?.github_handle ?? 'maazkole',
      student_name: chat.candidates[0]?.student_name ?? 'Maaz Kole',
      scope_summary: `Build & ship live mobile storefront for ${chat.shop_name} with WhatsApp + UPI QR ordering and counter poster.`,
      deliverables: [
        'Mobile-first menu & live stock toggle',
        'WhatsApp order + UPI deep-link checkout',
        'Printable QR Counter Poster & @github endorsement',
      ],
      price_inr: resolvedPrice,
      deadline_hours: resolvedHours,
      vendor_signed: false,
      student_signed: false,
      status: 'draft',
    };
    chat.contract = contract;

    const aiMsg: ChatMessage = {
      id: `msg-${Date.now()}`,
      sender_role: 'ai_cofounder',
      sender_name: 'AI Co-Founder',
      content: `Micro-Contract drafted! ₹${resolvedPrice.toLocaleString('en-IN')} • ${resolvedHours}h sprint. Both vendor and student can tap 1-Click E-Sign below.`,
      created_at: new Date().toISOString(),
    };
    chat.messages.push(aiMsg);

    return { status: 'drafted', ai_message: aiMsg, contract };
  },

  signContract(chatId: string, payload: SignContractRequest): SignContractResponse {
    const chat = chatsStore[chatId];
    if (!chat || !chat.contract) {
      throw new Error('Contract not drafted yet');
    }

    if (payload.party === 'vendor') chat.contract.vendor_signed = true;
    if (payload.party === 'student') chat.contract.student_signed = true;

    const locked = chat.contract.vendor_signed && chat.contract.student_signed;
    if (locked) {
      chat.contract.status = 'locked';
      chat.contract.signed_at = new Date().toISOString();
      const shop = shopsStore.find((s) => s.id === chat.shop_id);
      if (shop) shop.status = 'live';
      if (!awardedStore.some((a) => a.chat_id === chat.chat_id)) {
        awardedStore.unshift({
          id: chat.contract.id,
          chat_id: chat.chat_id,
          shop_id: chat.shop_id,
          shop_name: chat.shop_name,
          shop_slug: chat.shop_slug,
          student_github: chat.contract.student_github,
          price_inr: chat.contract.price_inr,
          deadline_hours: chat.contract.deadline_hours,
          signed_at: chat.contract.signed_at,
        });
      }
    }

    return {
      contract: chat.contract,
      locked,
      closed_competing_chats: locked ? Math.max(0, chat.candidates.length - 1) : 0,
    };
  },

  getProfile(githubHandle: string): StudentProfileResponse {
    return {
      github_handle: githubHandle,
      name: githubHandle === 'maazkole' ? 'Maaz Kole' : githubHandle,
      college: 'KLS Gogte Institute of Technology, Belagavi',
      location_area: 'Udyambag • 0.6 km from Campus',
      bio: 'Full-stack & PWA builder turning Belagavi street stalls into WhatsApp + UPI storefronts in 48h sprints.',
      avatar_initials: githubHandle.slice(0, 2).toUpperCase(),
      stats: {
        shipped_shops: 4,
        active_chats: Object.keys(chatsStore).length,
        streak_days: 12,
        total_commits: 184,
      },
      badges: [
        { id: 'b-1', title: 'Watermelon Builder', subtitle: 'Shipped 3+ neighborhood shops', icon: 'watermelon', earned_at: '2026-11-18' },
        { id: 'b-2', title: '48h Sprinter', subtitle: 'Zero missed sprint deadlines', icon: 'zap', earned_at: '2026-11-24' },
        { id: 'b-3', title: 'Voice-to-Web', subtitle: 'Kannada & Marathi AI onboarding', icon: 'mic', earned_at: '2026-11-29' },
      ],
      shipped_shops: [
        {
          shop_id: 'shop-2',
          shop_slug: 'mahalaxmi-fresh-bakery',
          shop_name: 'Mahalaxmi Fresh Bakery',
          location_area: 'Tilakwadi 1st Gate',
          category: 'bakery',
          shipped_at: '2026-11-28',
          badge_hash: '0x9f3a...b41c',
        },
        {
          shop_id: 'shop-1',
          shop_slug: 'kaveri-benne-dosa-corner',
          shop_name: 'Kaveri Benne Dosa Corner',
          location_area: 'KLS GIT Gate',
          category: 'food_stall',
          shipped_at: '2026-12-01',
          badge_hash: '0x7c12...e89a',
        },
      ],
    };
  },

  getShopBySlug(slug: string): ShopDetailResponse | null {
    const shop = shopsStore.find((s) => s.slug === slug);
    if (!shop) return null;
    const menuItems = menusStore[shop.id] ?? [];
    const digits = shop.whatsapp_number.replace(/\D/g, '');
    return {
      shop,
      menu_items: menuItems,
      endorsement: {
        github_handle: 'maazkole',
        student_name: 'Maaz Kole',
        shipped_at: '2026-11-28',
        badge_hash: '0x9f3a...b41c',
      },
      whatsapp_url: `https://wa.me/${digits}?text=${encodeURIComponent(`Hi ${shop.owner_name}, I saw ${shop.name} on SkillSwap Street!`)}`,
      upi_url: `upi://pay?pa=${encodeURIComponent(shop.upi_id)}&pn=${encodeURIComponent(shop.name)}&cu=INR`,
    };
  },

  applyVoiceUpdate(shopId: string, payload: VoiceUpdateRequest): VoiceUpdateResponse {
    const items = menusStore[shopId] ?? [];
    const cmd = payload.voice_command.toLowerCase();
    let parsedAction = 'Updated menu availability';

    const priceMatch = cmd.match(/(\d+)/);
    if (cmd.includes('out') || cmd.includes('band') || cmd.includes('ಖಾಲಿ')) {
      if (items[0]) {
        items[0].in_stock = false;
        parsedAction = `Marked ${items[0].name} out of stock`;
      }
    } else if (priceMatch && items[0]) {
      items[0].price_inr = Number(priceMatch[1]);
      parsedAction = `Updated ${items[0].name} to ₹${items[0].price_inr}`;
    }

    return {
      shop_id: shopId,
      parsed_action: parsedAction,
      updated_items: items,
      message: `${parsedAction} (${payload.language.toUpperCase()})`,
    };
  },

  placeOrder(shopId: string, payload: CreateOrderRequest): CreateOrderResponse {
    const shop = shopsStore.find((s) => s.id === shopId);
    const items = menusStore[shopId] ?? [];
    const total = payload.items.reduce((sum, reqItem) => {
      const found = items.find((m) => m.id === reqItem.menu_item_id);
      return sum + (found ? found.price_inr * reqItem.quantity : 0);
    }, 0);

    const digits = (shop?.whatsapp_number ?? '919845011223').replace(/\D/g, '');
    const summary = payload.items
      .map((reqItem) => {
        const found = items.find((m) => m.id === reqItem.menu_item_id);
        return found ? `${reqItem.quantity}x ${found.name}` : '';
      })
      .filter(Boolean)
      .join(', ');

    return {
      order_id: `ORD-${Math.floor(1000 + Math.random() * 9000)}`,
      shop_id: shopId,
      total_inr: total,
      whatsapp_url: `https://wa.me/${digits}?text=${encodeURIComponent(
        `New Order from ${payload.customer_name}: ${summary}. Total: ₹${total} (${payload.payment_method.toUpperCase()})`
      )}`,
      upi_url: `upi://pay?pa=${encodeURIComponent(shop?.upi_id ?? 'skillswap@okaxis')}&pn=${encodeURIComponent(
        shop?.name ?? 'SkillSwap Shop'
      )}&am=${total}&cu=INR`,
      status: 'confirmed',
    };
  },
};
