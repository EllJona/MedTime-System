"""Schedule / treatment schemas."""

from datetime import datetime
from decimal import Decimal

from pydantic import BaseModel, Field


class ScheduleCreate(BaseModel):
    medication_id: int
    quantity_per_dose: Decimal = Field(gt=0)
    first_dose_at: datetime
    interval_minutes: int = Field(gt=0)


class ScheduleUpdate(BaseModel):
    quantity_per_dose: Decimal | None = Field(default=None, gt=0)
    first_dose_at: datetime | None = None
    interval_minutes: int | None = Field(default=None, gt=0)


class ScheduleOut(BaseModel):
    id: int
    patient_id: int
    medication_id: int
    quantity_per_dose: Decimal
    first_dose_at: datetime
    interval_minutes: int
    status: str
    created_at: datetime
    updated_at: datetime
    medication_name: str | None = None

    model_config = {"from_attributes": True}


class OverloadSuggestion(BaseModel):
    kind: str
    description: str
    proposed_first_dose_at: datetime | None = None
    related_schedule_id: int | None = None


class OverloadConflict(BaseModel):
    detail: str = "Overload within 60-minute sliding window"
    total_quantity: float
    window_start: datetime
    window_end: datetime
    involved_times: list[datetime]
    suggestions: list[OverloadSuggestion]
