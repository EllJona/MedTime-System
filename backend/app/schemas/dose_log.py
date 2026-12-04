"""Dose history schemas."""

from datetime import datetime
from decimal import Decimal
from typing import Literal

from pydantic import BaseModel, Field


class DoseConfirm(BaseModel):
    status: Literal["taken", "not_taken"]
    notes: str | None = None


class DoseOut(BaseModel):
    id: str
    patient_id: int
    schedule_id: int | None
    medication_id: int | None
    medication_name: str
    unit: str
    quantity: Decimal
    scheduled_at: datetime
    released_at: datetime | None
    confirmed_at: datetime | None
    status: str
    confirmed_by_user_id: int | None
    notes: str | None

    model_config = {"from_attributes": True}


class DoseOutAlias(DoseOut):
    """Same as DoseOut with medication_name from snapshot field mapping."""

    medication_name: str = Field(validation_alias="medication_name_snapshot")
