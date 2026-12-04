"""Medication endpoints."""

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.database import get_db
from app.models.user import User
from app.schemas.medication import MedicationCreate, MedicationOut, MedicationUpdate
from app.security.authentication import get_current_user
from app.security.permissions import require_patient_access
from app.services import medication_service

router = APIRouter(tags=["medications"])


@router.post("/patients/{patient_id}/medications", response_model=MedicationOut)
def create_medication(
    patient_id: int,
    data: MedicationCreate,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    patient, _ = require_patient_access(db, patient_id, user, permission="manage_medications")
    return medication_service.create_medication(db, patient, data)


@router.get("/patients/{patient_id}/medications", response_model=list[MedicationOut])
def list_medications(
    patient_id: int,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    require_patient_access(db, patient_id, user, permission="view")
    return medication_service.list_medications(db, patient_id)


@router.get("/medications/{medication_id}", response_model=MedicationOut)
def get_medication(
    medication_id: int,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    med = medication_service.get_medication(db, medication_id)
    require_patient_access(db, med.patient_id, user, permission="view")
    return MedicationOut.model_validate(med)


@router.put("/medications/{medication_id}", response_model=MedicationOut)
def update_medication(
    medication_id: int,
    data: MedicationUpdate,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    med = medication_service.get_medication(db, medication_id)
    require_patient_access(db, med.patient_id, user, permission="manage_medications")
    return medication_service.update_medication(db, med, data)


@router.delete("/medications/{medication_id}", status_code=204)
def delete_medication(
    medication_id: int,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    med = medication_service.get_medication(db, medication_id)
    require_patient_access(db, med.patient_id, user, permission="manage_medications")
    medication_service.delete_medication(db, med)
