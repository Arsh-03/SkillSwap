import re
from typing import Dict, List, Optional, Tuple
from urllib.parse import quote

LOCAL_TRANSLATIONS: Dict[str, Dict[str, str]] = {
    "idli vada": {"kn": "ಇಡ್ಲಿ ವಡಾ", "hi": "इडली वड़ा", "mr": "इडली वडा"},
    "masala dosa": {"kn": "ಮಸಾಲೆ ದೋಸೆ", "hi": "मसाला डोसा", "mr": "मसाला डोसा"},
    "set dosa": {"kn": "ಸೆಟ್ ದೋಸೆ", "hi": "सेट डोसा", "mr": "सेट डोसा"},
    "filter coffee": {"kn": "ಫಿಲ್ಟರ್ ಕಾಫಿ", "hi": "फ़िल्टर कॉफ़ी", "mr": "फिल्टर कॉफी"},
    "cutting chai": {"kn": "ಕಟಿಂಗ್ ಚಾಯ್", "hi": "कटिंग चाय", "mr": "कटिंग चहा"},
    "masala chai": {"kn": "ಮಸಾಲಾ ಚಾಯ್", "hi": "मसाला चाय", "mr": "मसाला चहा"},
    "bun maska": {"kn": "ಬನ್ ಮಸ್ಕಾ", "hi": "बन मस्का", "mr": "बन मस्का"},
    "samosa": {"kn": "ಸಮೋಸಾ", "hi": "समोसा", "mr": "समोसा"},
    "vada pav": {"kn": "ವಡಾ ಪಾವ್", "hi": "वड़ा पाव", "mr": "वडा पाव"},
    "poha": {"kn": "ಅವಲಕ್ಕಿ", "hi": "पोहा", "mr": "पोहे"},
    "blouse stitching": {"kn": "ಬ್ಲೌಸ್ ಹೊಲಿಗೆ", "hi": "ब्लाउज़ सिलाई", "mr": "ब्लाउज शिलाई"},
    "pant alteration": {"kn": "ಪ್ಯಾಂಟ್ ಆಲ್ಟರೇಷನ್", "hi": "पैंट अल्टरेशन", "mr": "पँट अल्टरेशन"},
    "kurta fitting": {"kn": "ಕುರ್ತಾ ಫಿಟ್ಟಿಂಗ್", "hi": "कुर्ता फिटिंग", "mr": "कुर्ता फिटिंग"},
    "b&w xerox": {"kn": "ಬಿ&ಡಬ್ಲ್ಯೂ ಜೆರಾಕ್ಸ್", "hi": "ब्लैक & व्हाइट ज़ेरॉक्स", "mr": "झेरॉक्स"},
    "color print": {"kn": "ಕಲರ್ ಪ್ರಿಂಟ್", "hi": "कलर प्रिंट", "mr": "कलर प्रिंट"},
    "spiral binding": {"kn": "ಸ್ಪೈರಲ್ ಬೈಂಡಿಂಗ್", "hi": "स्पाइरल बाइंडिंग", "mr": "स्पायरल बाइंडिंग"},
}

IMAGE_HINT_PRESETS: Dict[str, List[dict]] = {
    "handwritten_board_darshini": [
        {"name": "Idli Vada", "price_inr": 35, "category": "Breakfast", "is_popular": True},
        {"name": "Masala Dosa", "price_inr": 55, "category": "Breakfast", "is_popular": True},
        {"name": "Filter Coffee", "price_inr": 20, "category": "Beverages", "is_popular": True},
    ],
    "tailor_rate_card": [
        {"name": "Pant Alteration", "price_inr": 80, "category": "Alterations", "is_popular": True},
        {"name": "Blouse Stitching", "price_inr": 350, "category": "Stitching", "is_popular": True},
        {"name": "Kurta Fitting", "price_inr": 150, "category": "Alterations", "is_popular": False},
    ],
    "chai_tapri_board": [
        {"name": "Cutting Chai", "price_inr": 12, "category": "Beverages", "is_popular": True},
        {"name": "Bun Maska", "price_inr": 25, "category": "Snacks", "is_popular": True},
        {"name": "Vada Pav", "price_inr": 20, "category": "Snacks", "is_popular": False},
    ],
    "xerox_stationery_list": [
        {"name": "B&W Xerox", "price_inr": 2, "category": "Printing", "is_popular": True},
        {"name": "Color Print", "price_inr": 10, "category": "Printing", "is_popular": False},
        {"name": "Spiral Binding", "price_inr": 40, "category": "Binding", "is_popular": True},
    ],
}

DEFAULT_SPRINT_TASKS: List[dict] = [
    {"id": "t1", "title": "Verify menu item prices with vendor", "done": False},
    {"id": "t2", "title": "Test WhatsApp order & UPI QR flow", "done": False},
    {"id": "t3", "title": "Print & deliver counter QR poster", "done": False},
]


def slugify_shop_name(name: str) -> str:
    slug = re.sub(r"[^a-z0-9]+", "-", name.lower()).strip("-")
    return slug or "shop"


def _format_time_token(token: str) -> str:
    match = re.match(r"^\s*(\d{1,2})(?::(\d{2}))?\s*(am|pm)\s*$", token, re.IGNORECASE)
    if not match:
        return token.strip()
    hour = int(match.group(1))
    minute = match.group(2) or "00"
    meridiem = match.group(3).upper()
    return f"{hour}:{minute} {meridiem}"


def _extract_timings(transcript: str) -> str:
    pattern = re.compile(
        r"(?:open\s*)?(\d{1,2}(?::\d{2})?\s*(?:am|pm))\s*(?:to|-|–)\s*(\d{1,2}(?::\d{2})?\s*(?:am|pm))",
        re.IGNORECASE,
    )
    match = pattern.search(transcript)
    if match:
        start = _format_time_token(match.group(1))
        end = _format_time_token(match.group(2))
        return f"{start} - {end}"
    return "8:00 AM - 9:00 PM"


def _infer_local_name(name: str, language: str) -> str:
    key = name.strip().lower()
    if key in LOCAL_TRANSLATIONS:
        return LOCAL_TRANSLATIONS[key].get(language) or LOCAL_TRANSLATIONS[key].get("kn", name)
    for known, mapping in LOCAL_TRANSLATIONS.items():
        if known in key:
            return mapping.get(language) or mapping.get("kn", name)
    return name


def _infer_category(item_name: str, shop_category: str) -> str:
    lower = item_name.lower()
    if any(w in lower for w in ("chai", "coffee", "tea", "juice", "lassi", "milk")):
        return "Beverages"
    if any(w in lower for w in ("dosa", "idli", "vada", "poha", "upma", "paratha")):
        return "Breakfast"
    if any(w in lower for w in ("samosa", "bun", "pav", "pakora", "puff", "maggi")):
        return "Snacks"
    if any(w in lower for w in ("xerox", "print", "scan")):
        return "Printing"
    if any(w in lower for w in ("bind", "lamination", "notebook", "pen")):
        return "Stationery"
    if any(w in lower for w in ("stitch", "alter", "fitting", "hem", "zip")):
        return "Tailoring"
    if "food" in shop_category or "chai" in shop_category:
        return "Specials"
    return "Services"


def parse_explicit_intake_items(
    voice_transcript: str,
    category: str,
    language: str,
) -> Tuple[List[dict], str]:
    """Parse explicitly priced items and timings from a voice transcript without preset fallback."""
    timings = _extract_timings(voice_transcript or "")
    items: List[dict] = []

    if voice_transcript:
        # Remove timing phrase before splitting items
        cleaned = re.sub(
            r"(?:open\s*)?\d{1,2}(?::\d{2})?\s*(?:am|pm)\s*(?:to|-|–)\s*\d{1,2}(?::\d{2})?\s*(?:am|pm)",
            "",
            voice_transcript,
            flags=re.IGNORECASE,
        )
        segments = [seg.strip() for seg in re.split(r"[,;\n]+", cleaned) if seg.strip()]
        price_pattern = re.compile(
            r"^(?:rs\.?|inr|₹)?\s*(.+?)\s+(?:rs\.?|inr|₹)?\s*(\d+)\s*(?:rupees|rs\.?|inr|₹|/-)?$",
            re.IGNORECASE,
        )
        for idx, seg in enumerate(segments):
            match = price_pattern.match(seg)
            if not match:
                continue
            raw_name = re.sub(r"\s+", " ", match.group(1)).strip(" -:")
            price = int(match.group(2))
            if not raw_name:
                continue
            item_name = raw_name.title() if raw_name.islower() else raw_name
            items.append(
                {
                    "name": item_name,
                    "local_name": _infer_local_name(item_name, language),
                    "price_inr": price,
                    "category": _infer_category(item_name, category),
                    "in_stock": True,
                    "is_popular": idx < 2,
                }
            )

    return items, timings


def parse_intake_menu(
    voice_transcript: str,
    menu_image_hint: Optional[str],
    category: str,
    language: str,
) -> Tuple[List[dict], str]:
    """Parse voice transcript & image hints into structured menu items + timings, with preset fallback."""
    items, timings = parse_explicit_intake_items(voice_transcript, category, language)

    if not items:
        preset = IMAGE_HINT_PRESETS.get(menu_image_hint or "") or IMAGE_HINT_PRESETS["handwritten_board_darshini"]
        for entry in preset:
            items.append(
                {
                    "name": entry["name"],
                    "local_name": _infer_local_name(entry["name"], language),
                    "price_inr": entry["price_inr"],
                    "category": entry["category"],
                    "in_stock": True,
                    "is_popular": entry["is_popular"],
                }
            )

    return items, timings


def apply_voice_update(voice_command: str, existing_items: list, language: str = "kn") -> Tuple[List[str], List[dict]]:
    """
    Parse vendor voice update command like:
    'Masala Dosa 60 rupees, Filter Coffee out of stock'
    Returns (updated_item_names, new_items_to_create).
    """
    updated_names: List[str] = []
    new_items: List[dict] = []

    segments = [seg.strip() for seg in re.split(r"[,;\n]+", voice_command) if seg.strip()]
    out_of_stock_kw = ("out of stock", "sold out", "unavailable", "khatam", "illa", "band")
    in_stock_kw = ("in stock", "available", "back in stock", "ready")

    for seg in segments:
        lower_seg = seg.lower()
        stock_change: Optional[bool] = None
        cleaned_seg = seg

        for kw in out_of_stock_kw:
            if kw in lower_seg:
                stock_change = False
                cleaned_seg = re.sub(re.escape(kw), "", cleaned_seg, flags=re.IGNORECASE).strip()
                break

        if stock_change is None:
            for kw in in_stock_kw:
                if kw in lower_seg:
                    stock_change = True
                    cleaned_seg = re.sub(re.escape(kw), "", cleaned_seg, flags=re.IGNORECASE).strip()
                    break

        price_match = re.search(r"(?:rs\.?|inr|₹)?\s*(\d+)\s*(?:rupees|rs\.?|inr|₹|/-)?$", cleaned_seg, re.IGNORECASE)
        new_price: Optional[int] = None
        if price_match:
            new_price = int(price_match.group(1))
            item_query = cleaned_seg[: price_match.start()].strip(" -:")
        else:
            item_query = cleaned_seg.strip(" -:")

        if not item_query:
            continue

        matched_item = None
        q_lower = item_query.lower()
        for item in existing_items:
            if item.name.lower() == q_lower or q_lower in item.name.lower() or item.name.lower() in q_lower:
                matched_item = item
                break

        if matched_item is not None:
            changed = False
            if new_price is not None and matched_item.price_inr != new_price:
                matched_item.price_inr = new_price
                changed = True
            if stock_change is not None and matched_item.in_stock != stock_change:
                matched_item.in_stock = stock_change
                changed = True
            elif stock_change is not None:
                # Even if already set, acknowledge explicit stock command
                changed = True
            if changed and matched_item.name not in updated_names:
                updated_names.append(matched_item.name)
        elif new_price is not None:
            title_name = item_query.title() if item_query.islower() else item_query
            new_items.append(
                {
                    "name": title_name,
                    "local_name": _infer_local_name(title_name, language),
                    "price_inr": new_price,
                    "category": _infer_category(title_name, ""),
                    "in_stock": True if stock_change is None else stock_change,
                    "is_popular": False,
                }
            )
            updated_names.append(title_name)

    return updated_names, new_items


def build_whatsapp_url(whatsapp_number: str, message: str) -> str:
    digits = re.sub(r"\D", "", whatsapp_number)
    return f"https://wa.me/{digits}?text={quote(message)}"


def build_upi_url(upi_id: str, shop_name: str, amount_inr: Optional[int] = None) -> str:
    base = f"upi://pay?pa={quote(upi_id)}&pn={quote(shop_name)}"
    if amount_inr is not None and amount_inr > 0:
        base += f"&am={amount_inr}"
    return f"{base}&cu=INR"
