"""60-minute sliding-window overload detection and suggestions."""

from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime, timedelta
from decimal import Decimal

from app.schemas.schedule import OverloadConflict, OverloadSuggestion


@dataclass
class PlannedDose:
    scheduled_at: datetime
    quantity: Decimal
    schedule_id: int | None = None
    label: str | None = None


def find_overload(
    doses: list[PlannedDose],
    max_pills: int,
    window_minutes: int = 60,
) -> OverloadConflict | None:
    """
    Check any continuous window of `window_minutes`.

    Boundary rule: doses exactly `window_minutes` apart are NOT in the same
    open-closed window [t, t+window). So 08:00 and 09:00 with window=60
    do not stack together.
    """
    if not doses:
        return None

    ordered = sorted(doses, key=lambda d: d.scheduled_at)
    n = len(ordered)

    for i in range(n):
        window_start = ordered[i].scheduled_at
        window_end = window_start + timedelta(minutes=window_minutes)
        total = Decimal("0")
        involved: list[datetime] = []
        for j in range(i, n):
            t = ordered[j].scheduled_at
            if t >= window_end:
                break
            total += Decimal(str(ordered[j].quantity))
            involved.append(t)
        if total > Decimal(str(max_pills)):
            return OverloadConflict(
                total_quantity=float(total),
                window_start=window_start,
                window_end=window_end,
                involved_times=involved,
                suggestions=[],
            )
    return None


def build_suggestions(
    conflicting_dose: PlannedDose,
    all_doses: list[PlannedDose],
    max_pills: int,
) -> list[OverloadSuggestion]:
    """Propose schedule shifts without changing quantity or interval."""
    suggestions: list[OverloadSuggestion] = []
    base = conflicting_dose.scheduled_at

    for delta_min, kind, desc in (
        (30, "delay_30m", "Adiar esta dose em 30 minutos"),
        (60, "delay_60m", "Adiar esta dose em 1 hora"),
    ):
        candidate = PlannedDose(
            scheduled_at=base + timedelta(minutes=delta_min),
            quantity=conflicting_dose.quantity,
            schedule_id=conflicting_dose.schedule_id,
        )
        trial = [d for d in all_doses if d is not conflicting_dose] + [candidate]
        # Replace by time match for the conflicting one when lists are rebuilt
        trial = [
            d
            for d in all_doses
            if not (
                d.scheduled_at == conflicting_dose.scheduled_at
                and d.schedule_id == conflicting_dose.schedule_id
                and d.quantity == conflicting_dose.quantity
            )
        ] + [candidate]
        if find_overload(trial, max_pills) is None:
            suggestions.append(
                OverloadSuggestion(
                    kind=kind,
                    description=desc,
                    proposed_first_dose_at=candidate.scheduled_at,
                    related_schedule_id=conflicting_dose.schedule_id,
                )
            )

    # Scan -2h .. +3h preferring slots that already have other meds
    occupied = {d.scheduled_at for d in all_doses if d.scheduled_at != base}
    scored: list[tuple[int, datetime]] = []
    for offset in range(-120, 181, 15):
        if offset == 0:
            continue
        candidate_time = base + timedelta(minutes=offset)
        candidate = PlannedDose(
            scheduled_at=candidate_time,
            quantity=conflicting_dose.quantity,
            schedule_id=conflicting_dose.schedule_id,
        )
        trial = [
            d
            for d in all_doses
            if not (
                d.scheduled_at == conflicting_dose.scheduled_at
                and d.schedule_id == conflicting_dose.schedule_id
                and d.quantity == conflicting_dose.quantity
            )
        ] + [candidate]
        if find_overload(trial, max_pills) is None:
            score = 10 if candidate_time in occupied else 0
            score -= abs(offset) // 15
            scored.append((score, candidate_time))

    if scored:
        scored.sort(key=lambda x: (-x[0], abs((x[1] - base).total_seconds())))
        best = scored[0][1]
        suggestions.append(
            OverloadSuggestion(
                kind="align_safe_slot",
                description="Realocar para horário seguro (preferindo slots já ocupados)",
                proposed_first_dose_at=best,
                related_schedule_id=conflicting_dose.schedule_id,
            )
        )

    # Deduplicate by proposed time
    seen: set[datetime] = set()
    unique: list[OverloadSuggestion] = []
    for s in suggestions:
        key = s.proposed_first_dose_at
        if key in seen:
            continue
        seen.add(key)
        unique.append(s)
    return unique[:5]


def validate_or_conflict(
    doses: list[PlannedDose],
    max_pills: int,
    focus: PlannedDose | None = None,
) -> OverloadConflict | None:
    conflict = find_overload(doses, max_pills)
    if conflict is None:
        return None
    focus_dose = focus or PlannedDose(
        scheduled_at=conflict.involved_times[-1],
        quantity=Decimal("1"),
    )
    # Prefer the last involved time as the one that tipped the window
    for d in doses:
        if d.scheduled_at == conflict.involved_times[-1]:
            focus_dose = d
            break
    conflict.suggestions = build_suggestions(focus_dose, doses, max_pills)
    return conflict
