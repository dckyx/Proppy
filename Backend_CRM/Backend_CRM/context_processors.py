def platform_tenant(request):
    """Stan przełączania tenanta (superużytkownik platformy) — do szablonów."""
    tenant = getattr(request, "platform_tenant", None)
    return {
        "platform_tenant_access": getattr(request, "platform_tenant_access", False),
        "platform_tenant": tenant,
        "platform_tenant_name": getattr(tenant, "name", None),
        "platform_tenant_schema": getattr(tenant, "schema_name", None),
    }
