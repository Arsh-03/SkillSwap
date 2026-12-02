import hashlib
from collections import defaultdict
from datetime import datetime, timezone
from typing import Dict, List, Optional, Set

from fastapi import APIRouter, Depends, File, Form, Query, Response, UploadFile, WebSocket, WebSocketDisconnect, status
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.core.auth import (
    clear_session_cookie,
    create_user_session,
    get_current_user,
    get_logout_session,
    get_ws_user,
    require_role,
    set_session_cookie,
)
from app.core.config import settings
from app.core.exceptions import APIError
from app.db.database import AsyncSessionLocal, get_db
from app.services.supabase_storage import upload_deliverable
from app.models.models import ChatMessage, ChatThread, MenuItem, Order, Shop, Sprint, SwipeAction, User, UserSession
from app.schemas.schemas import (
    AuthLoginRequest,
    AuthSessionResponse,
    AuthUserOut,
    ChatMessageCreateRequest,
    ChatMessageOut,
    ChatMessagesResponse,
    ChatThreadOut,
    ContractInitiateResponse,
    ContractSignRequest,
    ContractSignResponse,
    FeedCardOut,
    FeedResponse,
    IntakeScaffoldRequest,
    IntakeScaffoldResponse,
    LogoutResponse,
    MenuItemOut,
    OrderCreateRequest,
    OrderCreateResponse,
    ProfileResponse,
    ShippedShopEndorsement,
    ShopDetailResponse,
    ShopListItem,
    ShopOut,
    SprintClaimRequest,
    SprintOut,
    SprintPatchRequest,
    SprintTask,
    SwipeRequest,
    SwipeResponse,
    VoiceUpdateRequest,
    VoiceUpdateResponse,
    WorksResponse,
)
from app.services.ai_scanner import (
    DEFAULT_SPRINT_TASKS,
    apply_voice_update,
    build_upi_url,
    build_whatsapp_url,
    parse_explicit_intake_items,
    parse_intake_menu,
    slugify_shop_name,
)
from app.services.gemini_pool import (
    answer_ai_tag,
    evaluate_chat_for_contract,
    extract_menu_and_timings_with_ai,
    normalize_indian_transcript,
    preprocess_voice_and_requirements,
    voice_pool,
)

router = APIRouter()


class ChatConnectionManager:
    """Room-scoped WebSocket manager isolating broadcasts strictly by chat_id."""

    def __init__(self) -> None:
        self.rooms: Dict[str, Set[WebSocket]] = defaultdict(set)

    async def connect(self, chat_id: str, websocket: WebSocket) -> None:
        await websocket.accept()
        self.rooms[chat_id].add(websocket)

    def disconnect(self, chat_id: str, websocket: WebSocket) -> None:
        if chat_id in self.rooms:
            self.rooms[chat_id].discard(websocket)
            if not self.rooms[chat_id]:
                del self.rooms[chat_id]

    async def broadcast(self, chat_id: str, payload: dict) -> None:
        sockets = list(self.rooms.get(chat_id, ()))
        for ws in sockets:
            try:
                await ws.send_json(payload)
            except Exception:
                self.disconnect(chat_id, ws)


chat_ws_manager = ChatConnectionManager()


async def _maybe_trigger_ai_reply(
    db: AsyncSession,
    chat_id: str,
    user_content: str,
    reply_to_ai: bool,
) -> None:
    """Trigger AI Co-Founder ONLY if @ai is tagged, user replied to AI, or contract is gathering_info."""
    tagged = "@ai" in user_content.lower()
    res = await db.execute(
        select(ChatThread)
        .options(selectinload(ChatThread.shop), selectinload(ChatThread.messages))
        .where(ChatThread.id == chat_id)
    )
    chat = res.scalar_one_or_none()
    if chat is None or chat.status == "closed":
        return

    if not tagged and not reply_to_ai:
        return

    msg_dicts = [{"sender_role": m.sender_role, "content": m.content} for m in chat.messages]

    if chat.contract_status == "gathering_info":
        evaluation = await evaluate_chat_for_contract(
            shop_name=chat.shop.name,
            owner_name=chat.shop.owner_name,
            requirements_md=chat.shop.requirements_md,
            student_name=chat.student_name,
            student_github=chat.student_github,
            messages=msg_dicts,
            existing_price=chat.agreed_price_inr,
            existing_deadline=chat.agreed_deadline,
        )
        chat.contract_status = evaluation["contract_status"]
        if evaluation.get("agreed_price_inr") is not None:
            chat.agreed_price_inr = evaluation["agreed_price_inr"]
        if evaluation.get("agreed_deadline"):
            chat.agreed_deadline = evaluation["agreed_deadline"]
        if evaluation.get("contract_md"):
            chat.contract_md = evaluation["contract_md"]
        ai_text = evaluation["ai_message"]
        contract_changed = True
    else:
        ai_text = await answer_ai_tag(
            shop_name=chat.shop.name,
            owner_name=chat.shop.owner_name,
            requirements_md=chat.shop.requirements_md,
            student_github=chat.student_github,
            messages=msg_dicts,
            user_message=user_content,
        )
        contract_changed = False

    ai_msg = ChatMessage(
        chat_id=chat.id,
        sender_role="ai_cofounder",
        content=ai_text,
    )
    db.add(ai_msg)
    await db.commit()
    await db.refresh(ai_msg)

    ai_out = ChatMessageOut.model_validate(ai_msg)
    await chat_ws_manager.broadcast(
        chat.id,
        {"type": "message", "chat_id": chat.id, "message": ai_out.model_dump(mode="json")},
    )
    if contract_changed:
        await chat_ws_manager.broadcast(
            chat.id,
            {"type": "contract_update", "chat_id": chat.id},
        )
MAX_CONCURRENT_CHATS_PER_SHOP = 3


def _sprint_to_out(sprint: Sprint, shop: Optional[Shop] = None) -> SprintOut:
    target_shop = shop or sprint.shop
    return SprintOut(
        id=sprint.id,
        shop_id=sprint.shop_id,
        shop_name=target_shop.name if target_shop else None,
        shop_slug=target_shop.slug if target_shop else None,
        location_area=target_shop.location_area if target_shop else None,
        team_name=sprint.team_name,
        student_1_name=sprint.student_1_name,
        student_1_github=sprint.student_1_github,
        student_2_name=sprint.student_2_name,
        student_2_github=sprint.student_2_github,
        tasks=[SprintTask(**t) for t in (sprint.tasks_json or [])],
        status=sprint.status,
        badge_hash=sprint.badge_hash,
        claimed_at=sprint.claimed_at,
        completed_at=sprint.completed_at,
    )


def _chat_to_out(chat: ChatThread, shop: Optional[Shop] = None) -> ChatThreadOut:
    target_shop = shop or chat.shop
    last_msg = chat.messages[-1].content if chat.messages else None
    return ChatThreadOut(
        id=chat.id,
        shop_id=chat.shop_id,
        shop_name=target_shop.name if target_shop else None,
        shop_slug=target_shop.slug if target_shop else None,
        shop_category=target_shop.category if target_shop else None,
        shop_owner_name=target_shop.owner_name if target_shop else None,
        student_name=chat.student_name,
        student_github=chat.student_github,
        student_college=chat.student_college,
        student_distance_km=chat.student_distance_km,
        student_shipped_count=chat.student_shipped_count,
        status=chat.status,
        contract_status=chat.contract_status,
        contract_md=chat.contract_md,
        agreed_price_inr=chat.agreed_price_inr,
        agreed_deadline=chat.agreed_deadline,
        vendor_signed=chat.vendor_signed,
        student_signed=chat.student_signed,
        created_at=chat.created_at,
        last_message=last_msg,
    )


def _shop_to_feed_card(shop: Shop, is_bucketed: bool = False) -> FeedCardOut:
    active_chats = sum(1 for c in shop.chat_threads if c.status == "active")
    latest_sprint = shop.sprints[0] if shop.sprints else None
    base_data = ShopOut.model_validate(shop).model_dump()
    return FeedCardOut(
        **base_data,
        menu_items=[MenuItemOut.model_validate(m) for m in shop.menu_items],
        active_chat_count=active_chats,
        max_chats=MAX_CONCURRENT_CHATS_PER_SHOP,
        is_bucketed=is_bucketed,
        sprint_status=latest_sprint.status if latest_sprint else None,
    )


async def _unique_slug(db: AsyncSession, base_slug: str) -> str:
    candidate = base_slug
    counter = 2
    while True:
        exists = await db.execute(select(Shop.id).where(Shop.slug == candidate))
        if exists.scalar_one_or_none() is None:
            return candidate
        candidate = f"{base_slug}-{counter}"
        counter += 1


async def _count_shipped_for_student(db: AsyncSession, github_handle: str) -> int:
    sprints_res = await db.execute(
        select(Sprint).where(
            Sprint.status == "completed",
            (Sprint.student_1_github == github_handle) | (Sprint.student_2_github == github_handle),
        )
    )
    chats_res = await db.execute(
        select(ChatThread).where(
            ChatThread.status == "awarded",
            ChatThread.student_github == github_handle,
        )
    )
    shop_ids = {s.shop_id for s in sprints_res.scalars().all()} | {c.shop_id for c in chats_res.scalars().all()}
    return len(shop_ids)


# --- Auth Endpoints (Login, Session Check, Idempotent Logout) ---


def _build_initials(name: str, fallback: str = "SS") -> str:
    parts = [p[0].upper() for p in name.strip().split() if p]
    return "".join(parts[:2]) or fallback


def _authorize_chat_participant(chat: ChatThread, user: User) -> None:
    """Enforce chat-level authorization for student participant or shop vendor."""
    if user.role == "student":
        if chat.student_github != user.github_handle:
            raise APIError(
                status.HTTP_403_FORBIDDEN,
                "You are not authorized to access this chat thread.",
                "FORBIDDEN_CHAT_ACCESS",
            )
        return
    if user.role == "vendor":
        if chat.shop is not None and chat.shop.owner_user_id is not None and chat.shop.owner_user_id != user.id:
            raise APIError(
                status.HTTP_403_FORBIDDEN,
                "You are not authorized to access another vendor's chat thread.",
                "FORBIDDEN_CHAT_ACCESS",
            )
        return
    raise APIError(status.HTTP_403_FORBIDDEN, "Unauthorized role.", "FORBIDDEN_ROLE")


@router.post("/auth/login", response_model=AuthSessionResponse)
async def login_user(
    payload: AuthLoginRequest,
    response: Response,
    db: AsyncSession = Depends(get_db),
) -> AuthSessionResponse:
    """Authenticate student/vendor user, persist User record, and issue HttpOnly session cookie."""
    if payload.provider == "phone":
        clean_phone = (payload.phone or "").strip()
        if len(clean_phone) < 10:
            raise APIError(status.HTTP_400_BAD_REQUEST, "Enter a valid 10-digit phone number.", "INVALID_PHONE")
        if (payload.otp_code or "").strip() != settings.DEMO_OTP_CODE:
            raise APIError(status.HTTP_401_UNAUTHORIZED, "Invalid OTP code.", "INVALID_OTP")
    else:
        clean_phone = (payload.phone or "").strip() or None

    clean_name = payload.name.strip()
    clean_handle = (
        "vendor-verified"
        if payload.role == "vendor"
        else (payload.github_handle.strip().lstrip("@") or "maazkole")
    )
    clean_email = (payload.email or "").strip() or None
    initials = (payload.avatar_initials or "").strip() or _build_initials(clean_name, "ST" if payload.role == "student" else "VN")

    user_stmt = select(User).where(User.role == payload.role, User.provider == payload.provider)
    if payload.provider == "phone" and clean_phone:
        user_stmt = user_stmt.where(User.phone == clean_phone)
    elif clean_email:
        user_stmt = user_stmt.where(User.email == clean_email)
    else:
        user_stmt = user_stmt.where(User.github_handle == clean_handle, User.name == clean_name)

    existing_user = (await db.execute(user_stmt.limit(1))).scalar_one_or_none()
    if existing_user is None:
        user = User(
            name=clean_name,
            role=payload.role,
            provider=payload.provider,
            github_handle=clean_handle,
            email=clean_email,
            phone=clean_phone,
            college=payload.college.strip() or "KLS Gogte Institute of Technology, Belagavi",
            avatar_url=payload.avatar_url,
            avatar_initials=initials,
            business_name=payload.business_name,
            business_address=payload.business_address,
            shop_slug=payload.shop_slug,
        )
        db.add(user)
        await db.commit()
        await db.refresh(user)
    else:
        existing_user.name = clean_name
        existing_user.github_handle = clean_handle
        existing_user.college = payload.college.strip() or existing_user.college
        existing_user.avatar_initials = initials
        if payload.avatar_url is not None:
            existing_user.avatar_url = payload.avatar_url
        if payload.business_name is not None:
            existing_user.business_name = payload.business_name
        if payload.business_address is not None:
            existing_user.business_address = payload.business_address
        if payload.shop_slug is not None:
            existing_user.shop_slug = payload.shop_slug
        await db.commit()
        await db.refresh(existing_user)
        user = existing_user

    raw_token, session = await create_user_session(db, user)
    set_session_cookie(response, raw_token)
    return AuthSessionResponse(
        user=AuthUserOut.model_validate(user),
        expires_at=session.expires_at,
        session_token=raw_token,
    )


@router.get("/auth/me", response_model=AuthUserOut)
async def get_authenticated_user(
    current_user: User = Depends(get_current_user),
) -> AuthUserOut:
    """Return the currently authenticated user's profile."""
    return AuthUserOut.model_validate(current_user)


@router.post("/auth/logout", response_model=LogoutResponse)
async def logout_user(
    response: Response,
    session: UserSession = Depends(get_logout_session),
    db: AsyncSession = Depends(get_db),
) -> LogoutResponse:
    """Idempotently revoke the server-side session and clear the HttpOnly cookie."""
    if session.revoked_at is None:
        session.revoked_at = datetime.now(timezone.utc)
        await db.commit()
    clear_session_cookie(response)
    return LogoutResponse()


# --- v2 Swipe Feed, Works, Chat, Contract & Profile Endpoints ---


@router.get("/feed", response_model=FeedResponse)
async def get_swipe_feed(
    student_github: str = Query(default="maazkole"),
    radius_km: Optional[int] = Query(default=None, ge=1, le=50),
    category: Optional[str] = Query(default=None),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> FeedResponse:
    """Mobile Swipe Deck feed with Rapido-style expanding radius (2km -> 5km -> 10km)."""
    effective_github = current_user.github_handle if current_user.role == "student" else student_github
    stmt = (
        select(Shop)
        .options(selectinload(Shop.menu_items), selectinload(Shop.chat_threads), selectinload(Shop.sprints))
        .where(Shop.status != "live")
        .order_by(Shop.distance_km.asc(), Shop.created_at.desc())
    )
    if category:
        stmt = stmt.where(Shop.category == category)

    shops = (await db.execute(stmt)).scalars().all()

    swipes_res = await db.execute(
        select(SwipeAction)
        .where(SwipeAction.student_github == effective_github)
        .order_by(SwipeAction.created_at.asc())
    )
    latest_swipe_by_shop: Dict[str, str] = {}
    for sw in swipes_res.scalars().all():
        latest_swipe_by_shop[sw.shop_id] = sw.action

    active_chat_count_res = await db.execute(
        select(func.count(ChatThread.id)).where(
            ChatThread.student_github == effective_github,
            ChatThread.status == "active",
        )
    )
    student_active_chats = int(active_chat_count_res.scalar() or 0)

    eligible_cards: List[FeedCardOut] = []
    bucket_count = 0
    for shop in shops:
        last_action = latest_swipe_by_shop.get(shop.id)
        if last_action == "down":
            bucket_count += 1
        if last_action in ("left", "right"):
            continue
        has_chat = any(c.student_github == effective_github and c.status in ("active", "awarded") for c in shop.chat_threads)
        if has_chat:
            continue
        eligible_cards.append(_shop_to_feed_card(shop, is_bucketed=(last_action == "down")))

    radius_stages = [2, 5, 10]
    if radius_km is not None:
        filtered = [c for c in eligible_cards if c.radius_km_stage <= radius_km or c.distance_km <= radius_km]
        chosen_radius = radius_km
    else:
        filtered = []
        chosen_radius = 10
        for stage in radius_stages:
            stage_cards = [c for c in eligible_cards if c.radius_km_stage <= stage or c.distance_km <= stage]
            if stage_cards:
                filtered = stage_cards
                chosen_radius = stage
                break

    return FeedResponse(
        current_radius_km=chosen_radius,
        radius_stages=radius_stages,
        items=filtered,
        total_available=len(eligible_cards),
        active_chat_count=student_active_chats,
        bucket_count=bucket_count,
    )


@router.post("/feed/{shop_id}/swipe", response_model=SwipeResponse)
async def swipe_shop(
    shop_id: str,
    payload: SwipeRequest,
    current_user: User = Depends(require_role("student")),
    db: AsyncSession = Depends(get_db),
) -> SwipeResponse:
    """Record right (open chat up to 3 max), left (skip), down (bucket), or undo last swipe."""
    student_github = current_user.github_handle
    student_name = current_user.name
    shop_res = await db.execute(
        select(Shop).options(selectinload(Shop.chat_threads)).where(Shop.id == shop_id)
    )
    shop = shop_res.scalar_one_or_none()
    if shop is None:
        raise APIError(status.HTTP_404_NOT_FOUND, "Shop not found", "SHOP_NOT_FOUND")

    if payload.action == "undo":
        last_swipe_res = await db.execute(
            select(SwipeAction)
            .where(SwipeAction.shop_id == shop_id, SwipeAction.student_github == student_github)
            .order_by(SwipeAction.created_at.desc())
            .limit(1)
        )
        last_swipe = last_swipe_res.scalar_one_or_none()
        if last_swipe is None:
            raise APIError(status.HTTP_404_NOT_FOUND, "No swipe action to undo", "SWIPE_NOT_FOUND")

        undone = last_swipe.action
        await db.delete(last_swipe)

        if undone == "right":
            chat_res = await db.execute(
                select(ChatThread).where(
                    ChatThread.shop_id == shop_id,
                    ChatThread.student_github == student_github,
                    ChatThread.status == "active",
                    ChatThread.contract_status == "none",
                )
            )
            uncontracted = chat_res.scalar_one_or_none()
            if uncontracted is not None:
                await db.delete(uncontracted)

        await db.commit()
        return SwipeResponse(
            action="undo",
            shop_id=shop_id,
            undone_action=undone,
            message=f"Undid '{undone}' swipe for {shop.name}.",
        )

    if payload.action in ("left", "down"):
        db.add(SwipeAction(shop_id=shop_id, student_github=student_github, action=payload.action))
        await db.commit()
        label = "Saved to your Bucket" if payload.action == "down" else "Skipped"
        return SwipeResponse(
            action=payload.action,
            shop_id=shop_id,
            message=f"{label}: {shop.name}",
        )

    # action == "right" -> open or return ChatThread (max 3 active per shop)
    existing_chat = next(
        (c for c in shop.chat_threads if c.student_github == student_github and c.status == "active"),
        None,
    )
    if existing_chat is not None:
        await db.refresh(existing_chat, ["messages", "shop"])
        return SwipeResponse(
            action="right",
            shop_id=shop_id,
            chat_thread=_chat_to_out(existing_chat, shop),
            message=f"Resumed existing chat with {shop.owner_name}.",
        )

    active_count = sum(1 for c in shop.chat_threads if c.status == "active")
    if active_count >= MAX_CONCURRENT_CHATS_PER_SHOP:
        raise APIError(
            status.HTTP_409_CONFLICT,
            f"Maximum {MAX_CONCURRENT_CHATS_PER_SHOP} concurrent student chats reached for {shop.name}",
            "MAX_ACTIVE_CHATS_REACHED",
        )

    shipped_count = await _count_shipped_for_student(db, student_github)
    db.add(SwipeAction(shop_id=shop_id, student_github=student_github, action="right"))

    chat = ChatThread(
        shop_id=shop_id,
        student_name=student_name or student_github,
        student_github=student_github,
        student_college=current_user.college or payload.student_college or "KLS Gogte Institute of Technology, Belagavi",
        student_distance_km=payload.student_distance_km,
        student_shipped_count=shipped_count,
        status="active",
        contract_status="none",
    )
    db.add(chat)
    await db.commit()
    await db.refresh(chat, ["messages", "shop"])

    return SwipeResponse(
        action="right",
        shop_id=shop_id,
        chat_thread=_chat_to_out(chat, shop),
        message=f"Opened chat slot {active_count + 1}/{MAX_CONCURRENT_CHATS_PER_SHOP} with {shop.name}.",
    )


@router.get("/works", response_model=WorksResponse)
async def get_current_works(
    student_github: Optional[str] = Query(default=None),
    github_handle: Optional[str] = Query(default=None),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> WorksResponse:
    """Return active concurrent chats, saved Bucket items, and awarded contracts."""
    chat_stmt = (
        select(ChatThread)
        .join(Shop, ChatThread.shop_id == Shop.id)
        .options(selectinload(ChatThread.shop), selectinload(ChatThread.messages))
        .order_by(ChatThread.created_at.desc())
    )
    target_handle: Optional[str] = None
    if current_user.role == "student":
        target_handle = current_user.github_handle
        chat_stmt = chat_stmt.where(ChatThread.student_github == target_handle)
    else:
        chat_stmt = chat_stmt.where(
            (Shop.owner_user_id == current_user.id) | (Shop.owner_user_id.is_(None))
        )

    chats = (await db.execute(chat_stmt)).scalars().all()
    active_chats = [_chat_to_out(c) for c in chats if c.status == "active"]
    awarded_contracts = [_chat_to_out(c) for c in chats if c.contract_status == "signed" or c.status == "awarded"]

    bucketed_shops: List[FeedCardOut] = []
    if current_user.role == "student" and target_handle:
        swipes_res = await db.execute(
            select(SwipeAction)
            .where(SwipeAction.student_github == target_handle)
            .order_by(SwipeAction.created_at.asc())
        )
        latest_by_shop: Dict[str, str] = {}
        for sw in swipes_res.scalars().all():
            latest_by_shop[sw.shop_id] = sw.action

        bucket_ids = [sid for sid, act in latest_by_shop.items() if act == "down"]
        if bucket_ids:
            shops_res = await db.execute(
                select(Shop)
                .options(selectinload(Shop.menu_items), selectinload(Shop.chat_threads), selectinload(Shop.sprints))
                .where(Shop.id.in_(bucket_ids))
            )
            bucketed_shops = [_shop_to_feed_card(s, is_bucketed=True) for s in shops_res.scalars().all()]

    return WorksResponse(
        active_chats=active_chats,
        bucketed_shops=bucketed_shops,
        awarded_contracts=awarded_contracts,
    )


@router.get("/chats/{chat_id}/messages", response_model=ChatMessagesResponse)
async def get_chat_messages(
    chat_id: str,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> ChatMessagesResponse:
    """Fetch chat messages and AI contract state for a thread."""
    res = await db.execute(
        select(ChatThread)
        .options(selectinload(ChatThread.shop), selectinload(ChatThread.messages))
        .where(ChatThread.id == chat_id)
    )
    chat = res.scalar_one_or_none()
    if chat is None:
        raise APIError(status.HTTP_404_NOT_FOUND, "Chat thread not found", "CHAT_NOT_FOUND")
    _authorize_chat_participant(chat, current_user)

    return ChatMessagesResponse(
        chat=_chat_to_out(chat, chat.shop),
        shop=ShopOut.model_validate(chat.shop),
        messages=[ChatMessageOut.model_validate(m) for m in chat.messages],
    )


@router.post(
    "/chats/{chat_id}/messages",
    response_model=ChatMessageOut,
    status_code=status.HTTP_201_CREATED,
)
async def post_chat_message(
    chat_id: str,
    payload: ChatMessageCreateRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> ChatMessageOut:
    """Send a chat message as student or vendor."""
    res = await db.execute(
        select(ChatThread).options(selectinload(ChatThread.shop)).where(ChatThread.id == chat_id)
    )
    chat = res.scalar_one_or_none()
    if chat is None:
        raise APIError(status.HTTP_404_NOT_FOUND, "Chat thread not found", "CHAT_NOT_FOUND")
    _authorize_chat_participant(chat, current_user)
    if payload.sender_role != current_user.role:
        raise APIError(
            status.HTTP_403_FORBIDDEN,
            "Cannot send messages on behalf of another role.",
            "FORBIDDEN_ROLE",
        )
    if chat.status == "closed":
        raise APIError(status.HTTP_409_CONFLICT, "Chat thread is closed", "CHAT_CLOSED")

    msg = ChatMessage(
        chat_id=chat.id,
        sender_role=current_user.role,
        content=payload.content.strip(),
    )
    db.add(msg)
    await db.commit()
    await db.refresh(msg)
    out = ChatMessageOut.model_validate(msg)
    await chat_ws_manager.broadcast(
        chat.id,
        {"type": "message", "chat_id": chat.id, "message": out.model_dump(mode="json")},
    )
    await _maybe_trigger_ai_reply(
        db, chat.id, payload.content, payload.reply_to_ai
    )
    return out


@router.post("/chats/{chat_id}/contract/initiate", response_model=ContractInitiateResponse)
async def initiate_contract(
    chat_id: str,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> ContractInitiateResponse:
    """AI Co-Founder reads chat + requirements.md, asks missing Q&A or drafts Micro-Contract."""
    res = await db.execute(
        select(ChatThread)
        .options(selectinload(ChatThread.shop), selectinload(ChatThread.messages))
        .where(ChatThread.id == chat_id)
    )
    chat = res.scalar_one_or_none()
    if chat is None:
        raise APIError(status.HTTP_404_NOT_FOUND, "Chat thread not found", "CHAT_NOT_FOUND")
    _authorize_chat_participant(chat, current_user)
    if chat.status == "closed":
        raise APIError(status.HTTP_409_CONFLICT, "Chat thread is closed", "CHAT_CLOSED")

    msg_dicts = [{"sender_role": m.sender_role, "content": m.content} for m in chat.messages]
    evaluation = await evaluate_chat_for_contract(
        shop_name=chat.shop.name,
        owner_name=chat.shop.owner_name,
        requirements_md=chat.shop.requirements_md,
        student_name=chat.student_name,
        student_github=chat.student_github,
        messages=msg_dicts,
        existing_price=chat.agreed_price_inr,
        existing_deadline=chat.agreed_deadline,
    )

    chat.contract_status = evaluation["contract_status"]
    if evaluation.get("agreed_price_inr") is not None:
        chat.agreed_price_inr = evaluation["agreed_price_inr"]
    if evaluation.get("agreed_deadline"):
        chat.agreed_deadline = evaluation["agreed_deadline"]
    if evaluation.get("contract_md"):
        chat.contract_md = evaluation["contract_md"]

    ai_msg = ChatMessage(
        chat_id=chat.id,
        sender_role="ai_cofounder",
        content=evaluation["ai_message"],
    )
    db.add(ai_msg)
    await db.commit()
    await db.refresh(ai_msg)
    await db.refresh(chat, ["messages", "shop"])

    ai_out = ChatMessageOut.model_validate(ai_msg)
    await chat_ws_manager.broadcast(
        chat.id,
        {"type": "message", "chat_id": chat.id, "message": ai_out.model_dump(mode="json")},
    )
    return ContractInitiateResponse(
        chat=_chat_to_out(chat, chat.shop),
        new_message=ai_out,
        missing_fields=evaluation.get("missing_fields", []),
    )


@router.post("/chats/{chat_id}/contract/sign", response_model=ContractSignResponse)
async def sign_contract(
    chat_id: str,
    payload: ContractSignRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> ContractSignResponse:
    """Vendor or student e-signs the drafted Micro-Contract. Both signatures lock the gig."""
    res = await db.execute(
        select(ChatThread)
        .options(selectinload(ChatThread.shop), selectinload(ChatThread.messages))
        .where(ChatThread.id == chat_id)
    )
    chat = res.scalar_one_or_none()
    if chat is None:
        raise APIError(status.HTTP_404_NOT_FOUND, "Chat thread not found", "CHAT_NOT_FOUND")
    _authorize_chat_participant(chat, current_user)
    if payload.party != current_user.role:
        raise APIError(
            status.HTTP_403_FORBIDDEN,
            f"Only a {payload.party} account can sign as {payload.party}.",
            "FORBIDDEN_ROLE",
        )
    if chat.contract_status not in ("drafted", "signed"):
        raise APIError(
            status.HTTP_409_CONFLICT,
            "Contract must be drafted before signing",
            "CONTRACT_NOT_DRAFTED",
        )

    if payload.party == "vendor":
        chat.vendor_signed = True
    else:
        chat.student_signed = True

    closed_count = 0
    if chat.vendor_signed and chat.student_signed:
        chat.contract_status = "signed"
        chat.status = "awarded"
        if chat.shop:
            chat.shop.status = "sprint_active"

        competing_res = await db.execute(
            select(ChatThread).where(
                ChatThread.shop_id == chat.shop_id,
                ChatThread.id != chat.id,
                ChatThread.status == "active",
            )
        )
        for other in competing_res.scalars().all():
            other.status = "closed"
            closed_count += 1
            db.add(
                ChatMessage(
                    chat_id=other.id,
                    sender_role="ai_cofounder",
                    content=f"This gig for {chat.shop.name} has been awarded to another builder. Check your Feed for nearby shops!",
                )
            )

        db.add(
            ChatMessage(
                chat_id=chat.id,
                sender_role="ai_cofounder",
                content=f"Both parties have e-signed! Gig is now LOCKED for @{chat.student_github}.",
            )
        )
        if chat.contract_md:
            await upload_deliverable(
                f"contracts/{chat.id}/micro-contract.md",
                chat.contract_md.encode("utf-8"),
                "text/markdown",
            )

    await db.commit()
    await db.refresh(chat, ["messages", "shop"])

    await chat_ws_manager.broadcast(
        chat.id,
        {"type": "contract_update", "chat_id": chat.id},
    )
    return ContractSignResponse(
        chat=_chat_to_out(chat, chat.shop),
        shop_status=chat.shop.status if chat.shop else "sprint_active",
        competing_chats_closed=closed_count,
    )


@router.websocket("/ws/chats/{chat_id}")
async def chat_websocket(websocket: WebSocket, chat_id: str) -> None:
    """Real-time chat WebSocket strictly scoped to an authenticated participant of a chat_id room."""
    async with AsyncSessionLocal() as db:
        ws_user = await get_ws_user(websocket, db)
        if ws_user is None:
            await websocket.close(code=4401)
            return
        res = await db.execute(
            select(ChatThread).options(selectinload(ChatThread.shop)).where(ChatThread.id == chat_id)
        )
        chat = res.scalar_one_or_none()
        if chat is None:
            await websocket.close(code=4404)
            return
        try:
            _authorize_chat_participant(chat, ws_user)
        except APIError:
            await websocket.close(code=4403)
            return
        ws_role = ws_user.role

    await chat_ws_manager.connect(chat_id, websocket)
    try:
        while True:
            data = await websocket.receive_json()
            content = str(data.get("content", "")).strip()
            if not content:
                continue

            async with AsyncSessionLocal() as db:
                res = await db.execute(select(ChatThread).where(ChatThread.id == chat_id))
                chat = res.scalar_one_or_none()
                if chat is None or chat.status == "closed":
                    continue
                msg = ChatMessage(
                    chat_id=chat_id,
                    sender_role=ws_role,
                    content=content,
                )
                db.add(msg)
                await db.commit()
                await db.refresh(msg)
                out = ChatMessageOut.model_validate(msg)

            await chat_ws_manager.broadcast(
                chat_id,
                {"type": "message", "chat_id": chat_id, "message": out.model_dump(mode="json")},
            )
            reply_to_ai = bool(data.get("reply_to_ai", False))
            async with AsyncSessionLocal() as db:
                await _maybe_trigger_ai_reply(db, chat_id, content, reply_to_ai)
    except WebSocketDisconnect:
        chat_ws_manager.disconnect(chat_id, websocket)
    except Exception:
        chat_ws_manager.disconnect(chat_id, websocket)


@router.post("/chats/{chat_id}/deliverables", status_code=status.HTTP_201_CREATED)
async def upload_chat_deliverable(
    chat_id: str,
    sender_role: str = Form(default="student"),
    file: UploadFile = File(...),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> dict:
    """Upload a chat deliverable file to Supabase Storage bucket and post link in chat."""
    res = await db.execute(
        select(ChatThread).options(selectinload(ChatThread.shop)).where(ChatThread.id == chat_id)
    )
    chat = res.scalar_one_or_none()
    if chat is None:
        raise APIError(status.HTTP_404_NOT_FOUND, "Chat thread not found", "CHAT_NOT_FOUND")
    _authorize_chat_participant(chat, current_user)
    if sender_role != current_user.role:
        raise APIError(
            status.HTTP_403_FORBIDDEN,
            "Cannot upload deliverables on behalf of another role.",
            "FORBIDDEN_ROLE",
        )

    raw_bytes = await file.read()
    filename = file.filename or "deliverable.bin"
    url = await upload_deliverable(
        f"chats/{chat_id}/{filename}",
        raw_bytes,
        file.content_type or "application/octet-stream",
    )
    msg = ChatMessage(
        chat_id=chat_id,
        sender_role=current_user.role,
        content=f"📎 Uploaded deliverable: **{filename}** ({url})",
    )
    db.add(msg)
    await db.commit()
    await db.refresh(msg)
    out = ChatMessageOut.model_validate(msg)
    await chat_ws_manager.broadcast(
        chat_id,
        {"type": "message", "chat_id": chat_id, "message": out.model_dump(mode="json")},
    )
    return {"url": url, "filename": filename, "message": out.model_dump(mode="json")}


@router.get("/profile/{github_handle}", response_model=ProfileResponse)
async def get_student_profile(
    github_handle: str,
    _: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> ProfileResponse:
    """Student profile, GitHub integration stats, shipped shops & endorsement badges."""
    sprints_res = await db.execute(
        select(Sprint)
        .options(selectinload(Sprint.shop))
        .where(
            Sprint.status == "completed",
            (Sprint.student_1_github == github_handle) | (Sprint.student_2_github == github_handle),
        )
    )
    chats_res = await db.execute(
        select(ChatThread)
        .options(selectinload(ChatThread.shop))
        .where(ChatThread.student_github == github_handle)
    )

    endorsements_by_shop: Dict[str, ShippedShopEndorsement] = {}
    display_name = github_handle
    college = "KLS Gogte Institute of Technology, Belagavi"

    for sp in sprints_res.scalars().all():
        if sp.student_1_github == github_handle and sp.student_1_name:
            display_name = sp.student_1_name
        elif sp.student_2_github == github_handle and sp.student_2_name:
            display_name = sp.student_2_name
        if sp.shop:
            endorsements_by_shop[sp.shop.id] = ShippedShopEndorsement(
                shop_id=sp.shop.id,
                shop_name=sp.shop.name,
                shop_slug=sp.shop.slug,
                category=sp.shop.category,
                location_area=sp.shop.location_area,
                owner_name=sp.shop.owner_name,
                badge_hash=sp.badge_hash,
                completed_at=sp.completed_at,
            )

    active_gigs = 0
    for ch in chats_res.scalars().all():
        if ch.student_name:
            display_name = ch.student_name
        if ch.student_college:
            college = ch.student_college
        if ch.status == "active":
            active_gigs += 1
        if ch.status == "awarded" and ch.shop and ch.shop.id not in endorsements_by_shop:
            endorsements_by_shop[ch.shop.id] = ShippedShopEndorsement(
                shop_id=ch.shop.id,
                shop_name=ch.shop.name,
                shop_slug=ch.shop.slug,
                category=ch.shop.category,
                location_area=ch.shop.location_area,
                owner_name=ch.shop.owner_name,
                badge_hash=f"gh-contract-{ch.id[:8]}",
                completed_at=ch.created_at,
            )

    shipped_list = list(endorsements_by_shop.values())
    badges = ["KLS GIT Campus Builder"]
    if shipped_list:
        badges.append("First Street Ship")
    if len(shipped_list) >= 2:
        badges.append("Belagavi Local Hero")

    seed_num = int(hashlib.sha256(github_handle.encode("utf-8")).hexdigest()[:6], 16)
    repos_count = 8 + (seed_num % 18)
    contributions = 120 + (seed_num % 340)

    return ProfileResponse(
        github_handle=github_handle,
        name=display_name,
        college=college,
        github_url=f"https://github.com/{github_handle}",
        avatar_url=f"https://avatars.githubusercontent.com/{github_handle}",
        repos_count=repos_count,
        contributions_last_year=contributions,
        shipped_count=len(shipped_list),
        active_gigs_count=active_gigs,
        badges=badges,
        shipped_shops=shipped_list,
    )


# --- Existing Intake, Shop, Voice Update, Order & Sprint Endpoints ---


@router.post("/intake/transcribe")
async def transcribe_intake_voice(
    audio: Optional[UploadFile] = File(None),
    language: str = Form("en"),
    shop_name: str = Form(""),
    owner_name: str = Form(""),
    draft_transcript: str = Form(""),
) -> dict:
    """Transcribe recorded vendor audio verbatim via Gemini (or clean draft fallback)."""
    audio_bytes = await audio.read() if audio is not None else b""
    mime_type = (audio.content_type if audio is not None else None) or "audio/webm"
    transcript, source = await voice_pool.transcribe_audio(
        audio_bytes=audio_bytes,
        mime_type=mime_type,
        language=language,
        shop_name=shop_name,
        owner_name=owner_name,
        draft_transcript=draft_transcript,
    )
    return {"transcript": transcript, "source": source}


@router.post(
    "/intake/scaffold",
    response_model=IntakeScaffoldResponse,
    status_code=status.HTTP_201_CREATED,
)
async def intake_scaffold(
    payload: IntakeScaffoldRequest,
    current_user: User = Depends(require_role("vendor")),
    db: AsyncSession = Depends(get_db),
) -> IntakeScaffoldResponse:
    """AI Smart Menu Scanner + Voice AI intake -> creates Shop, requirements.md, MenuItems & Sprint."""
    slug = await _unique_slug(db, slugify_shop_name(payload.shop_name))
    normalized_transcript = normalize_indian_transcript(payload.voice_transcript, payload.language)
    explicit_items, timings = parse_explicit_intake_items(
        voice_transcript=normalized_transcript or payload.voice_transcript,
        category=payload.category,
        language=payload.language,
    )
    if explicit_items:
        parsed_items = explicit_items
    else:
        fallback_items, fallback_timings = parse_intake_menu(
            voice_transcript=normalized_transcript or payload.voice_transcript,
            menu_image_hint=payload.menu_image_hint,
            category=payload.category,
            language=payload.language,
        )
        parsed_items, timings = await extract_menu_and_timings_with_ai(
            shop_name=payload.shop_name,
            category=payload.category,
            language=payload.language,
            voice_transcript=normalized_transcript or payload.voice_transcript,
            fallback_items=fallback_items,
            fallback_timings=fallback_timings,
        )

    _, requirements_md = await preprocess_voice_and_requirements(
        shop_name=payload.shop_name,
        category=payload.category,
        owner_name=payload.owner_name,
        location_area=payload.location_area,
        latitude=payload.latitude,
        longitude=payload.longitude,
        language=payload.language,
        voice_transcript=payload.voice_transcript,
        brochure_name=payload.brochure_name or payload.menu_image_hint,
        menu_items=parsed_items,
    )

    shop = Shop(
        owner_user_id=current_user.id,
        slug=slug,
        name=payload.shop_name,
        category=payload.category,
        owner_name=payload.owner_name,
        whatsapp_number=payload.whatsapp_number,
        upi_id=payload.upi_id,
        language=payload.language,
        location_area=payload.location_area,
        distance_km=payload.distance_km,
        latitude=payload.latitude,
        longitude=payload.longitude,
        timings=timings,
        voice_transcript=payload.voice_transcript,
        requirements_md=requirements_md,
        brochure_name=payload.brochure_name or payload.menu_image_hint,
        photo_url=payload.photo_url,
        radius_km_stage=2,
        posted_hours_ago=0,
        status="scaffolded",
    )
    db.add(shop)
    await db.flush()

    menu_models: List[MenuItem] = []
    for item in parsed_items:
        menu_model = MenuItem(
            shop_id=shop.id,
            name=item["name"],
            local_name=item["local_name"],
            price_inr=item["price_inr"],
            category=item["category"],
            in_stock=item["in_stock"],
            is_popular=item["is_popular"],
        )
        db.add(menu_model)
        menu_models.append(menu_model)

    sprint = Sprint(
        shop_id=shop.id,
        tasks_json=[dict(t) for t in DEFAULT_SPRINT_TASKS],
        status="open",
    )
    db.add(sprint)
    current_user.business_name = shop.name
    current_user.business_address = shop.location_area
    current_user.shop_slug = shop.slug
    await db.commit()
    await db.refresh(shop)
    for m in menu_models:
        await db.refresh(m)
    await db.refresh(sprint)

    if shop.requirements_md:
        await upload_deliverable(
            f"posts/{shop.slug}/requirements.md",
            shop.requirements_md.encode("utf-8"),
            "text/markdown",
        )

    return IntakeScaffoldResponse(
        shop=ShopOut.model_validate(shop),
        menu_items=[MenuItemOut.model_validate(m) for m in menu_models],
        sprint=_sprint_to_out(sprint, shop),
    )


@router.get("/shops", response_model=List[ShopListItem])
async def list_shops(
    status_filter: Optional[str] = Query(default=None, alias="status"),
    category: Optional[str] = Query(default=None),
    search: Optional[str] = Query(default=None),
    db: AsyncSession = Depends(get_db),
) -> List[ShopListItem]:
    """List shops with optional status, category, and search filters."""
    stmt = select(Shop).order_by(Shop.created_at.desc())
    if status_filter:
        stmt = stmt.where(Shop.status == status_filter)
    if category:
        stmt = stmt.where(Shop.category == category)

    result = await db.execute(stmt)
    shops = result.scalars().all()

    if search:
        q = search.strip().lower()
        shops = [
            s
            for s in shops
            if q in s.name.lower()
            or q in s.location_area.lower()
            or q in s.owner_name.lower()
            or any(q in item.name.lower() for item in s.menu_items)
        ]

    output: List[ShopListItem] = []
    for s in shops:
        latest_sprint = s.sprints[0] if s.sprints else None
        base_data = ShopOut.model_validate(s).model_dump()
        output.append(
            ShopListItem(
                **base_data,
                menu_count=len(s.menu_items),
                sprint_status=latest_sprint.status if latest_sprint else None,
                badge_hash=latest_sprint.badge_hash if latest_sprint else None,
            )
        )
    return output


@router.get("/shops/{slug}", response_model=ShopDetailResponse)
async def get_shop_by_slug(
    slug: str,
    db: AsyncSession = Depends(get_db),
) -> ShopDetailResponse:
    """Get full storefront, menu items, sprint badge, WhatsApp & UPI links."""
    result = await db.execute(select(Shop).where(Shop.slug == slug))
    shop = result.scalar_one_or_none()
    if shop is None:
        raise APIError(status.HTTP_404_NOT_FOUND, "Shop not found", "SHOP_NOT_FOUND")

    latest_sprint = shop.sprints[0] if shop.sprints else None
    greeting = f"Namaste {shop.owner_name}! I saw {shop.name} on SkillSwap Street and would like to place an order."
    return ShopDetailResponse(
        shop=ShopOut.model_validate(shop),
        menu_items=[MenuItemOut.model_validate(m) for m in shop.menu_items],
        sprint=_sprint_to_out(latest_sprint, shop) if latest_sprint else None,
        whatsapp_url=build_whatsapp_url(shop.whatsapp_number, greeting),
        upi_url=build_upi_url(shop.upi_id, shop.name),
    )


@router.patch("/shops/{shop_id}/voice-update", response_model=VoiceUpdateResponse)
async def voice_update_shop(
    shop_id: str,
    payload: VoiceUpdateRequest,
    current_user: User = Depends(require_role("vendor")),
    db: AsyncSession = Depends(get_db),
) -> VoiceUpdateResponse:
    """Apply vendor WhatsApp voice-message price/stock update."""
    result = await db.execute(select(Shop).where(Shop.id == shop_id))
    shop = result.scalar_one_or_none()
    if shop is None:
        raise APIError(status.HTTP_404_NOT_FOUND, "Shop not found", "SHOP_NOT_FOUND")
    if shop.owner_user_id is not None and shop.owner_user_id != current_user.id:
        raise APIError(
            status.HTTP_403_FORBIDDEN,
            "You are not authorized to update another vendor's shop.",
            "FORBIDDEN_SHOP_ACCESS",
        )

    normalized_cmd = normalize_indian_transcript(payload.voice_command, payload.language)
    updated_names, new_items = apply_voice_update(
        normalized_cmd or payload.voice_command,
        shop.menu_items,
        language=payload.language,
    )

    for entry in new_items:
        new_item = MenuItem(
            shop_id=shop.id,
            name=entry["name"],
            local_name=entry["local_name"],
            price_inr=entry["price_inr"],
            category=entry["category"],
            in_stock=entry["in_stock"],
            is_popular=entry["is_popular"],
        )
        db.add(new_item)

    await db.commit()
    await db.refresh(shop)

    return VoiceUpdateResponse(
        updated_items=updated_names,
        menu_items=[MenuItemOut.model_validate(m) for m in shop.menu_items],
    )


@router.post(
    "/shops/{shop_id}/orders",
    response_model=OrderCreateResponse,
    status_code=status.HTTP_201_CREATED,
)
async def create_order(
    shop_id: str,
    payload: OrderCreateRequest,
    db: AsyncSession = Depends(get_db),
) -> OrderCreateResponse:
    """Place customer order and generate WhatsApp + UPI payment links."""
    result = await db.execute(select(Shop).where(Shop.id == shop_id))
    shop = result.scalar_one_or_none()
    if shop is None:
        raise APIError(status.HTTP_404_NOT_FOUND, "Shop not found", "SHOP_NOT_FOUND")

    total_inr = sum(item.qty * item.price_inr for item in payload.items)
    order = Order(
        shop_id=shop.id,
        customer_name=payload.customer_name,
        customer_phone=payload.customer_phone,
        items_json=[item.model_dump() for item in payload.items],
        total_inr=total_inr,
        payment_method=payload.payment_method,
        status="pending",
    )
    db.add(order)
    await db.commit()
    await db.refresh(order)

    lines = [f"- {item.qty}x {item.name} (Rs {item.qty * item.price_inr})" for item in payload.items]
    wa_message = (
        f"New Order #{order.id[:8]} for {shop.name}\n"
        f"Customer: {payload.customer_name} ({payload.customer_phone})\n"
        + "\n".join(lines)
        + f"\nTotal: Rs {total_inr} ({payload.payment_method.upper()})"
    )

    return OrderCreateResponse(
        order_id=order.id,
        total_inr=total_inr,
        whatsapp_url=build_whatsapp_url(shop.whatsapp_number, wa_message),
        upi_url=build_upi_url(shop.upi_id, shop.name, total_inr),
    )


@router.get("/sprints", response_model=List[SprintOut])
async def list_sprints(
    status_filter: Optional[str] = Query(default=None, alias="status"),
    _: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> List[SprintOut]:
    """List 48-hour student sprints with optional status filter."""
    stmt = select(Sprint).options(selectinload(Sprint.shop)).order_by(Sprint.created_at.desc())
    if status_filter:
        stmt = stmt.where(Sprint.status == status_filter)

    result = await db.execute(stmt)
    sprints = result.scalars().all()
    return [_sprint_to_out(s) for s in sprints]


@router.post("/sprints/{sprint_id}/claim", response_model=SprintOut)
async def claim_sprint(
    sprint_id: str,
    payload: SprintClaimRequest,
    current_user: User = Depends(require_role("student")),
    db: AsyncSession = Depends(get_db),
) -> SprintOut:
    """Claim an open sprint as a 2-student campus team."""
    result = await db.execute(
        select(Sprint).options(selectinload(Sprint.shop)).where(Sprint.id == sprint_id)
    )
    sprint = result.scalar_one_or_none()
    if sprint is None:
        raise APIError(status.HTTP_404_NOT_FOUND, "Sprint not found", "SPRINT_NOT_FOUND")
    if sprint.status != "open":
        raise APIError(
            status.HTTP_409_CONFLICT,
            "Sprint has already been claimed or completed",
            "SPRINT_NOT_OPEN",
        )

    sprint.team_name = payload.team_name
    sprint.student_1_name = payload.student_1_name or current_user.name
    sprint.student_1_github = current_user.github_handle
    sprint.student_2_name = payload.student_2_name
    sprint.student_2_github = payload.student_2_github
    sprint.status = "claimed"
    sprint.claimed_at = datetime.now(timezone.utc)

    if sprint.shop:
        sprint.shop.status = "sprint_active"

    await db.commit()
    await db.refresh(sprint, ["shop"])
    return _sprint_to_out(sprint)


@router.patch("/sprints/{sprint_id}", response_model=SprintOut)
async def update_sprint(
    sprint_id: str,
    payload: SprintPatchRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> SprintOut:
    """Update sprint task checklist or complete sprint & mint GitHub badge."""
    result = await db.execute(
        select(Sprint).options(selectinload(Sprint.shop)).where(Sprint.id == sprint_id)
    )
    sprint = result.scalar_one_or_none()
    if sprint is None:
        raise APIError(status.HTTP_404_NOT_FOUND, "Sprint not found", "SPRINT_NOT_FOUND")
    if current_user.role == "student":
        if current_user.github_handle not in (sprint.student_1_github, sprint.student_2_github):
            raise APIError(
                status.HTTP_403_FORBIDDEN,
                "You are not a member of this sprint.",
                "FORBIDDEN_SPRINT_ACCESS",
            )
    elif current_user.role == "vendor":
        if sprint.shop and sprint.shop.owner_user_id is not None and sprint.shop.owner_user_id != current_user.id:
            raise APIError(
                status.HTTP_403_FORBIDDEN,
                "You are not authorized to update another vendor's sprint.",
                "FORBIDDEN_SPRINT_ACCESS",
            )

    if payload.tasks is not None:
        sprint.tasks_json = [t.model_dump() for t in payload.tasks]

    should_complete = bool(
        payload.complete is True
        or payload.status == "completed"
        or (
            payload.complete is None
            and sprint.tasks_json
            and all(bool(t.get("done")) for t in sprint.tasks_json)
        )
    )

    if should_complete:
        now = datetime.now(timezone.utc)
        sprint.status = "completed"
        sprint.completed_at = sprint.completed_at or now
        if not sprint.badge_hash:
            seed_str = f"{sprint.id}:{sprint.team_name or 'team'}:{sprint.student_1_github or 'git'}"
            digest = hashlib.sha256(seed_str.encode("utf-8")).hexdigest()[:12]
            sprint.badge_hash = f"gh-badge-{digest}"
        if sprint.shop:
            sprint.shop.status = "live"

    await db.commit()
    await db.refresh(sprint, ["shop"])
    return _sprint_to_out(sprint)
