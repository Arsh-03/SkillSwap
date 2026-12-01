# SkillSwap Street — API Contract (`v2` — Mobile-First Social Work & AI Contract)

## 1. Overview
- **Base URL:** `http://localhost:8000`
- **API Prefix:** `/api/v1`
- **AI Key Rotation:**
  - `GEMINI_VOICE_KEYS`: comma-separated list of 3 Gemini API keys for voice/accent transcription + `requirements.md` preprocessing.
  - `GEMINI_CONTRACT_KEYS`: comma-separated list of 3 Gemini API keys for AI Chat-to-Contract Q&A & Micro-Contract drafting.
  - Automatic round-robin failover on rate limit (`429`) or transient API errors, with deterministic local fallback when keys are empty.

## 2. Endpoints Table

| Method | Path | Purpose |
| :--- | :--- | :--- |
| `GET` | `/health` | Healthcheck + AI key pool readiness |
| `GET` | `/api/v1/feed` | Mobile Swipe Deck feed with Rapido-style expanding radius (`2km -> 5km -> 10km`), `requirements_md`, GPS coords, & bucket status |
| `POST` | `/api/v1/intake/scaffold` | Vendor posts shop photo, PDF/brochure hint, GPS coords & local-language voice note -> AI generates `requirements.md`, menu items & opens 3-slot chat |
| `POST` | `/api/v1/feed/{shop_id}/swipe` | Record `right` (interested -> opens chat), `left` (skip), `down` (save to bucket), or `undo` |
| `GET` | `/api/v1/works` | Current Works: active concurrent chats (max 3 per shop), saved Bucket items, & awarded contracts |
| `GET` | `/api/v1/chats/{chat_id}/messages` | Fetch chat messages + AI contract state |
| `POST` | `/api/v1/chats/{chat_id}/messages` | Send chat message (student or vendor) |
| `POST` | `/api/v1/chats/{chat_id}/contract/initiate` | Vendor taps "Create Contract": AI reads chat + `requirements.md`, asks missing questions inline in chat or drafts Micro-Contract |
| `POST` | `/api/v1/chats/{chat_id}/contract/sign` | Party (`vendor` or `student`) e-signs the Micro-Contract; once both sign, locks gig & closes competing chats |
| `GET` | `/api/v1/profile/{github_handle}` | Student profile, GitHub integration stats, shipped shops & endorsement badges |
| `GET` | `/api/v1/shops/{slug}` | Live shipped storefront (menu, WhatsApp + UPI ordering, QR poster, and **"Made by @github_handle"** endorsement badge) |
| `PATCH` | `/api/v1/shops/{shop_id}/voice-update` | Vendor WhatsApp voice-message price/stock update |
| `POST` | `/api/v1/shops/{shop_id}/orders` | Place customer order -> WhatsApp + UPI deep links |
