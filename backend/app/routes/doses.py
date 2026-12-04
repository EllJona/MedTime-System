"""Dose history endpoints."""

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.database import get_db
from app.models.user import User
from app.schemas.dose_log import DoseConfirm, DoseOut
from app.security.authentication import get_current_user
from app.security.permissions import require_patient_access
from app.services import dose_service

router = APIRouter(tags=["doses"])


@router.get("/patients/{patient_id}/doses", response_model=list[DoseOut])
def list_doses(
    patient_id: int,
    status: str | None = None,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    require_patient_access(db, patient_id, user, permission="view_history")
    return dose_service.list_doses(db, patient_id, status_filter=status)


@router.get("/patients/{patient_id}/doses/upcoming", response_model=list[DoseOut])
def upcoming_doses(
    patient_id: int,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    require_patient_access(db, patient_id, user, permission="view")
    return dose_service.list_upcoming(db, patient_id)


@router.get("/doses/{dose_id}", response_model=DoseOut)
def get_dose(
    dose_id: str,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    dose = dose_service.get_dose(db, dose_id)
    require_patient_access(db, dose.patient_id, user, permission="view_history")
    return dose_service._to_out(dose)


@router.post("/doses/{dose_id}/confirm", response_model=DoseOut)
def confirm_dose(
    dose_id: str,
    data: DoseConfirm,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    dose = dose_service.get_dose(db, dose_id)
    return dose_service.confirm_dose(db, dose, user, data)
