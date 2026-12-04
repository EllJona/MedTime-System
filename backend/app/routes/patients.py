"""Patient resource endpoints."""

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.database import get_db
from app.models.user import User
from app.schemas.patient import CaregiverOut, PatientCreate, PatientOut, PatientUpdate
from app.security.authentication import get_current_user
from app.security.permissions import require_patient_access
from app.services import invitation_service, patient_service

router = APIRouter(tags=["patients"])


@router.post("/patients", response_model=PatientOut)
def create_patient(
    data: PatientCreate,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    return patient_service.create_patient(db, user, data)


@router.get("/patients", response_model=list[PatientOut])
def list_patients(db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    return patient_service.list_patients(db, user)


@router.get("/patients/{patient_id}", response_model=PatientOut)
def get_patient(
    patient_id: int,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    patient, _ = require_patient_access(db, patient_id, user)
    return PatientOut.model_validate(patient)


@router.put("/patients/{patient_id}", response_model=PatientOut)
def update_patient(
    patient_id: int,
    data: PatientUpdate,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    patient, _ = require_patient_access(db, patient_id, user, permission="manage_schedules")
    return patient_service.update_patient(db, patient, data)


@router.delete("/patients/{patient_id}", status_code=204)
def delete_patient(
    patient_id: int,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    patient, link = require_patient_access(db, patient_id, user)
    if link.relationship_type != "self" and patient.user_id != user.id:
        from fastapi import HTTPException, status

        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Only owner can deactivate")
    patient_service.deactivate_patient(db, patient)


@router.get("/patients/{patient_id}/caregivers", response_model=list[CaregiverOut])
def list_caregivers(
    patient_id: int,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    require_patient_access(db, patient_id, user)
    rows = invitation_service.list_caregivers(db, patient_id)
    return [CaregiverOut(**r) for r in rows]


@router.delete("/patients/{patient_id}/caregivers/{caregiver_user_id}", status_code=204)
def revoke_caregiver(
    patient_id: int,
    caregiver_user_id: int,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    patient, link = require_patient_access(db, patient_id, user)
    if link.relationship_type != "self" and patient.user_id != user.id:
        from fastapi import HTTPException, status

        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Only patient can revoke")
    invitation_service.revoke_caregiver(db, patient_id, caregiver_user_id)
