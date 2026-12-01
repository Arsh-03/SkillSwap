# SkillSwap Street — UI Specification (`v2` — Mobile-First Watermelon Redesign)

## 1. Design Tokens (Watermelon & Citrus Palette — Zero Basic Blue/Purple)
- **Primary Coral / Watermelon Red:** `#FF4D6D` (Right swipe, primary CTAs, active nav pill)
- **Watermelon Rind / Fresh Mint:** `#10B981` (Verified badges, e-sign, live storefront, distance rings)
- **Soft Lime / Rind Highlight:** `#D1FAE5` / `#ECFDF5`
- **Mango / Amber:** `#F59E0B` (Bucket/Save, voice waveform, expanding radius pulse)
- **Warm Cream Canvas:** `#FFFDF9` (App background), `#FFF5F7` (Soft blush card accent)
- **Seed Charcoal:** `#1E1B18` (Headings), `#57534E` (Muted copy)
- **Geometry:** `rounded-3xl` (`24px`) cards, `rounded-full` pill buttons, generous whitespace, mobile-first max-width container (`max-w-md mx-auto` on mobile/tablet with clean centered app-shell on desktop).
- **Creative Loaders:** Custom **Watermelon Seed Pulse**, **Expanding Radius Ripple**, and **Flowing Wave Shimmer** (no plain linear progress bars).

## 2. Mobile-First Pages & Bottom Navigation

| Route | Tab / Page | Purpose & Key UX |
| :--- | :--- | :--- |
| `/` | **Discover (Swipe Deck)** | Tinder-style swipe cards (`Right` = Interested/Chat, `Left` = Skip, `Down` = Bucket) + bottom `Undo` button. Shows shop photo, `0.8 km` Rapido radius pill, 30s voice player, and scannable `requirements.md` highlights. |
| `/map` | **Snap Map** | Interactive campus neighborhood map showing colleges, pinned shops, expanding radius rings (`2 km -> 5 km -> 10 km`), and tap-to-preview bottom sheet. |
| `/works` | **Current Works & Chats** | Tabs for **Active Chats** (up to 3 concurrent students per vendor with candidate comparison pills) & **Bucket** (saved swipes). Includes **AI Chat-to-Contract** ("Create Contract" -> AI asks missing price/deadline questions in chat -> 1-tap E-Sign). |
| `/profile` | **Profile & GitHub** | Student GitHub portfolio, shipped shop endorsements (`Crafted by @github`), achievement badges, plus **Post Shop (Vendor Intake)** modal/drawer so vendors can post photos, PDF/brochure, GPS pin & voice note. |
| `/shop/:slug` | **Live Vendor Storefront** | Mobile menu, cart, WhatsApp + UPI ordering, Printable QR Counter Poster, and **"Made & Shipped by @github_handle"** endorsement card. |
