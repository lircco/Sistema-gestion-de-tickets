from pathlib import Path

from django.conf import settings
from django.core.checks import Error, Tags, Warning, register


@register(Tags.security)
def check_jwt_cookie_settings(app_configs, **kwargs):
    errors = []

    samesite = getattr(settings, "JWT_AUTH_COOKIE_SAMESITE", "Lax")
    secure = getattr(settings, "JWT_AUTH_COOKIE_SECURE", False)
    allow_all_cors = getattr(settings, "CORS_ALLOW_ALL_ORIGINS", False)
    allow_creds = getattr(settings, "CORS_ALLOW_CREDENTIALS", False)

    if samesite not in {"Lax", "Strict", "None"}:
        errors.append(
            Error(
                f"JWT_AUTH_COOKIE_SAMESITE='{samesite}' no es válido.",
                hint="Usá 'Lax', 'Strict' o 'None'.",
                id="api.E001",
            )
        )

    if samesite == "None" and not secure:
        errors.append(
            Error(
                "JWT_AUTH_COOKIE_SAMESITE='None' requiere JWT_AUTH_COOKIE_SECURE=True.",
                hint="Los navegadores descartan cookies SameSite=None sin el flag Secure.",
                id="api.E002",
            )
        )

    if allow_all_cors and allow_creds:
        errors.append(
            Error(
                "CORS_ALLOW_ALL_ORIGINS=True es incompatible con CORS_ALLOW_CREDENTIALS=True.",
                hint="Definí explícitamente CORS_ALLOWED_ORIGINS para evitar exposición de cookies.",
                id="api.E003",
            )
        )

    if not settings.DEBUG and not getattr(settings, "_TESTING", False) and not secure:
        errors.append(
            Warning(
                "JWT_AUTH_COOKIE_SECURE está desactivado con DEBUG=False.",
                hint="Activá DJANGO_HTTPS=True o JWT_COOKIE_SECURE=True cuando sirvas por HTTPS.",
                id="api.W001",
            )
        )

    return errors


@register(Tags.security)
def check_private_media_isolation(app_configs, **kwargs):
    """Verifica que el almacenamiento privado de adjuntos no esté dentro de MEDIA_ROOT ni en BASE_DIR."""
    errors = []
    media_root = Path(settings.MEDIA_ROOT).resolve()
    private_root = Path(settings.PRIVATE_MEDIA_ROOT).resolve()
    base_dir = Path(settings.BASE_DIR).resolve()

    if private_root == media_root or media_root in private_root.parents:
        errors.append(
            Error(
                "PRIVATE_MEDIA_ROOT no puede coincidir ni estar dentro de MEDIA_ROOT.",
                hint=(
                    "Configurá PRIVATE_MEDIA_ROOT en un directorio separado fuera de MEDIA_ROOT "
                    "para evitar que /media/ exponga adjuntos privados."
                ),
                id="api.E010",
            )
        )

    if private_root == base_dir or private_root in media_root.parents:
        errors.append(
            Error(
                "PRIVATE_MEDIA_ROOT no puede apuntar a BASE_DIR ni a un directorio padre de MEDIA_ROOT.",
                hint="Usá un subdirectorio dedicado como BASE_DIR / 'private_media'.",
                id="api.E011",
            )
        )

    return errors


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
