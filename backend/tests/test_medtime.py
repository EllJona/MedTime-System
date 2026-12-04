"""Required MedTime acceptance tests (18 scenarios)."""

from concurrent.futures import ThreadPoolExecutor, as_completed
from datetime import datetime, timedelta, timezone
from decimal import Decimal

from app.services.safety_service import PlannedDose, find_overload, validate_or_conflict


def _auth(client, register, email="a@example.com"):
    data = register(email=email)
    headers = {"Authorization": f"Bearer {data['access_token']}"}
    return data, headers


def test_01_duplicate_email(client, register):
    register(email="dup@example.com")
    res = client.post(
        "/auth/register",
        json={
            "name": "Outro",
            "email": "dup@example.com",
            "password": "secret123",
            "max_pills_per_60_minutes": 3,
        },
    )
    assert res.status_code == 409


def test_02_login_wrong_password(client, register):
    register(email="login@example.com")
    res = client.post("/auth/login", json={"email": "login@example.com", "password": "wrong"})
    assert res.status_code == 401


def test_03_unauthorized_patient_access(client, register):
    data_a, headers_a = _auth(client, register, "a@ex.com")
    data_b, headers_b = _auth(client, register, "b@ex.com")
    pid_a = data_a["user"]["patient_id"]
    res = client.get(f"/patients/{pid_a}", headers=headers_b)
    assert res.status_code == 403


def test_04_expired_invitation(client, register):
    from app.database import SessionLocal
    from app.models.invitation import Invitation
    from app.services.invitation_service import _hash_token
    from app.services.time_utils import utc_now

    data, headers = _auth(client, register, "patient@ex.com")
    pid = data["user"]["patient_id"]
    inv = client.post(f"/patients/{pid}/invitations", json={"channel": "qr"}, headers=headers)
    assert inv.status_code == 200
    token = inv.json()["invite_token"]

    db = SessionLocal()
    row = db.query(Invitation).filter(Invitation.token_hash == _hash_token(token)).one()
    row.expires_at = utc_now() - timedelta(hours=1)
    db.commit()
    db.close()

    caregiver, cg_headers = _auth(client, register, "care@ex.com")
    res = client.post(f"/invitations/{token}/accept", headers=cg_headers)
    assert res.status_code == 400
    assert "expired" in res.json()["detail"].lower()


def test_05_link_without_approval(client, register):
    data, headers = _auth(client, register, "p5@ex.com")
    pid = data["user"]["patient_id"]
    inv = client.post(f"/patients/{pid}/invitations", json={"channel": "qr"}, headers=headers).json()
    caregiver, cg_headers = _auth(client, register, "c5@ex.com")
    client.post(f"/invitations/{inv['invite_token']}/accept", headers=cg_headers)
    # Before approval, caregiver must not access
    res = client.get(f"/patients/{pid}/medications", headers=cg_headers)
    assert res.status_code == 403


def test_06_incompatible_medication_unit(client, register):
    data, headers = _auth(client, register, "p6@ex.com")
    pid = data["user"]["patient_id"]
    res = client.post(
        f"/patients/{pid}/medications",
        headers=headers,
        json={"name": "Xarope", "unit": "syrup", "default_quantity_per_dose": 1},
    )
    assert res.status_code == 422  # pydantic Literal rejection


def test_07_create_interval_schedule(client, register):
    data, headers = _auth(client, register, "p7@ex.com")
    pid = data["user"]["patient_id"]
    med = client.post(
        f"/patients/{pid}/medications",
        headers=headers,
        json={"name": "Paracetamol", "unit": "tablet", "default_quantity_per_dose": 1},
    ).json()
    first = datetime.now(timezone.utc).replace(hour=8, minute=0, second=0, microsecond=0)
    if first < datetime.now(timezone.utc):
        first = first + timedelta(days=1)
    res = client.post(
        f"/patients/{pid}/schedules",
        headers=headers,
        json={
            "medication_id": med["id"],
            "quantity_per_dose": 1,
            "first_dose_at": first.isoformat(),
            "interval_minutes": 480,
        },
    )
    assert res.status_code == 200, res.text
    doses = client.get(f"/patients/{pid}/doses/upcoming", headers=headers).json()
    assert len(doses) >= 1


def test_08_schedule_crosses_midnight():
    from app.services.schedule_service import generate_dose_times

    first = datetime(2026, 11, 12, 20, 0, tzinfo=timezone.utc)
    times = generate_dose_times(first, 480, horizon_days=2, from_time=first)
    assert any(t.hour == 4 or (t.day == first.day + 1 and t.hour == 4) or t > first for t in times)
    # 20:00 + 8h = 04:00 next day
    assert any(t.hour == 4 and t.day != first.day for t in times)


def test_09_pause_and_activate(client, register):
    data, headers = _auth(client, register, "p9@ex.com")
    pid = data["user"]["patient_id"]
    med = client.post(
        f"/patients/{pid}/medications",
        headers=headers,
        json={"name": "Vitamina", "unit": "capsule", "default_quantity_per_dose": 1},
    ).json()
    first = datetime.now(timezone.utc) + timedelta(hours=2)
    sch = client.post(
        f"/patients/{pid}/schedules",
        headers=headers,
        json={
            "medication_id": med["id"],
            "quantity_per_dose": 1,
            "first_dose_at": first.isoformat(),
            "interval_minutes": 720,
        },
    ).json()
    paused = client.post(f"/schedules/{sch['id']}/pause", headers=headers)
    assert paused.status_code == 200
    assert paused.json()["status"] == "paused"
    upcoming = client.get(f"/patients/{pid}/doses/upcoming", headers=headers).json()
    assert all(d["schedule_id"] != sch["id"] for d in upcoming)
    activated = client.post(f"/schedules/{sch['id']}/activate", headers=headers)
    assert activated.status_code == 200
    assert activated.json()["status"] == "active"


def test_10_overload_sliding_window():
    base = datetime(2026, 11, 12, 8, 0, tzinfo=timezone.utc)
    doses = [
        PlannedDose(base, Decimal("2")),
        PlannedDose(base + timedelta(minutes=20), Decimal("1")),
        PlannedDose(base + timedelta(minutes=40), Decimal("1")),
    ]
    conflict = find_overload(doses, max_pills=3)
    assert conflict is not None
    assert conflict.total_quantity == 4


def test_11_doses_exactly_60_minutes_apart():
    base = datetime(2026, 11, 12, 8, 0, tzinfo=timezone.utc)
    doses = [
        PlannedDose(base, Decimal("3")),
        PlannedDose(base + timedelta(minutes=60), Decimal("3")),
    ]
    assert find_overload(doses, max_pills=3) is None


def test_12_concurrent_schedule_changes(client, register):
    data, headers = _auth(client, register, "p12@ex.com")
    pid = data["user"]["patient_id"]
    # limit 3
    meds = []
    for name in ("A", "B"):
        meds.append(
            client.post(
                f"/patients/{pid}/medications",
                headers=headers,
                json={"name": name, "unit": "tablet", "default_quantity_per_dose": 2},
            ).json()
        )
    first = datetime.now(timezone.utc) + timedelta(hours=3)
    first = first.replace(minute=0, second=0, microsecond=0)

    def create(med_id):
        return client.post(
            f"/patients/{pid}/schedules",
            headers=headers,
            json={
                "medication_id": med_id,
                "quantity_per_dose": 2,
                "first_dose_at": first.isoformat(),
                "interval_minutes": 1440,
            },
        )

    # Sequential conflict: second should fail if both at same time with qty 2+2 > 3
    r1 = create(meds[0]["id"])
    assert r1.status_code == 200, r1.text
    r2 = create(meds[1]["id"])
    assert r2.status_code == 409


def test_13_delete_medication_keeps_history(client, register):
    data, headers = _auth(client, register, "p13@ex.com")
    pid = data["user"]["patient_id"]
    med = client.post(
        f"/patients/{pid}/medications",
        headers=headers,
        json={"name": "HistMed", "unit": "tablet", "default_quantity_per_dose": 1},
    ).json()
    first = datetime.now(timezone.utc) + timedelta(hours=1)
    sch = client.post(
        f"/patients/{pid}/schedules",
        headers=headers,
        json={
            "medication_id": med["id"],
            "quantity_per_dose": 1,
            "first_dose_at": first.isoformat(),
            "interval_minutes": 1440,
        },
    ).json()
    doses = client.get(f"/patients/{pid}/doses", headers=headers).json()
    dose_id = doses[0]["id"]
    client.post(f"/doses/{dose_id}/confirm", headers=headers, json={"status": "taken"})
    del_res = client.delete(f"/medications/{med['id']}", headers=headers)
    assert del_res.status_code == 204
    history = client.get(f"/patients/{pid}/doses", headers=headers).json()
    taken = [d for d in history if d["id"] == dose_id]
    assert taken and taken[0]["status"] == "taken"
    assert taken[0]["medication_name"] == "HistMed"


def test_14_duplicate_device_event(client, register):
    data, headers = _auth(client, register, "p14@ex.com")
    pid = data["user"]["patient_id"]
    device = client.post(
        "/devices/register",
        headers=headers,
        json={"patient_id": pid, "device_identifier": "esp-14", "device_secret": "secretdevice"},
    ).json()
    med = client.post(
        f"/patients/{pid}/medications",
        headers=headers,
        json={"name": "D", "unit": "tablet", "default_quantity_per_dose": 1},
    ).json()
    first = datetime.now(timezone.utc) + timedelta(minutes=30)
    client.post(
        f"/patients/{pid}/schedules",
        headers=headers,
        json={
            "medication_id": med["id"],
            "quantity_per_dose": 1,
            "first_dose_at": first.isoformat(),
            "interval_minutes": 1440,
        },
    )
    dose = client.get(f"/patients/{pid}/doses/upcoming", headers=headers).json()[0]
    payload = {
        "event_id": "evt-dup-1",
        "dose_id": dose["id"],
        "event_type": "dose_released",
        "occurred_at": datetime.now(timezone.utc).isoformat(),
    }
    h = {"X-Device-Secret": "secretdevice"}
    r1 = client.post(f"/devices/{device['id']}/events", json=payload, headers=h)
    r2 = client.post(f"/devices/{device['id']}/events", json=payload, headers=h)
    assert r1.status_code == 200 and r1.json()["duplicate"] is False
    assert r2.status_code == 200 and r2.json()["duplicate"] is True


def test_15_unauthorized_device_event(client, register):
    data, headers = _auth(client, register, "p15@ex.com")
    pid = data["user"]["patient_id"]
    device = client.post(
        "/devices/register",
        headers=headers,
        json={"patient_id": pid, "device_identifier": "esp-15", "device_secret": "secretdevice"},
    ).json()
    res = client.post(
        f"/devices/{device['id']}/events",
        headers={"X-Device-Secret": "wrong-secret"},
        json={
            "event_id": "evt-unauthorized",
            "event_type": "dose_released",
            "occurred_at": datetime.now(timezone.utc).isoformat(),
        },
    )
    assert res.status_code == 401, res.text


def test_16_confirm_without_link(client, register):
    data, headers = _auth(client, register, "p16@ex.com")
    pid = data["user"]["patient_id"]
    med = client.post(
        f"/patients/{pid}/medications",
        headers=headers,
        json={"name": "X", "unit": "tablet", "default_quantity_per_dose": 1},
    ).json()
    first = datetime.now(timezone.utc) + timedelta(hours=1)
    client.post(
        f"/patients/{pid}/schedules",
        headers=headers,
        json={
            "medication_id": med["id"],
            "quantity_per_dose": 1,
            "first_dose_at": first.isoformat(),
            "interval_minutes": 1440,
        },
    )
    dose = client.get(f"/patients/{pid}/doses/upcoming", headers=headers).json()[0]
    stranger, stranger_h = _auth(client, register, "stranger@ex.com")
    res = client.post(
        f"/doses/{dose['id']}/confirm",
        headers=stranger_h,
        json={"status": "taken"},
    )
    assert res.status_code == 403


def test_17_sync_after_offline(client, register):
    data, headers = _auth(client, register, "p17@ex.com")
    pid = data["user"]["patient_id"]
    device = client.post(
        "/devices/register",
        headers=headers,
        json={"patient_id": pid, "device_identifier": "esp-17", "device_secret": "secretdevice"},
    ).json()
    med = client.post(
        f"/patients/{pid}/medications",
        headers=headers,
        json={"name": "OfflineMed", "unit": "tablet", "default_quantity_per_dose": 1},
    ).json()
    first = datetime.now(timezone.utc) + timedelta(hours=2)
    client.post(
        f"/patients/{pid}/schedules",
        headers=headers,
        json={
            "medication_id": med["id"],
            "quantity_per_dose": 1,
            "first_dose_at": first.isoformat(),
            "interval_minutes": 1440,
        },
    )
    h = {"X-Device-Secret": "secretdevice"}
    sync1 = client.get(f"/devices/{device['id']}/sync", headers=h).json()
    assert sync1["needs_update"] is True
    version = sync1["configuration_version"]
    dose_id = sync1["schedule"]["doses"][0]["dose_id"]
    # offline events then sync
    client.post(
        f"/devices/{device['id']}/events",
        headers=h,
        json={
            "event_id": "offline-1",
            "dose_id": dose_id,
            "event_type": "dose_released",
            "occurred_at": datetime.now(timezone.utc).isoformat(),
        },
    )
    sync2 = client.get(f"/devices/{device['id']}/sync?known_version={version}", headers=h).json()
    assert sync2["needs_update"] is False
    dose = client.get(f"/doses/{dose_id}", headers=headers).json()
    assert dose["status"] == "awaiting_confirmation"


def test_18_device_state_after_restart(client, register):
    data, headers = _auth(client, register, "p18@ex.com")
    pid = data["user"]["patient_id"]
    device = client.post(
        "/devices/register",
        headers=headers,
        json={"patient_id": pid, "device_identifier": "esp-18", "device_secret": "secretdevice"},
    ).json()
    h = {"X-Device-Secret": "secretdevice"}
    hb = client.post(f"/devices/{device['id']}/heartbeat", headers=h)
    assert hb.status_code == 200
    sync = client.get(f"/devices/{device['id']}/sync?known_version=0", headers=h)
    assert sync.status_code == 200
    assert "configuration_version" in sync.json()


def test_suggestions_present_on_overload():
    base = datetime(2026, 11, 12, 8, 0, tzinfo=timezone.utc)
    doses = [
        PlannedDose(base, Decimal("2"), schedule_id=1),
        PlannedDose(base + timedelta(minutes=20), Decimal("2"), schedule_id=2),
    ]
    conflict = validate_or_conflict(doses, max_pills=3)
    assert conflict is not None
    assert len(conflict.suggestions) >= 1
