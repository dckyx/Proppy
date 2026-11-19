"""Zawieszone lub usunięte biuro: API przestaje odpowiadać (strona i CRM pokazują komunikat)."""

from django.http import JsonResponse


class SuspendedTenantMiddleware:
    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        tenant = getattr(request, "tenant", None)
        if tenant is not None and request.path.startswith("/api/"):
            if getattr(tenant, "deleted_at", None):
                return JsonResponse({"detail": "Biuro nie istnieje."}, status=404)
            if getattr(tenant, "suspended_at", None):
                return JsonResponse(
                    {"detail": "Konto biura jest zawieszone. Skontaktuj się z administratorem platformy.", "code": "suspended"},
                    status=403,
                )
        return self.get_response(request)
