"""Caregiver invitations via QR token or email link."""

from __future__ import annotations

import hashlib
import secrets
import smtplib
from datetime import timedelta
from email.message import EmailMessage

from fastapi import HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.config import get_settings
from app.models.invitation import Invitation
from app.models.patient import Patient
from app.models.patient_user import DEFAULT_PERMISSIONS, PatientUser
from app.models.user import User
from app.schemas.invitation import InvitationCreate, InvitationOut, InvitationPublic
from app.services.time_utils import ensure_utc, utc_now


def _hash_token(token: str) -> str:
    return hashlib.sha256(token.encode("utf-8")).hexdigest()


def _try_send_email(to_email: str, invite_url: str, patient_name: str) -> None:
    settings = get_settings()
    if not settings.smtp_host:
        return
    msg = EmailMessage()
    msg["Subject"] = f"Convite MedTime — {patient_name}"
    msg["From"] = settings.smtp_from
    msg["To"] = to_email
    msg.set_content(
        f"Você foi convidado(a) a ser cuidador(a) de {patient_name} no MedTime.\n\n"
        f"Abra o link para aceitar: {invite_url}\n\n"
        "Este convite é temporário e de uso limitado."
    )
    with smtplib.SMTP(settings.smtp_host, settings.smtp_port) as smtp:
        smtp.starttls()
        if settings.smtp_user:
            smtp.login(settings.smtp_user, settings.smtp_password)
        smtp.send_message(msg)


def create_invitation(
    db: Session,
    patient: Patient,
    created_by: User,
    data: InvitationCreate,
) -> InvitationOut:
    settings = get_settings()
    raw_token = secrets.token_urlsafe(32)
    invitation = Invitation(
        patient_id=patient.id,
        invited_email=data.invited_email.lower() if data.invited_email else None,
        token_hash=_hash_token(raw_token),
        created_by_user_id=created_by.id,
        status="pending",
        expires_at=utc_now() + timedelta(hours=settings.invite_expire_hours),
    )
    db.add(invitation)
    db.commit()
    db.refresh(invitation)

    invite_url = f"{settings.invite_base_url.rstrip('/')}/invitations/{raw_token}"
    qr_payload = f"medtime:invite:{raw_token}"

    if data.channel == "email" and data.invited_email:
        try:
            _try_send_email(data.invited_email, invite_url, patient.name)
        except Exception:
            # SMTP failures do not block invite creation in MVP
            pass

    return InvitationOut(
        id=invitation.id,
        patient_id=invitation.patient_id,
        invited_email=invitation.invited_email,
        status=invitation.status,
        expires_at=invitation.expires_at,
        invite_token=raw_token,
        invite_url=invite_url,
        qr_payload=qr_payload,
    )


def _get_by_token(db: Session, token: str) -> Invitation:
    invitation = db.scalar(select(Invitation).where(Invitation.token_hash == _hash_token(token)))
    if invitation is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Invitation not found")
    return invitation


def get_invitation_public(db: Session, token: str) -> InvitationPublic:
    invitation = _get_by_token(db, token)
    patient = db.get(Patient, invitation.patient_id)
    return InvitationPublic(
        patient_name=patient.name if patient else "Paciente",
        status=invitation.status,
        expires_at=invitation.expires_at,
        invited_email=invitation.invited_email,
    )


def accept_invitation(db: Session, token: str, user: User) -> InvitationOut:
    invitation = _get_by_token(db, token)
    if invitation.status not in ("pending", "accepted_pending_approval"):
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invitation not pending")
    if ensure_utc(invitation.expires_at) < utc_now():
        invitation.status = "expired"
        db.commit()
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invitation expired")

    if invitation.invited_email and invitation.invited_email.lower() != user.email.lower():
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Invitation email mismatch")

    existing = db.scalar(
        select(PatientUser).where(
            PatientUser.patient_id == invitation.patient_id,
            PatientUser.user_id == user.id,
            PatientUser.status == "active",
        )
    )
    if existing:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Already linked")

    # Caregiver accepts → pending patient approval
    invitation.status = "accepted_pending_approval"
    invitation.accepted_at = utc_now()
    invitation.accepted_by_user_id = user.id

    link = db.scalar(
        select(PatientUser).where(
            PatientUser.patient_id == invitation.patient_id,
            PatientUser.user_id == user.id,
        )
    )
    if link is None:
        link = PatientUser(
            patient_id=invitation.patient_id,
            user_id=user.id,
            relationship_type="caregiver",
            permissions={**DEFAULT_PERMISSIONS},
            status="pending",
        )
        db.add(link)
    else:
        link.status = "pending"
        link.relationship_type = "caregiver"

    db.commit()
    db.refresh(invitation)
    return InvitationOut(
        id=invitation.id,
        patient_id=invitation.patient_id,
        invited_email=invitation.invited_email,
        status=invitation.status,
        expires_at=invitation.expires_at,
    )


def approve_invitation(db: Session, token: str, patient_user: User) -> InvitationOut:
    invitation = _get_by_token(db, token)
    patient = db.get(Patient, invitation.patient_id)
    if patient is None or patient.user_id != patient_user.id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Only the patient can approve")

    if invitation.status != "accepted_pending_approval":
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Nothing to approve")

    if invitation.accepted_by_user_id is None:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="No acceptor")

    link = db.scalar(
        select(PatientUser).where(
            PatientUser.patient_id == invitation.patient_id,
            PatientUser.user_id == invitation.accepted_by_user_id,
        )
    )
    if link is None:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Link missing")

    link.status = "active"
    invitation.status = "approved"
    db.commit()
    db.refresh(invitation)
    return InvitationOut(
        id=invitation.id,
        patient_id=invitation.patient_id,
        invited_email=invitation.invited_email,
        status=invitation.status,
        expires_at=invitation.expires_at,
    )


def list_caregivers(db: Session, patient_id: int) -> list[dict]:
    links = db.scalars(
        select(PatientUser).where(
            PatientUser.patient_id == patient_id,
            PatientUser.relationship_type == "caregiver",
            PatientUser.status.in_(["active", "pending"]),
        )
    ).all()
    result = []
    for link in links:
        user = db.get(User, link.user_id)
        if user:
            result.append(
                {
                    "user_id": user.id,
                    "name": user.name,
                    "email": user.email,
                    "relationship_type": link.relationship_type,
                    "status": link.status,
                    "permissions": link.permissions or {},
                }
            )
    return result


def revoke_caregiver(db: Session, patient_id: int, caregiver_user_id: int) -> None:
    link = db.scalar(
        select(PatientUser).where(
            PatientUser.patient_id == patient_id,
            PatientUser.user_id == caregiver_user_id,
            PatientUser.relationship_type == "caregiver",
        )
    )
    if link is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Caregiver link not found")
    link.status = "revoked"
    db.commit()
