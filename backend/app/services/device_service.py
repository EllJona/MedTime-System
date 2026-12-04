"""ESP32 device registration, sync and idempotent events."""

from __future__ import annotations

import json

from fastapi import HTTPException, status
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.models.device import Device, DeviceEvent
from app.models.dose_log import DoseLog
from app.models.patient import Patient
from app.schemas.device import (
    DeviceEventAck,
    DeviceEventIn,
    DeviceOut,
    DeviceRegister,
    DeviceDoseItem,
    DeviceSchedulePayload,
    DeviceSyncOut,
)
from app.security.authentication import hash_password, verify_password
from app.services.dose_service import mark_released
from app.services.time_utils import ensure_utc, utc_now


def register_device(db: Session, data: DeviceRegister) -> DeviceOut:
    patient = db.get(Patient, data.patient_id)
    if patient is None or not patient.is_active:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Patient not found")

    existing = db.scalar(select(Device).where(Device.device_identifier == data.device_identifier))
    if existing:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Device identifier already registered")

    device = Device(
        patient_id=patient.id,
        device_identifier=data.device_identifier,
        device_secret_hash=hash_password(data.device_secret),
        is_active=True,
        configuration_version=1,
        firmware_info=data.firmware_info,
    )
    db.add(device)
    db.commit()
    db.refresh(device)
    return DeviceOut.model_validate(device)


def authenticate_device(db: Session, device_id: int, device_secret: str) -> Device:
    device = db.get(Device, device_id)
    if device is None or not device.is_active:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid device")
    if not verify_password(device_secret, device.device_secret_hash):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid device credentials")
    device.last_seen_at = utc_now()
    db.commit()
    return device


def get_device(db: Session, device_id: int) -> Device:
    device = db.get(Device, device_id)
    if device is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Device not found")
    return device


def build_schedule_payload(db: Session, device: Device) -> DeviceSchedulePayload:
    doses = db.scalars(
        select(DoseLog)
        .where(
            DoseLog.patient_id == device.patient_id,
            DoseLog.status == "scheduled",
            DoseLog.scheduled_at >= utc_now(),
        )
        .order_by(DoseLog.scheduled_at.asc())
        .limit(100)
    ).all()
    items = [
        DeviceDoseItem(
            dose_id=d.id,
            medication_id=d.medication_id,
            medication_name=d.medication_name_snapshot,
            scheduled_at=d.scheduled_at,
            quantity=d.quantity,
            unit=d.unit,
            schedule_id=d.schedule_id,
        )
        for d in doses
    ]
    return DeviceSchedulePayload(
        device_id=device.device_identifier,
        configuration_version=device.configuration_version,
        generated_at=utc_now(),
        doses=items,
    )


def sync_device(db: Session, device: Device, known_version: int | None = None) -> DeviceSyncOut:
    device.last_sync_at = utc_now()
    device.last_seen_at = utc_now()
    db.commit()
    needs = known_version is None or known_version < device.configuration_version
    payload = build_schedule_payload(db, device) if needs else None
    return DeviceSyncOut(
        configuration_version=device.configuration_version,
        needs_update=needs,
        schedule=payload,
    )


def process_event(db: Session, device: Device, data: DeviceEventIn) -> DeviceEventAck:
    # Idempotency: unique (device_id, external_event_id)
    existing = db.scalar(
        select(DeviceEvent).where(
            DeviceEvent.device_id == device.id,
            DeviceEvent.external_event_id == data.event_id,
        )
    )
    if existing:
        return DeviceEventAck(accepted=True, duplicate=True, processing_status=existing.processing_status)

    dose: DoseLog | None = None
    if data.dose_id:
        dose = db.get(DoseLog, data.dose_id)
        if dose is None or dose.patient_id != device.patient_id:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Dose does not belong to device patient")

    event = DeviceEvent(
        device_id=device.id,
        dose_log_id=dose.id if dose else None,
        external_event_id=data.event_id,
        event_type=data.event_type,
        occurred_at=ensure_utc(data.occurred_at),
        payload=json.dumps(data.payload) if data.payload else None,
        processing_status="processed",
    )
    db.add(event)

    try:
        db.flush()
    except IntegrityError:
        db.rollback()
        return DeviceEventAck(accepted=True, duplicate=True, processing_status="processed")

    if dose and data.event_type == "dose_released":
        mark_released(db, dose, data.occurred_at)
    elif dose and data.event_type == "missed_offline":
        if dose.status == "scheduled":
            dose.status = "not_taken"
            dose.notes = (dose.notes or "") + " [missed_offline]"
            db.commit()
    elif data.event_type == "actuation_failed":
        event.processing_status = "failed_reported"
        db.commit()

    device.last_seen_at = utc_now()
    db.commit()
    return DeviceEventAck(accepted=True, duplicate=False, processing_status=event.processing_status)


def heartbeat(db: Session, device: Device) -> DeviceOut:
    device.last_seen_at = utc_now()
    db.commit()
    db.refresh(device)
    return DeviceOut.model_validate(device)
