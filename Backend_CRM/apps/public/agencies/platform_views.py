from django.contrib import messages
from django.contrib.auth.decorators import login_required, user_passes_test
from django.db import connection
from django.shortcuts import get_object_or_404, redirect
from django_tenants.utils import get_public_schema_name

from Backend_CRM.platform_tenant_middleware import SESSION_KEY

from .models import Agency


def _is_platform_superuser(user) -> bool:
    return bool(user.is_authenticated and user.is_superuser)


@login_required
@user_passes_test(_is_platform_superuser)
def enter_tenant(request, schema_name: str):
    """Superużytkownik platformy — sesja na schemacie tenanta biura."""
    connection.set_schema_to_public()
    agency = get_object_or_404(Agency, schema_name=schema_name)

    if agency.deleted_at is not None:
        messages.error(request, f"Agency '{agency.name}' is deleted.")
        return redirect("admin:index")

    if agency.schema_name == get_public_schema_name():
        messages.error(request, "Cannot enter the public schema as a tenant.")
        return redirect("admin:index")

    request.session[SESSION_KEY] = agency.schema_name
    messages.success(
        request,
        f"Now managing tenant: {agency.name} ({agency.schema_name}). "
        "Use 'Exit tenant' to return to the SaaS admin.",
    )
    return redirect("admin:index")


@login_required
@user_passes_test(_is_platform_superuser)
def exit_tenant(request):
    """Wyjście ze schematu tenanta — powrót do publicznego admina SaaS."""
    previous = request.session.pop(SESSION_KEY, None)
    connection.set_schema_to_public()
    if previous:
        messages.info(request, f"Exited tenant '{previous}'. Back on public admin.")
    return redirect("admin:index")
