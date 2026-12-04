"""Authorization helpers for patient-scoped resources."""

from fastapi import HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.patient import Patient
from app.models.patient_user import PatientUser
from app.models.user import User


def get_active_link(db: Session, patient_id: int, user_id: int) -> PatientUser | None:
    return db.scalar(
        select(PatientUser).where(
            PatientUser.patient_id == patient_id,
            PatientUser.user_id == user_id,
            PatientUser.status == "active",
        )
    )


def require_patient_access(
    db: Session,
    patient_id: int,
    user: User,
    permission: str | None = None,
) -> tuple[Patient, PatientUser]:
    patient = db.get(Patient, patient_id)
    if patient is None or not patient.is_active:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Patient not found")

    link = get_active_link(db, patient_id, user.id)
    if link is None:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="No access to this patient")

    if permission and link.relationship_type != "self":
        perms = link.permissions or {}
        if not perms.get(permission, False):
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail=f"Missing permission: {permission}",
            )

    return patient, link


def list_accessible_patient_ids(db: Session, user_id: int) -> list[int]:
    rows = db.scalars(
        select(PatientUser.patient_id).where(
            PatientUser.user_id == user_id,
            PatientUser.status == "active",
        )
    ).all()
    return list(rows)
