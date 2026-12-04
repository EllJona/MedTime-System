"""Invitation schemas."""

from datetime import datetime

from pydantic import BaseModel, EmailStr, Field


class InvitationCreate(BaseModel):
    invited_email: EmailStr | None = None
    channel: str = Field(default="qr", pattern="^(qr|email)$")


class InvitationOut(BaseModel):
    id: int
    patient_id: int
    invited_email: str | None
    status: str
    expires_at: datetime
    invite_token: str | None = None
    invite_url: str | None = None
    qr_payload: str | None = None

    model_config = {"from_attributes": True}


class InvitationPublic(BaseModel):
    patient_name: str
    status: str
    expires_at: datetime
    invited_email: str | None = None
