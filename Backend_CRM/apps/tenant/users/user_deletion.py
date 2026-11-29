"""Usuwanie użytkownika: sprawdzenie blokad, przepisanie ofert i wykonanie usunięcia."""

from __future__ import annotations

from django.contrib.auth import get_user_model
from django.db import transaction
from django.utils import timezone
from rest_framework.response import Response

from apps.tenant.users.user_identity import _release_identity

User = get_user_model()


def _agent_offers(user):
    """Oferty (nieusunięte, także archiwalne) prowadzone przez użytkownika."""
    from apps.tenant.properties.models import Property

    return Property.objects.filter(agent=user, deleted_at__isnull=True)


def _person_name(user) -> str:
    return f"{user.first_name} {user.last_name}".strip() or user.email


def deletion_blocked(user):
    """Odpowiedź z błędem, jeśli konta nie wolno usunąć (właściciel, ostatni admin)."""
    if user.is_owner:
        return Response(
            {"detail": "Konta właściciela biura nie można usunąć."}, status=403
        )
    if user.role == "admin":
        other_admins = (
            User.objects.filter(role="admin", is_active=True, deleted_at__isnull=True)
            .exclude(pk=user.pk)
            .exists()
        )
        if not other_admins:
            return Response(
                {"detail": "Nie można usunąć ostatniego administratora."},
                status=400,
            )
    return None


def resolve_offer_assignments(user, data) -> tuple[dict[int, int] | None, Response | None]:
    """
    Komu przypisać oferty usuwanego użytkownika. Ciało żądania:
      {"mode": "all", "agent": <id>}  - wszystkie oferty do jednego agenta,
      {"mode": "individual", "assignments": {"<id oferty>": <id agenta>, ...}}
    Każda oferta musi dostać nowego agenta, inaczej błąd 400.
    """
    data = data if isinstance(data, dict) else {}
    offers = list(_agent_offers(user))
    if not offers:
        return {}, None
    candidates = {
        u.pk
        for u in User.objects.filter(is_active=True, deleted_at__isnull=True).exclude(
            pk=user.pk
        )
    }

    def valid(value):
        try:
            return int(value) if int(value) in candidates else None
        except (TypeError, ValueError):
            return None

    mode = data.get("mode")
    if mode == "all":
        agent = valid(data.get("agent"))
        if agent is None:
            return None, Response(
                {"detail": "Wybierz agenta, który przejmie oferty."}, status=400
            )
        return {o.pk: agent for o in offers}, None
    if mode == "individual":
        raw = data.get("assignments")
        raw = raw if isinstance(raw, dict) else {}
        result, missing = {}, []
        for offer in offers:
            agent = valid(raw.get(str(offer.pk)))
            if agent is None:
                missing.append(offer.pk)
            else:
                result[offer.pk] = agent
        if missing:
            return None, Response(
                {"detail": "Przypisz każdą ofertę do agenta.", "unassigned": missing},
                status=400,
            )
        return result, None
    return None, Response({"detail": "Nieprawidłowy sposób przypisania ofert."}, status=400)


def _execute_user_deletion(actor, user, assignments: dict[int, int]) -> int:
    """Przepisuje oferty i usuwa konto (jedna transakcja). Zwraca liczbę przepisanych ofert."""
    from apps.tenant.operations.notifications.notify import notify_user, write_audit

    offers = list(_agent_offers(user))
    candidates = {
        u.pk: u
        for u in User.objects.filter(is_active=True, deleted_at__isnull=True).exclude(
            pk=user.pk
        )
    }
    counts: dict[int, int] = {}
    with transaction.atomic():
        for offer in offers:
            new_agent = candidates.get(assignments.get(offer.pk))
            if new_agent is None:
                raise ValueError("offers_changed")
            write_audit(
                user=actor,
                event_type="reassign",
                entity_type="Property",
                entity_id=offer.pk,
                old_value={"agent_id": user.pk},
                new_value={"agent_id": new_agent.pk},
            )
            offer.agent = new_agent
            offer.save(update_fields=["agent"])
            counts[new_agent.pk] = counts.get(new_agent.pk, 0) + 1

        write_audit(
            user=actor,
            event_type="delete",
            entity_type="User",
            entity_id=user.pk,
            old_value={"email": user.email, "role": user.role},
        )
        user.deleted_at = timezone.now()
        user.is_active = False
        _release_identity(user)
        user.save(update_fields=["deleted_at", "is_active", "email", "username"])

    for agent_id, count in counts.items():
        notify_user(
            candidates[agent_id],
            title="Przejęte oferty",
            message=f"Przejmujesz {count} ofert po {_person_name(user)}.",
            type="system",
            link_url="/crm/properties",
        )
    return len(offers)
