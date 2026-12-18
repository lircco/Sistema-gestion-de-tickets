from django.conf import settings
from django.core.checks import Error, Tags, Warning, register


@register(Tags.security)
def check_sla_and_cache_settings(app_configs, **kwargs):
    errors = []

    sla_prioridad = getattr(settings, "SLA_HORAS_POR_PRIORIDAD", {}) or {}
    for prioridad, horas in sla_prioridad.items():
        if not isinstance(horas, int) or isinstance(horas, bool) or horas <= 0:
            errors.append(
                Error(
                    f"SLA_HORAS_POR_PRIORIDAD['{prioridad}']={horas!r} debe ser un entero positivo.",
                    hint="Configurá SLA_HOURS_ALTA/MEDIA/BAJA con horas mayores a 0.",
                    id="api.E020",
                )
            )

    sla_categoria = getattr(settings, "SLA_HORAS_POR_CATEGORIA", {}) or {}
    for categoria, horas in sla_categoria.items():
        if not isinstance(horas, int) or isinstance(horas, bool) or horas <= 0:
            errors.append(
                Error(
                    f"SLA_HORAS_POR_CATEGORIA['{categoria}']={horas!r} debe ser un entero positivo.",
                    hint="Cada override de SLA por categoría debe definir horas > 0.",
                    id="api.E020",
                )
            )

    redis_url = (getattr(settings, "REDIS_URL", "") or "").strip()
    if redis_url and not redis_url.startswith(("redis://", "rediss://", "unix://")):
        errors.append(
            Error(
                f"REDIS_URL='{redis_url}' tiene un esquema inválido.",
                hint="Usá redis://, rediss:// o unix:// (por ejemplo redis://redis:6379/1).",
                id="api.E021",
            )
        )

    backend = settings.CACHES.get("default", {}).get("BACKEND", "")
    if (
        not settings.DEBUG
        and not getattr(settings, "_TESTING", False)
        and "locmem" in backend.lower()
    ):
        errors.append(
            Warning(
                "CACHES['default'] usa LocMemCache con DEBUG=False.",
                hint=(
                    "Definí REDIS_URL en producción para compartir AutenticacionRateThrottle "
                    "entre múltiples workers de Gunicorn."
                ),
                id="api.W020",
            )
        )

    return errors
