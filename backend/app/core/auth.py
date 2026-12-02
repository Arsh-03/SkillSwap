import hashlib
import secrets
from datetime import datetime, timedelta, timezone
from typing import Callable, Optional, Tuple

from fastapi import Depends, Request, Response, WebSocket, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.core.config import settings
from app.core.exceptions import APIError
from app.db.database import get_db
from app.models.models import User, UserSession


def _as_utc(dt: datetime) -> datetime:
    """Normalize naive SQLite datetimes to UTC-aware datetimes."""
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)


def generate_session_token() -> str:
    """Generate a high-entropy opaque session token."""
    return secrets.token_urlsafe(32)


def hash_session_token(raw_token: str) -> str:
    """Hash a raw session token with SHA-256 before storing or querying."""
    return hashlib.sha256(raw_token.encode("utf-8")).hexdigest()


def _cookie_kwargs() -> dict:
    kwargs: dict = {
        "key": settings.SESSION_COOKIE_NAME,
        "path": "/",
        "httponly": True,
        "samesite": settings.COOKIE_SAMESITE,
        "secure": settings.COOKIE_SECURE,
    }
    if settings.COOKIE_DOMAIN:
        kwargs["domain"] = settings.COOKIE_DOMAIN
    return kwargs


def set_session_cookie(response: Response, raw_token: str) -> None:
    """Attach the HttpOnly session cookie with consistent security attributes."""
    max_age = settings.SESSION_TTL_HOURS * 3600
    response.set_cookie(
        value=raw_token,
        max_age=max_age,
        **_cookie_kwargs(),
    )


def clear_session_cookie(response: Response) -> None:
    """Clear the HttpOnly session cookie using the exact same attributes."""
    response.delete_cookie(**_cookie_kwargs())


def extract_token_from_request(request: Request) -> Optional[str]:
    """Read session token from HttpOnly cookie or Authorization Bearer header."""
    cookie_token = request.cookies.get(settings.SESSION_COOKIE_NAME)
    if cookie_token and cookie_token.strip():
        return cookie_token.strip()
    auth_header = request.headers.get("Authorization", "")
    if auth_header.lower().startswith("bearer "):
        bearer = auth_header[7:].strip()
        if bearer:
            return bearer
    return None


def extract_token_from_websocket(websocket: WebSocket) -> Optional[str]:
    """Read session token from WebSocket cookies, Authorization header, or query token."""
    cookie_token = websocket.cookies.get(settings.SESSION_COOKIE_NAME)
    if cookie_token and cookie_token.strip():
        return cookie_token.strip()
    auth_header = websocket.headers.get("authorization", "")
    if auth_header.lower().startswith("bearer "):
        bearer = auth_header[7:].strip()
        if bearer:
            return bearer
    query_token = websocket.query_params.get("token")
    if query_token and query_token.strip():
        return query_token.strip()
    return None


async def create_user_session(db: AsyncSession, user: User) -> Tuple[str, UserSession]:
    """Create and persist a new server-side session for a user."""
    raw_token = generate_session_token()
    now = datetime.now(timezone.utc)
    session = UserSession(
        user_id=user.id,
        token_hash=hash_session_token(raw_token),
        expires_at=now + timedelta(hours=settings.SESSION_TTL_HOURS),
    )
    db.add(session)
    await db.commit()
    await db.refresh(session)
    return raw_token, session


async def _load_session_by_token(db: AsyncSession, raw_token: str) -> Optional[UserSession]:
    token_hash = hash_session_token(raw_token)
    res = await db.execute(
        select(UserSession)
        .options(selectinload(UserSession.user))
        .where(UserSession.token_hash == token_hash)
    )
    return res.scalar_one_or_none()


async def get_current_session(
    request: Request,
    db: AsyncSession = Depends(get_db),
) -> UserSession:
    """Validate active, non-revoked, non-expired session for protected endpoints."""
    raw_token = extract_token_from_request(request)
    if not raw_token:
        raise APIError(
            status.HTTP_401_UNAUTHORIZED,
            "Authentication required. Please sign in.",
            "AUTH_REQUIRED",
        )

    session = await _load_session_by_token(db, raw_token)
    if session is None or session.user is None:
        raise APIError(
            status.HTTP_401_UNAUTHORIZED,
            "Invalid session. Please sign in again.",
            "SESSION_INVALID",
        )
    if session.revoked_at is not None:
        raise APIError(
            status.HTTP_401_UNAUTHORIZED,
            "Session has been logged out.",
            "SESSION_REVOKED",
        )
    if _as_utc(session.expires_at) <= datetime.now(timezone.utc):
        raise APIError(
            status.HTTP_401_UNAUTHORIZED,
            "Session has expired. Please sign in again.",
            "SESSION_EXPIRED",
        )
    return session


async def get_logout_session(
    request: Request,
    db: AsyncSession = Depends(get_db),
) -> UserSession:
    """Authenticate logout requests while keeping repeated logout calls idempotent."""
    raw_token = extract_token_from_request(request)
    if not raw_token:
        raise APIError(
            status.HTTP_401_UNAUTHORIZED,
            "Authentication required to log out.",
            "AUTH_REQUIRED",
        )

    session = await _load_session_by_token(db, raw_token)
    if session is None or session.user is None:
        raise APIError(
            status.HTTP_401_UNAUTHORIZED,
            "Invalid session.",
            "SESSION_INVALID",
        )
    if _as_utc(session.expires_at) <= datetime.now(timezone.utc):
        raise APIError(
            status.HTTP_401_UNAUTHORIZED,
            "Session has expired.",
            "SESSION_EXPIRED",
        )
    return session


async def get_current_user(
    session: UserSession = Depends(get_current_session),
) -> User:
    """Return the authenticated User for the current request."""
    return session.user


def require_role(*allowed_roles: str) -> Callable:
    """FastAPI dependency enforcing role-based authorization."""

    async def _role_guard(current_user: User = Depends(get_current_user)) -> User:
        if current_user.role not in allowed_roles:
            raise APIError(
                status.HTTP_403_FORBIDDEN,
                f"Role '{current_user.role}' is not authorized for this action.",
                "FORBIDDEN_ROLE",
            )
        return current_user

    return _role_guard


async def get_ws_user(websocket: WebSocket, db: AsyncSession) -> Optional[User]:
    """Authenticate a WebSocket connection using its session cookie or bearer/query token."""
    raw_token = extract_token_from_websocket(websocket)
    if not raw_token:
        return None
    session = await _load_session_by_token(db, raw_token)
    if session is None or session.user is None:
        return None
    if session.revoked_at is not None:
        return None
    if _as_utc(session.expires_at) <= datetime.now(timezone.utc):
        return None
    return session.user
