"""Medication CRUD with soft delete."""

from fastapi import HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.medication import ALLOWED_UNITS, Medication
from app.models.patient import Patient
from app.models.schedule import Schedule
from app.schemas.medication import MedicationCreate, MedicationOut, MedicationUpdate
from app.services.schedule_service import pause_schedule
from app.services.time_utils import utc_now
from app.models.dose_log import DoseLog


def create_medication(db: Session, patient: Patient, data: MedicationCreate) -> MedicationOut:
    if data.unit not in ALLOWED_UNITS:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Unit not supported by dispenser. Allowed: {ALLOWED_UNITS}",
        )
    med = Medication(
        patient_id=patient.id,
        name=data.name.strip(),
        unit=data.unit,
        default_quantity_per_dose=data.default_quantity_per_dose,
        notes=data.notes,
        is_active=True,
    )
    db.add(med)
    db.commit()
    db.refresh(med)
    return MedicationOut.model_validate(med)


def list_medications(db: Session, patient_id: int, include_inactive: bool = False) -> list[MedicationOut]:
    stmt = select(Medication).where(Medication.patient_id == patient_id)
    if not include_inactive:
        stmt = stmt.where(Medication.is_active.is_(True))
    rows = db.scalars(stmt.order_by(Medication.name)).all()
    return [MedicationOut.model_validate(m) for m in rows]


def get_medication(db: Session, medication_id: int) -> Medication:
    med = db.get(Medication, medication_id)
    if med is None or not med.is_active:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Medication not found")
    return med


def update_medication(db: Session, med: Medication, data: MedicationUpdate) -> MedicationOut:
    if data.unit is not None and data.unit not in ALLOWED_UNITS:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Unit not supported by dispenser. Allowed: {ALLOWED_UNITS}",
        )
    if data.name is not None:
        med.name = data.name.strip()
    if data.unit is not None:
        med.unit = data.unit
    if data.default_quantity_per_dose is not None:
        med.default_quantity_per_dose = data.default_quantity_per_dose
    if data.notes is not None:
        med.notes = data.notes
    db.commit()
    db.refresh(med)
    return MedicationOut.model_validate(med)


def delete_medication(db: Session, med: Medication) -> None:
    """Soft-delete medication; preserve dose history; pause related schedules."""
    active_schedules = db.scalars(
        select(Schedule).where(
            Schedule.medication_id == med.id,
            Schedule.status == "active",
        )
    ).all()
    for schedule in active_schedules:
        pause_schedule(db, schedule)

    # Cancel future scheduled doses for this med
    future = db.scalars(
        select(DoseLog).where(
            DoseLog.medication_id == med.id,
            DoseLog.status == "scheduled",
            DoseLog.scheduled_at >= utc_now(),
        )
    ).all()
    for row in future:
        db.delete(row)

    med.is_active = False
    db.commit()
