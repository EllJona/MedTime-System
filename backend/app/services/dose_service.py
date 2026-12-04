"""Dose history and caregiver confirmation."""

from datetime import datetime, timedelta

from fastapi import HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.dose_log import DoseLog
from app.models.patient_user import PatientUser
from app.models.user import User
from app.schemas.dose_log import DoseConfirm, DoseOut
from app.services.time_utils import ensure_utc, to_local, utc_now


def _to_out(dose: DoseLog) -> DoseOut:
    return DoseOut(
        id=dose.id,
        patient_id=dose.patient_id,
        schedule_id=dose.schedule_id,
        medication_id=dose.medication_id,
        medication_name=dose.medication_name_snapshot,
        unit=dose.unit,
        quantity=dose.quantity,
        scheduled_at=dose.scheduled_at,
        released_at=dose.released_at,
        confirmed_at=dose.confirmed_at,
        status=dose.status,
        confirmed_by_user_id=dose.confirmed_by_user_id,
        notes=dose.notes,
    )


def list_doses(
    db: Session,
    patient_id: int,
    status_filter: str | None = None,
    day: datetime | None = None,
) -> list[DoseOut]:
    stmt = select(DoseLog).where(DoseLog.patient_id == patient_id)
    if status_filter:
        stmt = stmt.where(DoseLog.status == status_filter)
    if day is not None:
        local_day = to_local(ensure_utc(day)).date()
        # Filter roughly in UTC then refine — load day window
        start = datetime(local_day.year, local_day.month, local_day.day, tzinfo=to_local(utc_now()).tzinfo)
        end = start + timedelta(days=1)
        start_utc = start.astimezone(utc_now().tzinfo)
        end_utc = end.astimezone(utc_now().tzinfo)
        stmt = stmt.where(DoseLog.scheduled_at >= start_utc, DoseLog.scheduled_at < end_utc)
    rows = db.scalars(stmt.order_by(DoseLog.scheduled_at.asc())).all()
    return [_to_out(r) for r in rows]


def list_upcoming(db: Session, patient_id: int, limit: int = 20) -> list[DoseOut]:
    rows = db.scalars(
        select(DoseLog)
        .where(
            DoseLog.patient_id == patient_id,
            DoseLog.status == "scheduled",
            DoseLog.scheduled_at >= utc_now() - timedelta(minutes=5),
        )
        .order_by(DoseLog.scheduled_at.asc())
        .limit(limit)
    ).all()
    return [_to_out(r) for r in rows]


def get_dose(db: Session, dose_id: str) -> DoseLog:
    dose = db.get(DoseLog, dose_id)
    if dose is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Dose not found")
    return dose


def confirm_dose(db: Session, dose: DoseLog, user: User, data: DoseConfirm) -> DoseOut:
    link = db.scalar(
        select(PatientUser).where(
            PatientUser.patient_id == dose.patient_id,
            PatientUser.user_id == user.id,
            PatientUser.status == "active",
        )
    )
    if link is None:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="No authorized link")

    perms = link.permissions or {}
    if link.relationship_type != "self" and not perms.get("confirm_doses", False):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Missing confirm_doses permission")

    if dose.status not in ("scheduled", "released", "awaiting_confirmation"):
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Dose cannot be confirmed")

    dose.status = data.status
    dose.confirmed_at = utc_now()
    dose.confirmed_by_user_id = user.id
    dose.notes = data.notes
    db.commit()
    db.refresh(dose)
    return _to_out(dose)


def mark_released(db: Session, dose: DoseLog, occurred_at: datetime) -> DoseLog:
    if dose.status == "scheduled":
        dose.status = "awaiting_confirmation"
        dose.released_at = ensure_utc(occurred_at)
        db.commit()
        db.refresh(dose)
    return dose
