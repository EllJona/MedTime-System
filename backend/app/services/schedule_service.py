"""Treatment schedules and dose generation."""

from __future__ import annotations

from datetime import timedelta
from decimal import Decimal

from fastapi import HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.config import get_settings
from app.models.device import Device
from app.models.dose_log import DoseLog
from app.models.medication import Medication
from app.models.patient import Patient
from app.models.schedule import Schedule
from app.schemas.schedule import ScheduleCreate, ScheduleOut, ScheduleUpdate
from app.services.safety_service import PlannedDose, validate_or_conflict
from app.services.time_utils import ensure_utc, utc_now


def _schedule_out(schedule: Schedule) -> ScheduleOut:
    return ScheduleOut(
        id=schedule.id,
        patient_id=schedule.patient_id,
        medication_id=schedule.medication_id,
        quantity_per_dose=schedule.quantity_per_dose,
        first_dose_at=schedule.first_dose_at,
        interval_minutes=schedule.interval_minutes,
        status=schedule.status,
        created_at=schedule.created_at,
        updated_at=schedule.updated_at,
        medication_name=schedule.medication.name if schedule.medication else None,
    )


def generate_dose_times(
    first_dose_at,
    interval_minutes: int,
    horizon_days: int | None = None,
    from_time=None,
):
    """Generate UTC dose instants from first_dose_at across the horizon."""
    first = ensure_utc(first_dose_at)
    horizon = horizon_days or get_settings().schedule_horizon_days
    end = utc_now() + timedelta(days=horizon)
    start_filter = ensure_utc(from_time) if from_time else first

    times = []
    cursor = first
    # Fast-forward if first is far in the past relative to filter
    if cursor < start_filter:
        delta = (start_filter - cursor).total_seconds()
        steps = int(delta // (interval_minutes * 60))
        cursor = cursor + timedelta(minutes=interval_minutes * steps)
        while cursor < start_filter:
            cursor += timedelta(minutes=interval_minutes)

    while cursor <= end:
        if cursor >= start_filter:
            times.append(cursor)
        cursor += timedelta(minutes=interval_minutes)
    return times


def _collect_planned_doses(
    db: Session,
    patient_id: int,
    exclude_schedule_id: int | None = None,
    extra: list[PlannedDose] | None = None,
) -> list[PlannedDose]:
    planned: list[PlannedDose] = []

    # Existing future/scheduled doses in DB (filter in Python — SQLite drops tzinfo)
    cutoff = utc_now() - timedelta(hours=1)
    rows = db.scalars(
        select(DoseLog).where(
            DoseLog.patient_id == patient_id,
            DoseLog.status == "scheduled",
        )
    ).all()
    for row in rows:
        scheduled = ensure_utc(row.scheduled_at)
        if scheduled < cutoff:
            continue
        if exclude_schedule_id and row.schedule_id == exclude_schedule_id:
            continue
        planned.append(
            PlannedDose(
                scheduled_at=scheduled,
                quantity=Decimal(str(row.quantity)),
                schedule_id=row.schedule_id,
                label=row.medication_name_snapshot,
            )
        )

    if extra:
        planned.extend(extra)
    return planned


def _bump_devices(db: Session, patient_id: int) -> None:
    devices = db.scalars(select(Device).where(Device.patient_id == patient_id, Device.is_active.is_(True))).all()
    for device in devices:
        device.configuration_version += 1


def _replace_future_doses(db: Session, schedule: Schedule, medication: Medication) -> None:
    """Remove unreleased future scheduled doses and recreate from config."""
    existing = db.scalars(
        select(DoseLog).where(
            DoseLog.schedule_id == schedule.id,
            DoseLog.status == "scheduled",
            DoseLog.scheduled_at >= utc_now(),
        )
    ).all()
    for row in existing:
        db.delete(row)
    db.flush()

    times = generate_dose_times(schedule.first_dose_at, schedule.interval_minutes)
    for t in times:
        db.add(
            DoseLog(
                patient_id=schedule.patient_id,
                schedule_id=schedule.id,
                medication_id=medication.id,
                medication_name_snapshot=medication.name,
                unit=medication.unit,
                quantity=schedule.quantity_per_dose,
                scheduled_at=t,
                status="scheduled",
            )
        )


def create_schedule(db: Session, patient: Patient, data: ScheduleCreate) -> ScheduleOut:
    medication = db.get(Medication, data.medication_id)
    if medication is None or medication.patient_id != patient.id or not medication.is_active:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Medication not found")

    first = ensure_utc(data.first_dose_at)
    times = generate_dose_times(first, data.interval_minutes)
    extra = [
        PlannedDose(
            scheduled_at=t,
            quantity=Decimal(str(data.quantity_per_dose)),
            schedule_id=None,
            label=medication.name,
        )
        for t in times
    ]
    planned = _collect_planned_doses(db, patient.id, extra=extra)
    conflict = validate_or_conflict(
        planned,
        patient.max_pills_per_60_minutes,
        focus=extra[0] if extra else None,
    )
    if conflict:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail=conflict.model_dump(mode="json"))

    # Lock patient row on MySQL to reduce concurrent overload races (SQLite skips FOR UPDATE).
    lock_stmt = select(Patient).where(Patient.id == patient.id)
    if db.get_bind().dialect.name != "sqlite":
        lock_stmt = lock_stmt.with_for_update()
    db.execute(lock_stmt)

    schedule = Schedule(
        patient_id=patient.id,
        medication_id=medication.id,
        quantity_per_dose=data.quantity_per_dose,
        first_dose_at=first,
        interval_minutes=data.interval_minutes,
        status="active",
    )
    db.add(schedule)
    db.flush()

    for t in times:
        db.add(
            DoseLog(
                patient_id=patient.id,
                schedule_id=schedule.id,
                medication_id=medication.id,
                medication_name_snapshot=medication.name,
                unit=medication.unit,
                quantity=data.quantity_per_dose,
                scheduled_at=t,
                status="scheduled",
            )
        )

    _bump_devices(db, patient.id)
    db.commit()
    db.refresh(schedule)
    return _schedule_out(schedule)


def list_schedules(db: Session, patient_id: int) -> list[ScheduleOut]:
    rows = db.scalars(
        select(Schedule).where(Schedule.patient_id == patient_id).order_by(Schedule.id.desc())
    ).all()
    return [_schedule_out(s) for s in rows]


def get_schedule(db: Session, schedule_id: int) -> Schedule:
    schedule = db.get(Schedule, schedule_id)
    if schedule is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Schedule not found")
    return schedule


def update_schedule(db: Session, patient: Patient, schedule: Schedule, data: ScheduleUpdate) -> ScheduleOut:
    medication = schedule.medication
    if data.quantity_per_dose is not None:
        schedule.quantity_per_dose = data.quantity_per_dose
    if data.first_dose_at is not None:
        schedule.first_dose_at = ensure_utc(data.first_dose_at)
    if data.interval_minutes is not None:
        schedule.interval_minutes = data.interval_minutes

    if schedule.status == "active":
        times = generate_dose_times(schedule.first_dose_at, schedule.interval_minutes)
        extra = [
            PlannedDose(
                scheduled_at=t,
                quantity=Decimal(str(schedule.quantity_per_dose)),
                schedule_id=schedule.id,
                label=medication.name,
            )
            for t in times
        ]
        planned = _collect_planned_doses(db, patient.id, exclude_schedule_id=schedule.id, extra=extra)
        conflict = validate_or_conflict(
            planned,
            patient.max_pills_per_60_minutes,
            focus=extra[0] if extra else None,
        )
        if conflict:
            raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail=conflict.model_dump(mode="json"))
        _replace_future_doses(db, schedule, medication)

    _bump_devices(db, patient.id)
    db.commit()
    db.refresh(schedule)
    return _schedule_out(schedule)


def pause_schedule(db: Session, schedule: Schedule) -> ScheduleOut:
    schedule.status = "paused"
    future = db.scalars(
        select(DoseLog).where(
            DoseLog.schedule_id == schedule.id,
            DoseLog.status == "scheduled",
            DoseLog.scheduled_at >= utc_now(),
        )
    ).all()
    for row in future:
        db.delete(row)
    _bump_devices(db, schedule.patient_id)
    db.commit()
    db.refresh(schedule)
    return _schedule_out(schedule)


def activate_schedule(db: Session, patient: Patient, schedule: Schedule) -> ScheduleOut:
    """Reactivate without releasing overdue doses.

    first_effective = max(now + interval, next slot from original anchor).
    """
    now = utc_now()
    original = ensure_utc(schedule.first_dose_at)
    # Next slot from original cadence that is strictly in the future
    cursor = original
    if cursor <= now:
        delta = (now - cursor).total_seconds()
        steps = int(delta // (schedule.interval_minutes * 60)) + 1
        cursor = original + timedelta(minutes=schedule.interval_minutes * steps)
    min_resume = now + timedelta(minutes=schedule.interval_minutes)
    first_effective = max(cursor, min_resume)

    times = generate_dose_times(first_effective, schedule.interval_minutes, from_time=first_effective)
    # Rebuild times using first_effective as new anchor for generation only
    times = []
    t = first_effective
    end = now + timedelta(days=get_settings().schedule_horizon_days)
    while t <= end:
        times.append(t)
        t += timedelta(minutes=schedule.interval_minutes)

    extra = [
        PlannedDose(
            scheduled_at=x,
            quantity=Decimal(str(schedule.quantity_per_dose)),
            schedule_id=schedule.id,
            label=schedule.medication.name,
        )
        for x in times
    ]
    planned = _collect_planned_doses(db, patient.id, exclude_schedule_id=schedule.id, extra=extra)
    conflict = validate_or_conflict(
        planned,
        patient.max_pills_per_60_minutes,
        focus=extra[0] if extra else None,
    )
    if conflict:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail=conflict.model_dump(mode="json"))

    schedule.status = "active"
    schedule.first_dose_at = first_effective
    _replace_future_doses(db, schedule, schedule.medication)
    # _replace uses schedule.first_dose_at — good
    _bump_devices(db, patient.id)
    db.commit()
    db.refresh(schedule)
    return _schedule_out(schedule)


def delete_schedule(db: Session, schedule: Schedule) -> None:
    schedule.status = "deleted"
    future = db.scalars(
        select(DoseLog).where(
            DoseLog.schedule_id == schedule.id,
            DoseLog.status == "scheduled",
            DoseLog.scheduled_at >= utc_now(),
        )
    ).all()
    for row in future:
        db.delete(row)
    _bump_devices(db, schedule.patient_id)
    db.commit()
