"""Treatment schedule endpoints."""

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.database import get_db
from app.models.user import User
from app.schemas.schedule import ScheduleCreate, ScheduleOut, ScheduleUpdate
from app.security.authentication import get_current_user
from app.security.permissions import require_patient_access
from app.services import schedule_service

router = APIRouter(tags=["schedules"])


@router.post("/patients/{patient_id}/schedules", response_model=ScheduleOut)
def create_schedule(
    patient_id: int,
    data: ScheduleCreate,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    patient, _ = require_patient_access(db, patient_id, user, permission="manage_schedules")
    return schedule_service.create_schedule(db, patient, data)


@router.get("/patients/{patient_id}/schedules", response_model=list[ScheduleOut])
def list_schedules(
    patient_id: int,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    require_patient_access(db, patient_id, user, permission="view")
    return schedule_service.list_schedules(db, patient_id)


@router.get("/schedules/{schedule_id}", response_model=ScheduleOut)
def get_schedule(
    schedule_id: int,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    schedule = schedule_service.get_schedule(db, schedule_id)
    require_patient_access(db, schedule.patient_id, user, permission="view")
    return schedule_service._schedule_out(schedule)


@router.put("/schedules/{schedule_id}", response_model=ScheduleOut)
def update_schedule(
    schedule_id: int,
    data: ScheduleUpdate,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    schedule = schedule_service.get_schedule(db, schedule_id)
    patient, _ = require_patient_access(db, schedule.patient_id, user, permission="manage_schedules")
    return schedule_service.update_schedule(db, patient, schedule, data)


@router.delete("/schedules/{schedule_id}", status_code=204)
def delete_schedule(
    schedule_id: int,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    schedule = schedule_service.get_schedule(db, schedule_id)
    require_patient_access(db, schedule.patient_id, user, permission="manage_schedules")
    schedule_service.delete_schedule(db, schedule)


@router.post("/schedules/{schedule_id}/pause", response_model=ScheduleOut)
def pause_schedule(
    schedule_id: int,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    schedule = schedule_service.get_schedule(db, schedule_id)
    require_patient_access(db, schedule.patient_id, user, permission="manage_schedules")
    return schedule_service.pause_schedule(db, schedule)


@router.post("/schedules/{schedule_id}/activate", response_model=ScheduleOut)
def activate_schedule(
    schedule_id: int,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    schedule = schedule_service.get_schedule(db, schedule_id)
    patient, _ = require_patient_access(db, schedule.patient_id, user, permission="manage_schedules")
    return schedule_service.activate_schedule(db, patient, schedule)
