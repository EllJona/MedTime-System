"""Invitation endpoints."""

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.database import get_db
from app.models.user import User
from app.schemas.invitation import InvitationCreate, InvitationOut, InvitationPublic
from app.security.authentication import get_current_user
from app.security.permissions import require_patient_access
from app.services import invitation_service

router = APIRouter(tags=["invitations"])


@router.post("/patients/{patient_id}/invitations", response_model=InvitationOut)
def create_invitation(
    patient_id: int,
    data: InvitationCreate,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    patient, link = require_patient_access(db, patient_id, user)
    if link.relationship_type != "self" and patient.user_id != user.id:
        from fastapi import HTTPException, status

        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Only patient can invite")
    return invitation_service.create_invitation(db, patient, user, data)


@router.get("/invitations/{token}", response_model=InvitationPublic)
def get_invitation(token: str, db: Session = Depends(get_db)):
    return invitation_service.get_invitation_public(db, token)


@router.post("/invitations/{token}/accept", response_model=InvitationOut)
def accept_invitation(
    token: str,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    return invitation_service.accept_invitation(db, token, user)


@router.post("/invitations/{token}/approve", response_model=InvitationOut)
def approve_invitation(
    token: str,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    return invitation_service.approve_invitation(db, token, user)
