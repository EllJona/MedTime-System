"""Timezone helpers — store UTC, present America/Sao_Paulo."""

from datetime import datetime, timezone
from zoneinfo import ZoneInfo

from app.config import get_settings


def utc_now() -> datetime:
    return datetime.now(timezone.utc)


def ensure_utc(dt: datetime) -> datetime:
    if dt.tzinfo is None:
        # SQLite often returns naive UTC; treat naive values as UTC.
        return dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)


def to_local(dt: datetime) -> datetime:
    local = ZoneInfo(get_settings().timezone)
    return ensure_utc(dt).astimezone(local)
