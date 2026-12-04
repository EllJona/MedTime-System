"""Patient schemas."""

from datetime import datetime

from pydantic import BaseModel, Field


class PatientCreate(BaseModel):
    name: str = Field(min_length=2, max_length=120)
    max_pills_per_60_minutes: int = Field(default=3, ge=2, le=10)
    health_notes: str | None = None


class PatientUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=2, max_length=120)
    max_pills_per_60_minutes: int | None = Field(default=None, ge=2, le=10)
    health_notes: str | None = None


class PatientOut(BaseModel):
    id: int
    user_id: int | None
    name: str
    max_pills_per_60_minutes: int
    health_notes: str | None
    is_active: bool
    created_at: datetime

    model_config = {"from_attributes": True}


class CaregiverOut(BaseModel):
    user_id: int
    name: str
    email: str
    relationship_type: str
    status: str
    permissions: dict
