"""
Zdarzenia domenowe (wzorzec Observer).

Widok zgłasza, że coś się stało (`emit(lead_created, lead=...)`), a to, co ma z tego wyniknąć
(wpis w audycie, powiadomienie, e-mail), robią odbiorniki zarejestrowane w `event_handlers.py`.
Dzięki temu widoki nie znają się z powiadomieniami i dziennikiem, a nowy odbiorca zdarzenia
(np. webhook) to jeden dodatkowy odbiornik, bez ruszania widoków.

Używamy `Signal.send_robust`: błąd odbiornika jest tylko logowany i nie psuje żądania użytkownika.
"""

from __future__ import annotations

import logging

from django.dispatch import Signal

logger = logging.getLogger(__name__)

# lead, source ("manual" = wpisany w CRM, "website" = formularz na stronie biura)
lead_created = Signal()

# entity_type, instance, old, new, actor: zmiana pól śledzonej encji (oferta, umowa)
entity_changed = Signal()

# deletion_request, actor: agent prosi o usunięcie klienta
client_deletion_requested = Signal()

# deletion_request, approved, client (lub None), actor: administrator zdecydował
client_deletion_decided = Signal()


def emit(signal: Signal, **payload) -> None:
    """Wyślij zdarzenie; wyjątki odbiorników trafiają do logu, nie do użytkownika."""
    for receiver, result in signal.send_robust(sender=None, **payload):
        if isinstance(result, Exception):
            logger.warning(
                "Odbiornik zdarzenia %s zgłosił błąd", getattr(receiver, "__name__", receiver),
                exc_info=result,
            )
