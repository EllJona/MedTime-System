"""Device / ESP32 schemas."""

from datetime import datetime
from decimal import Decimal

from pydantic import BaseModel, Field


class DeviceRegister(BaseModel):
    patient_id: int
    device_identifier: str = Field(min_length=4, max_length=64)
    device_secret: str = Field(min_length=8, max_length=128)
    firmware_info: str | None = None


class DeviceOut(BaseModel):
    id: int
    patient_id: int
    device_identifier: str
    is_active: bool
    last_seen_at: datetime | None
    last_sync_at: datetime | None
    configuration_version: int
    firmware_info: str | None

    model_config = {"from_attributes": True}


class DeviceDoseItem(BaseModel):
    dose_id: str
    medication_id: int | None
    medication_name: str
    scheduled_at: datetime
    quantity: Decimal
    unit: str
    schedule_id: int | None


class DeviceSchedulePayload(BaseModel):
    device_id: str
    configuration_version: int
    generated_at: datetime
    doses: list[DeviceDoseItem]


class DeviceSyncOut(BaseModel):
    configuration_version: int
    needs_update: bool
    schedule: DeviceSchedulePayload | None = None


class DeviceEventIn(BaseModel):
    event_id: str = Field(min_length=4, max_length=64)
    dose_id: str | None = None
    event_type: str
    occurred_at: datetime
    payload: dict | None = None


class DeviceEventAck(BaseModel):
    accepted: bool
    duplicate: bool = False
    processing_status: str
