import json
import os
from typing import Annotated, List, Literal
from pydantic import field_validator
from pydantic_settings import BaseSettings, NoDecode, SettingsConfigDict


def _parse_csv_or_json_list(value) -> List[str]:
    if isinstance(value, str):
        stripped = value.strip()
        if stripped.startswith("["):
            try:
                parsed = json.loads(stripped)
                if isinstance(parsed, list):
                    return [str(item).strip() for item in parsed if str(item).strip()]
            except json.JSONDecodeError:
                pass
        return [item.strip() for item in stripped.split(",") if item.strip()]
    if isinstance(value, list):
        return [str(item).strip() for item in value if str(item).strip()]
    return []


class Settings(BaseSettings):
    """Application settings loaded from environment variables or .env."""

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    APP_NAME: str = "SkillSwap Street API"
    API_V1_PREFIX: str = "/api/v1"
    DATABASE_URL: str = "sqlite+aiosqlite:///./skillswap.db"
    ALLOWED_ORIGINS: Annotated[List[str], NoDecode] = [
        "http://localhost:5173",
        "http://127.0.0.1:5173",
    ]
    GEMINI_VOICE_KEYS: Annotated[List[str], NoDecode] = []
    GEMINI_CONTRACT_KEYS: Annotated[List[str], NoDecode] = []
    GEMINI_MODEL: str = "gemini-2.5-flash"
    SUPABASE_URL: str = ""
    SUPABASE_SERVICE_ROLE_KEY: str = ""
    SUPABASE_STORAGE_BUCKET: str = "skillswap-deliverables"

    # Session & Cookie Authentication
    SESSION_COOKIE_NAME: str = "skillswap_session"
    SESSION_TTL_HOURS: int = 168
    COOKIE_SECURE: bool = bool(os.getenv("RENDER"))
    COOKIE_SAMESITE: Literal["lax", "strict", "none"] = (
        "none" if os.getenv("RENDER") else "lax"
    )
    COOKIE_DOMAIN: str = ""
    DEMO_OTP_CODE: str = "4829"

    @field_validator("ALLOWED_ORIGINS", mode="before")
    @classmethod
    def parse_allowed_origins(cls, v):
        return _parse_csv_or_json_list(v)

    @field_validator("GEMINI_VOICE_KEYS", "GEMINI_CONTRACT_KEYS", mode="before")
    @classmethod
    def parse_gemini_keys(cls, v):
        return _parse_csv_or_json_list(v)


settings = Settings()
