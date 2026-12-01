import logging
from pathlib import Path
from typing import Optional
import httpx

from app.core.config import settings

logger = logging.getLogger(__name__)
LOCAL_UPLOAD_DIR = Path("uploads")


async def upload_deliverable(
    object_path: str,
    content: bytes,
    content_type: str = "text/markdown",
) -> str:
    """
    Upload a post asset, requirements.md, or chat deliverable to Supabase Storage
    when SUPABASE_URL & SUPABASE_SERVICE_ROLE_KEY are configured; otherwise store
    cleanly in local uploads/ so development never blocks.
    """
    clean_path = object_path.lstrip("/")
    supabase_url = (settings.SUPABASE_URL or "").rstrip("/")
    service_key = settings.SUPABASE_SERVICE_ROLE_KEY or ""
    bucket = settings.SUPABASE_STORAGE_BUCKET or "skillswap-deliverables"

    if supabase_url and service_key:
        upload_url = f"{supabase_url}/storage/v1/object/{bucket}/{clean_path}"
        headers = {
            "Authorization": f"Bearer {service_key}",
            "apikey": service_key,
            "Content-Type": content_type,
            "x-upsert": "true",
        }
        try:
            async with httpx.AsyncClient(timeout=15.0) as client:
                resp = await client.post(upload_url, content=content, headers=headers)
                if resp.status_code in (200, 201):
                    return f"{supabase_url}/storage/v1/object/public/{bucket}/{clean_path}"
                logger.warning("Supabase Storage upload returned %s: %s", resp.status_code, resp.text[:200])
        except Exception as exc:
            logger.warning("Supabase Storage upload failed (%s), falling back to local disk", exc)

    # Local fallback
    target = LOCAL_UPLOAD_DIR / clean_path
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_bytes(content)
    return f"/uploads/{clean_path}"
