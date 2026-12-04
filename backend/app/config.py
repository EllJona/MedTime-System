"""Application settings loaded from environment variables."""

from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    database_url: str = "sqlite:///./medtime.db"
    jwt_secret: str = "change-me-to-a-long-random-secret"
    jwt_expire_minutes: int = 1440
    jwt_algorithm: str = "HS256"
    timezone: str = "America/Sao_Paulo"
    schedule_horizon_days: int = 7
    cors_origins: str = "http://localhost:5500,http://127.0.0.1:5500,http://localhost:8000,null"
    smtp_host: str = ""
    smtp_port: int = 587
    smtp_user: str = ""
    smtp_password: str = ""
    smtp_from: str = "noreply@medtime.local"
    invite_base_url: str = "http://localhost:8000"
    invite_expire_hours: int = 48

    @property
    def cors_origin_list(self) -> list[str]:
        return [origin.strip() for origin in self.cors_origins.split(",") if origin.strip()]


@lru_cache
def get_settings() -> Settings:
    return Settings()
