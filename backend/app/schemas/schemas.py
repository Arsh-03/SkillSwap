from datetime import datetime
from typing import Any, Dict, List, Literal, Optional

from pydantic import BaseModel, ConfigDict, Field


class HealthResponse(BaseModel):
    status: str = "ok"
    database: str = "connected"
    ai_pools: Optional[Dict[str, Any]] = None


class ErrorResponse(BaseModel):
    detail: str
    code: str


class SprintTask(BaseModel):
    id: str
    title: str
    done: bool = False


class MenuItemOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    shop_id: str
    name: str
    local_name: str = ""
    price_inr: int
    category: str = "General"
    in_stock: bool = True
    is_popular: bool = False


class ShopOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    slug: str
    name: str
    category: str
    owner_name: str
    whatsapp_number: str
    upi_id: str
    language: str
    location_area: str
    distance_km: float
    latitude: float = 15.8147
    longitude: float = 74.4875
    timings: str
    voice_transcript: str
    requirements_md: str = ""
    brochure_name: Optional[str] = None
    photo_url: Optional[str] = None
    radius_km_stage: int = 2
    posted_hours_ago: int = 0
    status: str
    created_at: datetime


class ShopListItem(ShopOut):
    menu_count: int = 0
    sprint_status: Optional[str] = None
    badge_hash: Optional[str] = None


class SprintOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    shop_id: str
    shop_name: Optional[str] = None
    shop_slug: Optional[str] = None
    location_area: Optional[str] = None
    team_name: Optional[str] = None
    student_1_name: Optional[str] = None
    student_1_github: Optional[str] = None
    student_2_name: Optional[str] = None
    student_2_github: Optional[str] = None
    tasks: List[SprintTask] = Field(default_factory=list)
    status: str
    badge_hash: Optional[str] = None
    claimed_at: Optional[datetime] = None
    completed_at: Optional[datetime] = None


class IntakeScaffoldRequest(BaseModel):
    shop_name: str = Field(..., min_length=2, max_length=200)
    category: str = Field(..., min_length=2, max_length=100)
    owner_name: str = Field(..., min_length=2, max_length=150)
    whatsapp_number: str = Field(..., min_length=8, max_length=30)
    upi_id: str = Field(..., min_length=3, max_length=120)
    language: str = Field(default="kn", max_length=10)
    location_area: str = Field(..., min_length=2, max_length=255)
    distance_km: float = Field(default=0.5, ge=0.0, le=50.0)
    latitude: float = Field(default=15.8147, ge=-90.0, le=90.0)
    longitude: float = Field(default=74.4875, ge=-180.0, le=180.0)
    voice_transcript: str = Field(default="")
    menu_image_hint: Optional[str] = Field(default=None)
    brochure_name: Optional[str] = Field(default=None)
    photo_url: Optional[str] = Field(default=None)


class IntakeScaffoldResponse(BaseModel):
    shop: ShopOut
    menu_items: List[MenuItemOut]
    sprint: SprintOut


class ShopDetailResponse(BaseModel):
    shop: ShopOut
    menu_items: List[MenuItemOut]
    sprint: Optional[SprintOut] = None
    whatsapp_url: str
    upi_url: str


class VoiceUpdateRequest(BaseModel):
    voice_command: str = Field(..., min_length=2)
    language: str = Field(default="kn", max_length=10)


class VoiceUpdateResponse(BaseModel):
    updated_items: List[str]
    menu_items: List[MenuItemOut]


class OrderItemIn(BaseModel):
    menu_item_id: str
    name: str
    qty: int = Field(..., ge=1, le=100)
    price_inr: int = Field(..., ge=0)


class OrderCreateRequest(BaseModel):
    customer_name: str = Field(..., min_length=1, max_length=150)
    customer_phone: str = Field(..., min_length=8, max_length=30)
    payment_method: str = Field(default="upi", max_length=30)
    items: List[OrderItemIn] = Field(..., min_length=1)


class OrderCreateResponse(BaseModel):
    order_id: str
    total_inr: int
    whatsapp_url: str
    upi_url: str


class SprintClaimRequest(BaseModel):
    team_name: str = Field(..., min_length=2, max_length=150)
    student_1_name: str = Field(..., min_length=2, max_length=150)
    student_1_github: str = Field(..., min_length=1, max_length=100)
    student_2_name: str = Field(..., min_length=2, max_length=150)
    student_2_github: str = Field(..., min_length=1, max_length=100)


class SprintPatchRequest(BaseModel):
    tasks: Optional[List[SprintTask]] = None
    complete: Optional[bool] = None
    status: Optional[str] = None


# --- v2 Social Swipe, Concurrent Chat & AI Micro-Contract Schemas ---


class FeedCardOut(ShopOut):
    menu_items: List[MenuItemOut] = Field(default_factory=list)
    active_chat_count: int = 0
    max_chats: int = 3
    is_bucketed: bool = False
    sprint_status: Optional[str] = None


class FeedResponse(BaseModel):
    current_radius_km: int
    radius_stages: List[int] = Field(default_factory=lambda: [2, 5, 10])
    items: List[FeedCardOut]
    total_available: int
    active_chat_count: int
    bucket_count: int


class SwipeRequest(BaseModel):
    student_github: str = Field(default="maazkole", min_length=1, max_length=100)
    student_name: Optional[str] = Field(default=None, max_length=150)
    student_college: Optional[str] = Field(default=None, max_length=200)
    student_distance_km: float = Field(default=0.5, ge=0.0, le=50.0)
    action: Literal["right", "left", "down", "undo"]


class ChatMessageOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    chat_id: str
    sender_role: str
    content: str
    created_at: datetime


class ChatThreadOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    shop_id: str
    shop_name: Optional[str] = None
    shop_slug: Optional[str] = None
    shop_category: Optional[str] = None
    shop_owner_name: Optional[str] = None
    student_name: str
    student_github: str
    student_college: str
    student_distance_km: float
    student_shipped_count: int
    status: str
    contract_status: str
    contract_md: Optional[str] = None
    agreed_price_inr: Optional[int] = None
    agreed_deadline: Optional[str] = None
    vendor_signed: bool
    student_signed: bool
    created_at: datetime
    last_message: Optional[str] = None


class SwipeResponse(BaseModel):
    action: str
    shop_id: str
    chat_thread: Optional[ChatThreadOut] = None
    undone_action: Optional[str] = None
    message: str


class WorksResponse(BaseModel):
    active_chats: List[ChatThreadOut]
    bucketed_shops: List[FeedCardOut]
    awarded_contracts: List[ChatThreadOut]


class ChatMessagesResponse(BaseModel):
    chat: ChatThreadOut
    shop: ShopOut
    messages: List[ChatMessageOut]


class ChatMessageCreateRequest(BaseModel):
    sender_role: Literal["vendor", "student"]
    content: str = Field(..., min_length=1, max_length=4000)
    reply_to_ai: bool = False


class ContractInitiateResponse(BaseModel):
    chat: ChatThreadOut
    new_message: ChatMessageOut
    missing_fields: List[str] = Field(default_factory=list)


class ContractSignRequest(BaseModel):
    party: Literal["vendor", "student"]


class ContractSignResponse(BaseModel):
    chat: ChatThreadOut
    shop_status: str
    competing_chats_closed: int = 0


class ShippedShopEndorsement(BaseModel):
    shop_id: str
    shop_name: str
    shop_slug: str
    category: str
    location_area: str
    owner_name: str
    badge_hash: Optional[str] = None
    completed_at: Optional[datetime] = None


class ProfileResponse(BaseModel):
    github_handle: str
    name: str
    college: str
    github_url: str
    avatar_url: str
    repos_count: int
    contributions_last_year: int
    shipped_count: int
    active_gigs_count: int
    badges: List[str]
    shipped_shops: List[ShippedShopEndorsement]


class AuthLoginRequest(BaseModel):
    role: Literal["student", "vendor"]
    provider: Literal["google", "phone"]
    name: str = Field(..., min_length=1, max_length=150)
    github_handle: str = Field(default="maazkole", min_length=1, max_length=100)
    email: Optional[str] = Field(default=None, max_length=200)
    phone: Optional[str] = Field(default=None, max_length=30)
    otp_code: Optional[str] = Field(default=None, max_length=20)
    college: str = Field(default="KLS Gogte Institute of Technology, Belagavi", max_length=200)
    avatar_url: Optional[str] = None
    avatar_initials: Optional[str] = Field(default=None, max_length=8)
    business_name: Optional[str] = Field(default=None, max_length=200)
    business_address: Optional[str] = Field(default=None, max_length=255)
    shop_slug: Optional[str] = Field(default=None, max_length=120)


class AuthUserOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    name: str
    role: Literal["student", "vendor"]
    provider: Literal["google", "phone"]
    github_handle: str
    email: Optional[str] = None
    phone: Optional[str] = None
    college: str
    avatar_url: Optional[str] = None
    avatar_initials: str
    business_name: Optional[str] = None
    business_address: Optional[str] = None
    shop_slug: Optional[str] = None


class AuthSessionResponse(BaseModel):
    user: AuthUserOut
    expires_at: datetime
    session_token: Optional[str] = None


class LogoutResponse(BaseModel):
    status: str = "logged_out"
    message: str = "Signed out successfully."
