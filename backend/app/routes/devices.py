"""Device (ESP32) endpoints — device auth via headers."""

from fastapi import APIRouter, Depends, Header, HTTPException, status
from sqlalchemy.orm import Session

from app.database import get_db
from app.models.user import User
from app.schemas.device import (
    DeviceEventAck,
    DeviceEventIn,
    DeviceOut,
    DeviceRegister,
    DeviceSchedulePayload,
    DeviceSyncOut,
)
from app.security.authentication import get_current_user
from app.security.permissions import require_patient_access
from app.services import device_service

router = APIRouter(tags=["devices"])


def _device_auth(
    device_id: int,
    db: Session,
    device_secret: str | None,
) -> object:
    if not device_secret:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Missing X-Device-Secret")
    return device_service.authenticate_device(db, device_id, device_secret)


def _secret_header(
    x_device_secret: str | None = Header(default=None, alias="X-Device-Secret"),
) -> str | None:
    return x_device_secret


@router.post("/devices/register", response_model=DeviceOut)
def register_device(
    data: DeviceRegister,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    require_patient_access(db, data.patient_id, user)
    return device_service.register_device(db, data)


@router.get("/devices/{device_id}", response_model=DeviceOut)
def get_device(
    device_id: int,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    device = device_service.get_device(db, device_id)
    require_patient_access(db, device.patient_id, user)
    return DeviceOut.model_validate(device)


@router.get("/devices/{device_id}/schedule", response_model=DeviceSchedulePayload)
def device_schedule(
    device_id: int,
    db: Session = Depends(get_db),
    device_secret: str | None = Depends(_secret_header),
):
    device = _device_auth(device_id, db, device_secret)
    return device_service.build_schedule_payload(db, device)


@router.get("/devices/{device_id}/sync", response_model=DeviceSyncOut)
def device_sync(
    device_id: int,
    known_version: int | None = None,
    db: Session = Depends(get_db),
    device_secret: str | None = Depends(_secret_header),
):
    device = _device_auth(device_id, db, device_secret)
    return device_service.sync_device(db, device, known_version)


@router.post("/devices/{device_id}/events", response_model=DeviceEventAck)
def device_events(
    device_id: int,
    data: DeviceEventIn,
    db: Session = Depends(get_db),
    device_secret: str | None = Depends(_secret_header),
):
    device = _device_auth(device_id, db, device_secret)
    return device_service.process_event(db, device, data)


@router.post("/devices/{device_id}/heartbeat", response_model=DeviceOut)
def device_heartbeat(
    device_id: int,
    db: Session = Depends(get_db),
    device_secret: str | None = Depends(_secret_header),
):
    device = _device_auth(device_id, db, device_secret)
    return device_service.heartbeat(db, device)
