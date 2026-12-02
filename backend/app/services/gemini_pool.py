import base64
import json
import re
from typing import Any, Callable, Dict, List, Optional, Tuple

import httpx

from app.core.config import settings

GEMINI_API_BASE = "https://generativelanguage.googleapis.com/v1beta/models"

# Multi-language Indian accent normalization map (kn, hi, mr, Indian English)
ACCENT_REPLACEMENTS: List[Tuple[str, str]] = [
    # Kannada
    (r"ರೂಪಾಯಿ|ರೂ\.?", "rupees"),
    (r"ಇಲ್ಲ|ಖಾಲಿ", "out of stock"),
    (r"ಇದೆ|ಲಭ್ಯ", "in stock"),
    (r"ಬೆಳಿಗ್ಗೆ", "AM"),
    (r"ರಾತ್ರಿ|ಸಂಜೆ", "PM"),
    # Hindi
    (r"रुपये|रुपए|रु\.?", "rupees"),
    (r"खतम|ख़त्म|समाप्त|बंद", "out of stock"),
    (r"उपलब्ध|तैयार", "in stock"),
    (r"सुबह", "AM"),
    (r"शाम|रात", "PM"),
    # Marathi
    (r"रुपये|रु\.?", "rupees"),
    (r"संपले|नाही|बंद", "out of stock"),
    (r"मिळेल|उपलब्ध", "in stock"),
    # Indian English / Hinglish / Kanglish
    (r"\bbucks\b|\brs\.?\b|\binr\b", "rupees"),
    (r"\bkhatam\b|\billa\b|\bsampale\b|\bnaahi\b", "out of stock"),
    (r"\btill\b|\bto\b", "to"),
]


def normalize_indian_transcript(text: str, language: str = "en") -> str:
    """Normalize Kannada, Hindi, Marathi, and Indian-English voice transcripts."""
    if not text:
        return ""
    normalized = text.strip()
    for pattern, replacement in ACCENT_REPLACEMENTS:
        normalized = re.sub(pattern, replacement, normalized, flags=re.IGNORECASE)
    return re.sub(r"\s+", " ", normalized).strip()


class GeminiKeyPool:
    """Round-robin Gemini API key pool with automatic failover and deterministic fallback."""

    def __init__(self, keys: List[str], pool_name: str, model: Optional[str] = None) -> None:
        self.keys: List[str] = [k.strip() for k in keys if k and k.strip()]
        self.pool_name = pool_name
        self.model = model or settings.GEMINI_MODEL
        self._index: int = 0
        self.call_count: int = 0
        self.failover_count: int = 0
        self.last_used_key_slot: Optional[int] = None

    def next_key(self) -> Tuple[Optional[int], Optional[str]]:
        """Return (slot_index, api_key) using round-robin rotation."""
        if not self.keys:
            return None, None
        slot = self._index % len(self.keys)
        key = self.keys[slot]
        self._index = (self._index + 1) % len(self.keys)
        self.last_used_key_slot = slot
        return slot, key

    def pool_status(self) -> Dict[str, Any]:
        return {
            "pool": self.pool_name,
            "keys_configured": len(self.keys),
            "mode": "gemini" if self.keys else "fallback",
            "calls": self.call_count,
            "failovers": self.failover_count,
        }

    async def _call_gemini(self, api_key: str, prompt: str, system_instruction: str = "") -> str:
        url = f"{GEMINI_API_BASE}/{self.model}:generateContent?key={api_key}"
        payload: Dict[str, Any] = {
            "contents": [{"role": "user", "parts": [{"text": prompt}]}],
            "generationConfig": {"temperature": 0.2},
        }
        if system_instruction:
            payload["systemInstruction"] = {"parts": [{"text": system_instruction}]}

        async with httpx.AsyncClient(timeout=25.0) as client:
            resp = await client.post(url, json=payload)
            if resp.status_code == 429 or resp.status_code >= 400:
                raise httpx.HTTPStatusError(
                    f"Gemini API error {resp.status_code}",
                    request=resp.request,
                    response=resp,
                )
            data = resp.json()
            candidates = data.get("candidates") or []
            if not candidates:
                raise ValueError("Empty Gemini candidates")
            parts = candidates[0].get("content", {}).get("parts", [])
            text = "".join(p.get("text", "") for p in parts).strip()
            if not text:
                raise ValueError("Empty Gemini text response")
            return text

    async def generate_with_fallback(
        self,
        prompt: str,
        fallback_fn: Callable[[], Any],
        system_instruction: str = "",
        expect_json: bool = False,
    ) -> Tuple[Any, str]:
        """
        Try keys round-robin across the pool. On 429/error, fail over to next key.
        If no keys are configured or all keys fail, run deterministic fallback_fn.
        Returns (result, source_tag).
        """
        self.call_count += 1
        if not self.keys:
            return fallback_fn(), "fallback"

        attempts = len(self.keys)
        for attempt in range(attempts):
            slot, key = self.next_key()
            if not key:
                break
            try:
                raw_text = await self._call_gemini(key, prompt, system_instruction)
                if expect_json:
                    cleaned = re.sub(r"^```(?:json)?|```$", "", raw_text.strip(), flags=re.MULTILINE).strip()
                    return json.loads(cleaned), f"gemini:{self.pool_name}:slot-{slot}"
                return raw_text, f"gemini:{self.pool_name}:slot-{slot}"
            except Exception:
                self.failover_count += 1
                if attempt == attempts - 1:
                    break

        return fallback_fn(), "fallback"

    async def transcribe_audio(
        self,
        audio_bytes: bytes,
        mime_type: str,
        language: str = "en",
        shop_name: str = "",
        owner_name: str = "",
        draft_transcript: str = "",
    ) -> Tuple[str, str]:
        """
        Transcribe audio verbatim using Gemini multimodal audio input, preserving
        exact user words, Indian personal/shop names, and prices.
        Falls back to cleaned draft_transcript if no Gemini keys are configured.
        """
        self.call_count += 1
        cleaned_draft = re.sub(r"\s+", " ", (draft_transcript or "")).strip()
        if not self.keys or not audio_bytes:
            return cleaned_draft, "fallback"

        lang_names = {
            "kn": "Kannada (ಕನ್ನಡ) — write Kannada speech in Kannada script (ಕನ್ನಡ ಲಿಪಿ)",
            "hi": "Hindi (हिन्दी) — write Hindi speech in Devanagari script (देवनागरी)",
            "mr": "Marathi (मराठी) — write Marathi speech in Devanagari script (देवनागरी)",
            "en": "Indian English — write in English (Latin script)",
        }
        script_rules = {
            "kn": "Output Kannada words in proper Kannada script (ಕನ್ನಡ). Keep English brand/proper nouns accurate if spoken in English.",
            "hi": "Output Hindi words in proper Devanagari script (हिन्दी).",
            "mr": "Output Marathi words in proper Devanagari script (मराठी), preserving distinct Marathi vocabulary and grammar.",
            "en": "Output in clean English, preserving Indian personal names, food items, and Belagavi place names accurately.",
        }
        lang_hint = lang_names.get(language, "Indian English / local language")
        script_rule = script_rules.get(language, script_rules["en"])
        context_lines = [
            "Transcribe the attached audio recording VERBATIM — write the exact words the speaker says.",
            f"Expected language: {lang_hint}.",
            script_rule,
            "Preserve all personal names (e.g., Rashmi, Maaz, Arsh, Suresh), shop names, food/menu items (e.g., Shawarma, Masala Dosa, Chai), Belagavi area names (e.g., Tilakwadi, Udyambag, RPD, KLS GIT, Hindwadi, Shahapur), numbers, and prices accurately.",
            "Do NOT summarize, do NOT translate into another language, and do NOT add extra commentary. Return ONLY the exact spoken transcript.",
        ]
        if shop_name.strip():
            context_lines.append(f"Shop name context (use exact spelling if spoken): {shop_name.strip()}")
        if owner_name.strip():
            context_lines.append(f"Owner name context (use exact spelling if spoken): {owner_name.strip()}")

        b64_audio = base64.b64encode(audio_bytes).decode("ascii")
        clean_mime = (mime_type or "audio/webm").split(";")[0].strip()

        attempts = len(self.keys)
        for attempt in range(attempts):
            slot, key = self.next_key()
            if not key:
                break
            try:
                url = f"{GEMINI_API_BASE}/{self.model}:generateContent?key={key}"
                payload: Dict[str, Any] = {
                    "contents": [
                        {
                            "role": "user",
                            "parts": [
                                {"text": "\n".join(context_lines)},
                                {"inlineData": {"mimeType": clean_mime, "data": b64_audio}},
                            ],
                        }
                    ],
                    "generationConfig": {"temperature": 0.1},
                }
                async with httpx.AsyncClient(timeout=20.0) as client:
                    resp = await client.post(url, json=payload)
                    if resp.status_code == 429 or resp.status_code >= 400:
                        raise httpx.HTTPStatusError(
                            f"Gemini API error {resp.status_code}",
                            request=resp.request,
                            response=resp,
                        )
                    data = resp.json()
                    candidates = data.get("candidates") or []
                    parts = candidates[0].get("content", {}).get("parts", []) if candidates else []
                    text = "".join(p.get("text", "") for p in parts).strip()
                    if text:
                        return text, f"gemini:{self.pool_name}:slot-{slot}"
            except Exception:
                self.failover_count += 1
                if attempt == attempts - 1:
                    break

        return cleaned_draft, "fallback"


voice_pool = GeminiKeyPool(settings.GEMINI_VOICE_KEYS, pool_name="voice")
contract_pool = GeminiKeyPool(settings.GEMINI_CONTRACT_KEYS, pool_name="contract")


def build_deterministic_requirements_md(
    shop_name: str,
    category: str,
    owner_name: str,
    location_area: str,
    latitude: float,
    longitude: float,
    language: str,
    voice_transcript: str,
    brochure_name: Optional[str],
    menu_items: List[dict],
) -> str:
    """Generate structured requirements.md for a neighborhood shop gig."""
    lang_labels = {
        "kn": "Kannada (ಕನ್ನಡ)",
        "hi": "Hindi (हिन्दी)",
        "mr": "Marathi (मराठी)",
        "en": "Indian English",
    }
    lang_label = lang_labels.get(language, language.upper())
    menu_lines = "\n".join(
        f"- **{item['name']}** ({item.get('local_name', item['name'])}) — ₹{item['price_inr']}"
        for item in menu_items
    ) or "- Menu items to be verified on-site with vendor"

    brochure_line = f"- **Uploaded Brochure / Rate Card:** `{brochure_name}`" if brochure_name else "- **Uploaded Brochure / Rate Card:** Hand-drawn board / voice note"
    transcript_clean = normalize_indian_transcript(voice_transcript, language) or "Vendor voice note captured at counter."

    return (
        f"# {shop_name} — Digital Storefront & QR Sprint Requirements\n\n"
        f"## 1. Vendor & Location\n"
        f"- **Owner:** {owner_name}\n"
        f"- **Category:** {category}\n"
        f"- **Area:** {location_area}\n"
        f"- **GPS Coordinates:** `{latitude:.4f}, {longitude:.4f}`\n"
        f"- **Primary Language:** {lang_label}\n"
        f"{brochure_line}\n\n"
        f"## 2. Voice Note Summary\n"
        f"> {transcript_clean}\n\n"
        f"## 3. Initial Catalog / Rate Card\n"
        f"{menu_lines}\n\n"
        f"## 4. Student Deliverables\n"
        f"1. Verify all item prices, local script names, and stock availability with {owner_name}.\n"
        f"2. Configure live WhatsApp ordering + UPI QR deep-link checkout.\n"
        f"3. Print & deliver laminated counter QR poster and test 1 live order.\n"
    )


async def extract_menu_and_timings_with_ai(
    shop_name: str,
    category: str,
    language: str,
    voice_transcript: str,
    fallback_items: List[dict],
    fallback_timings: str,
) -> Tuple[List[dict], str]:
    """Use Gemini voice pool to extract/infer structured catalog items & timings from natural-language prompts."""
    normalized = normalize_indian_transcript(voice_transcript, language)
    if not normalized:
        return fallback_items, fallback_timings

    def _fallback() -> Dict[str, Any]:
        return {"timings": fallback_timings, "items": fallback_items}

    prompt = (
        f"Extract or design an accurate initial menu / service catalog and business hours for this shop.\n"
        f"Shop Name: {shop_name}\n"
        f"Category: {category}\n"
        f"Primary Language Code: {language}\n"
        f"Vendor Prompt / Voice Note:\n{normalized}\n\n"
        f"Rules:\n"
        f"1. Derive 4 to 8 realistic items/packages matching the vendor prompt (for example, if they ask for online orders & catering services, include both daily meal/order items and catering packages).\n"
        f"2. Every item must have: name (English), local_name (translated into '{language}' script or English if 'en'), price_inr (positive integer in INR), category (short string), in_stock (true), is_popular (boolean).\n"
        f"3. Extract timings if mentioned, otherwise suggest realistic timings like '8:00 AM - 10:00 PM'.\n"
        f"Return strict JSON: {{\"timings\": \"...\", \"items\": [{{\"name\": \"...\", \"local_name\": \"...\", \"price_inr\": 100, \"category\": \"...\", \"in_stock\": true, \"is_popular\": true}}]}}"
    )
    result, _ = await voice_pool.generate_with_fallback(
        prompt=prompt,
        fallback_fn=_fallback,
        system_instruction="You are an expert Indian hyperlocal business catalog extractor. Output strict JSON only.",
        expect_json=True,
    )
    if not isinstance(result, dict):
        return fallback_items, fallback_timings

    raw_items = result.get("items")
    cleaned_items: List[dict] = []
    if isinstance(raw_items, list):
        for idx, entry in enumerate(raw_items[:12]):
            if not isinstance(entry, dict):
                continue
            name = str(entry.get("name", "")).strip()
            if not name:
                continue
            try:
                price_inr = max(1, int(entry.get("price_inr", 50)))
            except (TypeError, ValueError):
                price_inr = 50
            cleaned_items.append(
                {
                    "name": name[:200],
                    "local_name": str(entry.get("local_name") or name)[:200],
                    "price_inr": price_inr,
                    "category": str(entry.get("category") or "Specials")[:100],
                    "in_stock": bool(entry.get("in_stock", True)),
                    "is_popular": bool(entry.get("is_popular", idx < 2)),
                }
            )

    if not cleaned_items:
        return fallback_items, fallback_timings

    timings = str(result.get("timings") or fallback_timings).strip() or fallback_timings
    return cleaned_items, timings


async def preprocess_voice_and_requirements(
    shop_name: str,
    category: str,
    owner_name: str,
    location_area: str,
    latitude: float,
    longitude: float,
    language: str,
    voice_transcript: str,
    brochure_name: Optional[str],
    menu_items: List[dict],
) -> Tuple[str, str]:
    """Use Gemini voice pool (with deterministic fallback) to produce normalized transcript & requirements.md."""
    normalized = normalize_indian_transcript(voice_transcript, language)

    def _fallback() -> str:
        return build_deterministic_requirements_md(
            shop_name=shop_name,
            category=category,
            owner_name=owner_name,
            location_area=location_area,
            latitude=latitude,
            longitude=longitude,
            language=language,
            voice_transcript=normalized,
            brochure_name=brochure_name,
            menu_items=menu_items,
        )

    prompt = (
        f"Create a complete, well-structured Markdown requirements.md document for a student-built website & storefront sprint.\n"
        f"Start with the heading `# {shop_name} — Digital Storefront & Website Requirements`.\n"
        f"Shop: {shop_name} ({category}), Owner: {owner_name}, Area: {location_area} ({latitude}, {longitude})\n"
        f"Language: {language}, Brochure: {brochure_name or 'None'}\n"
        f"Vendor Prompt / Voice Transcript:\n{normalized}\n\n"
        f"Extracted Catalog Items:\n{json.dumps(menu_items, ensure_ascii=False)}\n\n"
        f"Include clear Markdown sections:\n"
        f"1. Vendor & Location\n"
        f"2. Requested Website Features & Scope (tailored directly to every feature requested in the vendor prompt, such as online orders, catering packages, inquiry/booking forms, WhatsApp + UPI checkout)\n"
        f"3. Menu / Service Catalog & Pricing (Markdown list with INR prices)\n"
        f"4. Student Sprint Deliverables (step-by-step build checklist)\n"
        f"Output clean Markdown only (no wrapping ```markdown fence)."
    )
    req_md, _ = await voice_pool.generate_with_fallback(
        prompt=prompt,
        fallback_fn=_fallback,
        system_instruction="You are an AI product architect & intake assistant for Indian local businesses.",
        expect_json=False,
    )
    if isinstance(req_md, str):
        req_md = re.sub(r"^```(?:markdown|md)?\s*|\s*```$", "", req_md.strip()).strip()
    return normalized, req_md


def _extract_price_and_deadline(messages: List[dict], existing_price: Optional[int], existing_deadline: Optional[str]) -> Tuple[Optional[int], Optional[str]]:
    price = existing_price
    deadline = existing_deadline

    human_msgs = [m for m in messages if m.get("sender_role") != "ai_cofounder"]
    price_patterns = [
        r"(?:₹|rs\.?|inr)\s*(\d{2,5})",
        r"(\d{2,5})\s*(?:₹|rs\.?|inr|rupees|bucks|/-)",
        r"(?:budget|price|fee|pay|stipend|offer|agreed|final)\s*(?:is|of|:|at|on)?\s*(?:₹|rs\.?|inr)?\s*(\d{2,5})",
    ]
    deadline_patterns = [
        r"\b(\d+\s*(?:hours?|hrs?|days?|weeks?))\b",
        r"\b(by\s+(?:today|tomorrow|tonight|monday|tuesday|wednesday|thursday|friday|saturday|sunday|this\s+weekend|next\s+week|\d{1,2}\s*(?:am|pm)))\b",
        r"\b(within\s+\d+\s*(?:hours?|hrs?|days?))\b",
        r"\b(today|tomorrow|this\s+weekend|next\s+week)\b",
    ]

    # Check latest prices by role to avoid picking one side when disputed
    student_prices: List[int] = []
    vendor_prices: List[int] = []
    all_prices: List[int] = []

    for m in human_msgs:
        text = m.get("content", "")
        for pat in price_patterns:
            match = re.search(pat, text, re.IGNORECASE)
            if match:
                val = int(match.group(1))
                if 50 <= val <= 100000:
                    all_prices.append(val)
                    if m.get("sender_role") == "student":
                        student_prices.append(val)
                    elif m.get("sender_role") == "vendor":
                        vendor_prices.append(val)
                    break

    if price is None and all_prices:
        if (
            student_prices
            and vendor_prices
            and student_prices[-1] != vendor_prices[-1]
            and not any(
                kw in human_msgs[-1].get("content", "").lower()
                for kw in ("agreed", "final", "done", "ok", "deal", "confirm")
            )
        ):
            price = None
        else:
            price = all_prices[-1]

    if not deadline:
        for m in reversed(human_msgs):
            text = m.get("content", "")
            for pat in deadline_patterns:
                match = re.search(pat, text, re.IGNORECASE)
                if match:
                    deadline = match.group(1).strip()
                    break
            if deadline:
                break

    return price, deadline


def _build_contract_md(
    shop_name: str,
    owner_name: str,
    student_name: str,
    student_github: str,
    agreed_price_inr: int,
    agreed_deadline: str,
    requirements_md: str,
) -> str:
    return (
        f"# SkillSwap Street Micro-Contract\n\n"
        f"- **Vendor:** {owner_name} ({shop_name})\n"
        f"- **Student Builder:** {student_name} (`@{student_github}`)\n"
        f"- **Agreed Stipend:** ₹{agreed_price_inr} INR (via UPI upon live verification)\n"
        f"- **Delivery Deadline:** {agreed_deadline}\n\n"
        f"## Scope of Work\n"
        f"1. Build & verify live mobile storefront + menu items per `requirements.md`.\n"
        f"2. Configure WhatsApp order routing and UPI QR checkout.\n"
        f"3. Deliver printed/digital counter QR poster and verify 1 test order.\n\n"
        f"## Acceptance & GitHub Endorsement\n"
        f"Upon mutual e-signature and completion, `@{student_github}` receives a verified **\"Made by @{student_github}\"** badge on the live storefront.\n"
    )


async def evaluate_chat_for_contract(
    shop_name: str,
    owner_name: str,
    requirements_md: str,
    student_name: str,
    student_github: str,
    messages: List[dict],
    existing_price: Optional[int] = None,
    existing_deadline: Optional[str] = None,
) -> Dict[str, Any]:
    """
    Use Gemini contract pool (with deterministic fallback) to either ask missing Q&A
    questions inline in chat or draft the complete Micro-Contract.
    """

    def _fallback() -> Dict[str, Any]:
        price, deadline = _extract_price_and_deadline(messages, existing_price, existing_deadline)
        missing: List[str] = []
        if price is None:
            missing.append("agreed_price_inr")
        if not deadline:
            missing.append("agreed_deadline")

        if missing:
            questions: List[str] = []
            if "agreed_price_inr" in missing:
                questions.append("1. **Agreed Stipend / Price (in ₹ INR)** — e.g., ₹500 or ₹750?")
            if "agreed_deadline" in missing:
                questions.append("2. **Delivery Deadline** — e.g., 48 hours, tomorrow 6 PM, or 3 days?")
            ai_msg = (
                f"Namaste {owner_name} & @{student_github}! Before I draft the Micro-Contract for **{shop_name}**, "
                f"please confirm the following in chat:\n" + "\n".join(questions)
            )
            return {
                "contract_status": "gathering_info",
                "missing_fields": missing,
                "agreed_price_inr": price,
                "agreed_deadline": deadline,
                "contract_md": None,
                "ai_message": ai_msg,
            }

        contract_md = _build_contract_md(
            shop_name=shop_name,
            owner_name=owner_name,
            student_name=student_name,
            student_github=student_github,
            agreed_price_inr=price,
            agreed_deadline=deadline,
            requirements_md=requirements_md,
        )
        ai_msg = (
            f"Micro-Contract drafted for **{shop_name}**! "
            f"Agreed Stipend: **₹{price}**, Deadline: **{deadline}**. "
            f"Both {owner_name} and @{student_github} can now review and e-sign to lock the gig."
        )
        return {
            "contract_status": "drafted",
            "missing_fields": [],
            "agreed_price_inr": price,
            "agreed_deadline": deadline,
            "contract_md": contract_md,
            "ai_message": ai_msg,
        }

    chat_log = "\n".join(f"{m['sender_role']}: {m['content']}" for m in messages[-30:])
    prompt = (
        f"Analyze the FULL chat history between vendor {owner_name} ({shop_name}) and student @{student_github}.\n"
        f"Requirements:\n{requirements_md[:1200]}\n\n"
        f"Chat History:\n{chat_log}\n\n"
        f"Rules:\n"
        f"1. Support custom prices (any ₹ amount) and custom deadlines from either vendor or student.\n"
        f"2. NEVER guess! If price, deadline, or mutual agreement is unclear or disputed, set contract_status='gathering_info' and ask a clear clarifying question.\n"
        f"3. Only set contract_status='drafted' when both stipend and deadline are clearly stated and not disputed.\n"
        f"4. When drafted, start contract_md with `# SkillSwap Street Micro-Contract`.\n\n"
        f"Return strict JSON with keys: "
        f"contract_status ('gathering_info' or 'drafted'), "
        f"missing_fields (list of 'agreed_price_inr' / 'agreed_deadline'), "
        f"agreed_price_inr (int or null), "
        f"agreed_deadline (string or null), "
        f"contract_md (markdown string if drafted else null), "
        f"ai_message (concise markdown message to post in chat)."
    )
    result, _ = await contract_pool.generate_with_fallback(
        prompt=prompt,
        fallback_fn=_fallback,
        system_instruction="You are the SkillSwap Street AI Co-Founder. Read full chat history carefully and ask if unsure.",
        expect_json=True,
    )
    return result


async def answer_ai_tag(
    shop_name: str,
    owner_name: str,
    requirements_md: str,
    student_github: str,
    messages: List[dict],
    user_message: str,
) -> str:
    """Respond when @ai is tagged or replied to in chat, analyzing full chat history."""
    price, deadline = _extract_price_and_deadline(messages, None, None)

    def _fallback() -> str:
        parts = [f"Here’s what I see in the chat for **{shop_name}**:"]
        if price:
            parts.append(f"- **Stipend discussed:** ₹{price}")
        if deadline:
            parts.append(f"- **Timeline discussed:** {deadline}")
        if not price or not deadline:
            parts.append(
                "- **Still unclear:** Please confirm both the **stipend (₹)** and **deadline** (e.g., `₹750` and `48 hours`, or any custom terms)."
            )
        else:
            parts.append(
                f"Everything looks clear! {owner_name} can tap **Create Contract** whenever ready."
            )
        return "\n".join(parts)

    chat_log = "\n".join(f"{m['sender_role']}: {m['content']}" for m in messages[-30:])
    prompt = (
        f"You were tagged or replied to in a SkillSwap Street chat for {shop_name} (Vendor: {owner_name}, Student: @{student_github}).\n"
        f"Requirements:\n{requirements_md[:1000]}\n\n"
        f"Chat History:\n{chat_log}\n\n"
        f"Latest message directed at you: {user_message}\n\n"
        f"Respond concisely in Markdown. Analyze the chat history before answering, support custom terms, and if anything is ambiguous, ask a clarifying question."
    )
    reply, _ = await contract_pool.generate_with_fallback(
        prompt=prompt,
        fallback_fn=_fallback,
        system_instruction="You are the SkillSwap Street AI Co-Founder. Only speak when tagged or drafting contracts.",
        expect_json=False,
    )
    return reply
