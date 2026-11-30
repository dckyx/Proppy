def platform_tenant(request):
    """Funkcja dodaje do szablonów informację, czy superużytkownik platformy wszedł na jakieś biuro."""
    tenant = getattr(request, "platform_tenant", None)
    return {
        "platform_tenant_access": getattr(request, "platform_tenant_access", False),
        "platform_tenant": tenant,
        "platform_tenant_name": getattr(tenant, "name", None),
        "platform_tenant_schema": getattr(tenant, "schema_name", None),
    }
