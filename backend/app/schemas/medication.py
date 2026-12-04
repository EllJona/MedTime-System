"""Medication schemas."""

from datetime import datetime
from decimal import Decimal
from typing import Literal

from pydantic import BaseModel, Field


class MedicationCreate(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    unit: Literal["tablet", "capsule"]
    default_quantity_per_dose: Decimal = Field(default=Decimal("1"), gt=0)
    notes: str | None = None


class MedicationUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=120)
    unit: Literal["tablet", "capsule"] | None = None
    default_quantity_per_dose: Decimal | None = Field(default=None, gt=0)
    notes: str | None = None


class MedicationOut(BaseModel):
    id: int
    patient_id: int
    name: str
    unit: str
    default_quantity_per_dose: Decimal
    notes: str | None
    is_active: bool
    created_at: datetime

    model_config = {"from_attributes": True}
