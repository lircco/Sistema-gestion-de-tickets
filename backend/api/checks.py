from pathlib import Path

from django.conf import settings
from django.core.checks import Error, Tags, register


@register(Tags.security)
def check_private_media_isolation(app_configs, **kwargs):
    """Verifica que el almacenamiento privado de adjuntos no esté dentro de MEDIA_ROOT."""
    errors = []
    media_root = Path(settings.MEDIA_ROOT).resolve()
    private_root = Path(settings.PRIVATE_MEDIA_ROOT).resolve()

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

    return errors
