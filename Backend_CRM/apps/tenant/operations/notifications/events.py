"""Zdarzenia w systemie, zrobione według wzorca Observer."""

from __future__ import annotations

import logging

from django.dispatch import Signal

logger = logging.getLogger(__name__)

# lead i source (skąd pochodzi lead)
lead_created = Signal()

# entity_type, instance, old, new, actor: zmiana pól śledzonego obiektu
entity_changed = Signal()

# deletion_request, actor: agent prosi o usunięcie klienta
client_deletion_requested = Signal()

# deletion_request, approved, client (albo None), actor: administrator podjął decyzję
client_deletion_decided = Signal()


def emit(signal: Signal, **payload) -> None:
    """Wysyła zdarzenie. Błędy odbiorników trafiają do logu, a nie do użytkownika."""
    for receiver, result in signal.send_robust(sender=None, **payload):
        if isinstance(result, Exception):
            logger.warning(
                "Odbiornik zdarzenia %s zgłosił błąd", getattr(receiver, "__name__", receiver),
                exc_info=result,
            )
