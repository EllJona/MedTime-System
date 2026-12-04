"""User registration and login."""

from fastapi import HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.patient import Patient
from app.models.patient_user import DEFAULT_PERMISSIONS, PatientUser
from app.models.user import User
from app.schemas.user import TokenOut, UserLogin, UserOut, UserRegister, UserUpdate
from app.security.authentication import create_access_token, hash_password, verify_password


def _user_out(user: User, patient: Patient | None = None) -> UserOut:
    patient = patient or user.patient_profile
    return UserOut(
        id=user.id,
        name=user.name,
        email=user.email,
        is_active=user.is_active,
        created_at=user.created_at,
        patient_id=patient.id if patient else None,
        max_pills_per_60_minutes=patient.max_pills_per_60_minutes if patient else None,
        health_notes=patient.health_notes if patient else None,
    )


def register_user(db: Session, data: UserRegister) -> TokenOut:
    existing = db.scalar(select(User).where(User.email == data.email.lower()))
    if existing:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Email already registered")

    user = User(
        name=data.name.strip(),
        email=data.email.lower(),
        password_hash=hash_password(data.password),
        is_active=True,
    )
    db.add(user)
    db.flush()

    patient = Patient(
        user_id=user.id,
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
        relationship_type="self",
        permissions={**DEFAULT_PERMISSIONS},
        status="active",
    )
    db.add(link)
    db.commit()
    db.refresh(user)
    db.refresh(patient)

    token = create_access_token(str(user.id))
    return TokenOut(access_token=token, user=_user_out(user, patient))


def login_user(db: Session, data: UserLogin) -> TokenOut:
    user = db.scalar(select(User).where(User.email == data.email.lower()))
    if user is None or not verify_password(data.password, user.password_hash):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid email or password")
    if not user.is_active:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="User inactive")

    token = create_access_token(str(user.id))
    return TokenOut(access_token=token, user=_user_out(user))


def get_me(user: User) -> UserOut:
    return _user_out(user)


def update_me(db: Session, user: User, data: UserUpdate) -> UserOut:
    if data.name is not None:
        user.name = data.name.strip()

    patient = user.patient_profile
    if patient is None:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="No patient profile")

    if data.name is not None:
        patient.name = data.name.strip()
    if data.max_pills_per_60_minutes is not None:
        patient.max_pills_per_60_minutes = data.max_pills_per_60_minutes
    if data.health_notes is not None:
        patient.health_notes = data.health_notes

    db.commit()
    db.refresh(user)
    db.refresh(patient)
    return _user_out(user, patient)
