"""Patient profile model."""

from datetime import datetime

from sqlalchemy import Boolean, DateTime, ForeignKey, Integer, String, Text, func
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base


class Patient(Base):
    __tablename__ = "patients"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    user_id: Mapped[int | None] = mapped_column(
        Integer, ForeignKey("users.id", ondelete="SET NULL"), nullable=True, unique=True
    )
    name: Mapped[str] = mapped_column(String(120), nullable=False)
    max_pills_per_60_minutes: Mapped[int] = mapped_column(Integer, nullable=False, default=3)
    health_notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now(), nullable=False
    )

    owner_user = relationship("User", back_populates="patient_profile")
    links = relationship("PatientUser", back_populates="patient", cascade="all, delete-orphan")
    invitations = relationship("Invitation", back_populates="patient")
    medications = relationship("Medication", back_populates="patient")
    schedules = relationship("Schedule", back_populates="patient")
    dose_logs = relationship("DoseLog", back_populates="patient")
    devices = relationship("Device", back_populates="patient")
