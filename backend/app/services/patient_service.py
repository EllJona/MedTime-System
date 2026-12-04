"""Patient CRUD helpers."""

from fastapi import HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.patient import Patient
from app.models.patient_user import DEFAULT_PERMISSIONS, PatientUser
from app.models.user import User
from app.schemas.patient import PatientCreate, PatientOut, PatientUpdate
from app.security.permissions import list_accessible_patient_ids


def create_patient(db: Session, user: User, data: PatientCreate) -> PatientOut:
    patient = Patient(
        user_id=None,
        name=data.name.strip(),
        max_pills_per_60_minutes=data.max_pills_per_60_minutes,
        health_notes=data.health_notes,
        is_active=True,
    )
    db.add(patient)
    db.flush()
    link = PatientUser(
        patient_id=patient.id,
        user_id=user.id,
        relationship_type="caregiver",
        permissions={**DEFAULT_PERMISSIONS},
        status="active",
    )
    db.add(link)
    db.commit()
    db.refresh(patient)
    return PatientOut.model_validate(patient)


def list_patients(db: Session, user: User) -> list[PatientOut]:
    ids = list_accessible_patient_ids(db, user.id)
    if not ids:
        return []
    rows = db.scalars(select(Patient).where(Patient.id.in_(ids), Patient.is_active.is_(True))).all()
    return [PatientOut.model_validate(p) for p in rows]


def update_patient(db: Session, patient: Patient, data: PatientUpdate) -> PatientOut:
    if data.name is not None:
        patient.name = data.name.strip()
    if data.max_pills_per_60_minutes is not None:
        patient.max_pills_per_60_minutes = data.max_pills_per_60_minutes
    if data.health_notes is not None:
        patient.health_notes = data.health_notes
    db.commit()
    db.refresh(patient)
    return PatientOut.model_validate(patient)


def deactivate_patient(db: Session, patient: Patient) -> None:
    patient.is_active = False
    db.commit()


def get_patient_or_404(db: Session, patient_id: int) -> Patient:
    patient = db.get(Patient, patient_id)
    if patient is None or not patient.is_active:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Patient not found")
    return patient
