import uuid
from datetime import datetime, timezone
from typing import Any, List, Optional

from sqlalchemy import Boolean, DateTime, Float, ForeignKey, Integer, JSON, String, Text
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column, relationship


def _utcnow() -> datetime:
    return datetime.now(timezone.utc)


def _new_uuid() -> str:
    return str(uuid.uuid4())


class Base(DeclarativeBase):
    """Base SQLAlchemy declarative class."""


class User(Base):
    """Authenticated student builder or shop vendor account."""

    __tablename__ = "users"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_new_uuid)
    name: Mapped[str] = mapped_column(String(150), nullable=False)
    role: Mapped[str] = mapped_column(String(20), index=True, nullable=False)
    provider: Mapped[str] = mapped_column(String(20), nullable=False)
    github_handle: Mapped[str] = mapped_column(String(100), index=True, nullable=False)
    email: Mapped[Optional[str]] = mapped_column(String(200), index=True, nullable=True)
    phone: Mapped[Optional[str]] = mapped_column(String(30), index=True, nullable=True)
    college: Mapped[str] = mapped_column(
        String(200),
        default="KLS Gogte Institute of Technology, Belagavi",
        nullable=False,
    )
    avatar_url: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    avatar_initials: Mapped[str] = mapped_column(String(8), default="SS", nullable=False)
    business_name: Mapped[Optional[str]] = mapped_column(String(200), nullable=True)
    business_address: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    shop_slug: Mapped[Optional[str]] = mapped_column(String(120), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow, nullable=False)

    sessions: Mapped[List["UserSession"]] = relationship(
        back_populates="user",
        cascade="all, delete-orphan",
        lazy="selectin",
    )


class UserSession(Base):
    """Server-side opaque session token (hashed) supporting expiry and revocation."""

    __tablename__ = "user_sessions"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_new_uuid)
    user_id: Mapped[str] = mapped_column(
        String(36),
        ForeignKey("users.id", ondelete="CASCADE"),
        index=True,
        nullable=False,
    )
    token_hash: Mapped[str] = mapped_column(String(64), unique=True, index=True, nullable=False)
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    revoked_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow, nullable=False)

    user: Mapped["User"] = relationship(back_populates="sessions")


class Shop(Base):
    """Neighborhood micro-business storefront."""

    __tablename__ = "shops"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_new_uuid)
    owner_user_id: Mapped[Optional[str]] = mapped_column(
        String(36),
        ForeignKey("users.id", ondelete="SET NULL"),
        index=True,
        nullable=True,
    )
    slug: Mapped[str] = mapped_column(String(120), unique=True, index=True, nullable=False)
    name: Mapped[str] = mapped_column(String(200), nullable=False)
    category: Mapped[str] = mapped_column(String(100), index=True, nullable=False)
    owner_name: Mapped[str] = mapped_column(String(150), nullable=False)
    whatsapp_number: Mapped[str] = mapped_column(String(30), nullable=False)
    upi_id: Mapped[str] = mapped_column(String(120), nullable=False)
    language: Mapped[str] = mapped_column(String(10), default="kn", nullable=False)
    location_area: Mapped[str] = mapped_column(String(255), nullable=False)
    distance_km: Mapped[float] = mapped_column(Float, default=0.5, nullable=False)
    latitude: Mapped[float] = mapped_column(Float, default=15.8147, nullable=False)
    longitude: Mapped[float] = mapped_column(Float, default=74.4875, nullable=False)
    timings: Mapped[str] = mapped_column(String(120), default="8:00 AM - 9:00 PM", nullable=False)
    voice_transcript: Mapped[str] = mapped_column(Text, default="", nullable=False)
    requirements_md: Mapped[str] = mapped_column(Text, default="", nullable=False)
    brochure_name: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    photo_url: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    radius_km_stage: Mapped[int] = mapped_column(Integer, default=2, index=True, nullable=False)
    posted_hours_ago: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    status: Mapped[str] = mapped_column(String(30), index=True, default="scaffolded", nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow, nullable=False)

    menu_items: Mapped[List["MenuItem"]] = relationship(
        back_populates="shop",
        cascade="all, delete-orphan",
        lazy="selectin",
    )
    sprints: Mapped[List["Sprint"]] = relationship(
        back_populates="shop",
        cascade="all, delete-orphan",
        lazy="selectin",
    )
    orders: Mapped[List["Order"]] = relationship(
        back_populates="shop",
        cascade="all, delete-orphan",
        lazy="selectin",
    )
    swipe_actions: Mapped[List["SwipeAction"]] = relationship(
        back_populates="shop",
        cascade="all, delete-orphan",
        lazy="selectin",
    )
    chat_threads: Mapped[List["ChatThread"]] = relationship(
        back_populates="shop",
        cascade="all, delete-orphan",
        lazy="selectin",
    )


class MenuItem(Base):
    """Menu item or service offering for a shop."""

    __tablename__ = "menu_items"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_new_uuid)
    shop_id: Mapped[str] = mapped_column(
        String(36),
        ForeignKey("shops.id", ondelete="CASCADE"),
        index=True,
        nullable=False,
    )
    name: Mapped[str] = mapped_column(String(200), nullable=False)
    local_name: Mapped[str] = mapped_column(String(200), default="", nullable=False)
    price_inr: Mapped[int] = mapped_column(Integer, nullable=False)
    category: Mapped[str] = mapped_column(String(100), default="General", nullable=False)
    in_stock: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    is_popular: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow, nullable=False)

    shop: Mapped["Shop"] = relationship(back_populates="menu_items")


class Sprint(Base):
    """48-hour student campus sprint for onboarding and polishing a shop."""

    __tablename__ = "sprints"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_new_uuid)
    shop_id: Mapped[str] = mapped_column(
        String(36),
        ForeignKey("shops.id", ondelete="CASCADE"),
        index=True,
        nullable=False,
    )
    team_name: Mapped[Optional[str]] = mapped_column(String(150), nullable=True)
    student_1_name: Mapped[Optional[str]] = mapped_column(String(150), nullable=True)
    student_1_github: Mapped[Optional[str]] = mapped_column(String(100), nullable=True)
    student_2_name: Mapped[Optional[str]] = mapped_column(String(150), nullable=True)
    student_2_github: Mapped[Optional[str]] = mapped_column(String(100), nullable=True)
    tasks_json: Mapped[List[dict[str, Any]]] = mapped_column(JSON, default=list, nullable=False)
    status: Mapped[str] = mapped_column(String(30), index=True, default="open", nullable=False)
    badge_hash: Mapped[Optional[str]] = mapped_column(String(100), nullable=True)
    claimed_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    completed_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow, nullable=False)

    shop: Mapped["Shop"] = relationship(back_populates="sprints")


class Order(Base):
    """Customer order placed via storefront with WhatsApp + UPI link generation."""

    __tablename__ = "orders"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_new_uuid)
    shop_id: Mapped[str] = mapped_column(
        String(36),
        ForeignKey("shops.id", ondelete="CASCADE"),
        index=True,
        nullable=False,
    )
    customer_name: Mapped[str] = mapped_column(String(150), nullable=False)
    customer_phone: Mapped[str] = mapped_column(String(30), nullable=False)
    items_json: Mapped[List[dict[str, Any]]] = mapped_column(JSON, default=list, nullable=False)
    total_inr: Mapped[int] = mapped_column(Integer, nullable=False)
    payment_method: Mapped[str] = mapped_column(String(30), default="upi", nullable=False)
    status: Mapped[str] = mapped_column(String(30), default="pending", nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow, nullable=False)

    shop: Mapped["Shop"] = relationship(back_populates="orders")


class SwipeAction(Base):
    """Student swipe deck action (right, left, down) on a shop card."""

    __tablename__ = "swipe_actions"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_new_uuid)
    shop_id: Mapped[str] = mapped_column(
        String(36),
        ForeignKey("shops.id", ondelete="CASCADE"),
        index=True,
        nullable=False,
    )
    student_github: Mapped[str] = mapped_column(String(100), index=True, nullable=False)
    action: Mapped[str] = mapped_column(String(20), nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow, nullable=False)

    shop: Mapped["Shop"] = relationship(back_populates="swipe_actions")


class ChatThread(Base):
    """Concurrent student-vendor negotiation thread (max 3 active per shop) with AI Micro-Contract."""

    __tablename__ = "chat_threads"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_new_uuid)
    shop_id: Mapped[str] = mapped_column(
        String(36),
        ForeignKey("shops.id", ondelete="CASCADE"),
        index=True,
        nullable=False,
    )
    student_name: Mapped[str] = mapped_column(String(150), nullable=False)
    student_github: Mapped[str] = mapped_column(String(100), index=True, nullable=False)
    student_college: Mapped[str] = mapped_column(
        String(200),
        default="KLS Gogte Institute of Technology, Belagavi",
        nullable=False,
    )
    student_distance_km: Mapped[float] = mapped_column(Float, default=0.5, nullable=False)
    student_shipped_count: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    status: Mapped[str] = mapped_column(String(30), index=True, default="active", nullable=False)
    contract_status: Mapped[str] = mapped_column(String(30), default="none", nullable=False)
    contract_md: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    agreed_price_inr: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    agreed_deadline: Mapped[Optional[str]] = mapped_column(String(120), nullable=True)
    vendor_signed: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    student_signed: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow, nullable=False)

    shop: Mapped["Shop"] = relationship(back_populates="chat_threads")
    messages: Mapped[List["ChatMessage"]] = relationship(
        back_populates="chat",
        cascade="all, delete-orphan",
        order_by="ChatMessage.created_at.asc()",
        lazy="selectin",
    )


class ChatMessage(Base):
    """Individual message in a ChatThread (vendor, student, or ai_cofounder)."""

    __tablename__ = "chat_messages"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_new_uuid)
    chat_id: Mapped[str] = mapped_column(
        String(36),
        ForeignKey("chat_threads.id", ondelete="CASCADE"),
        index=True,
        nullable=False,
    )
    sender_role: Mapped[str] = mapped_column(String(30), nullable=False)
    content: Mapped[str] = mapped_column(Text, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow, nullable=False)

    chat: Mapped["ChatThread"] = relationship(back_populates="messages")
