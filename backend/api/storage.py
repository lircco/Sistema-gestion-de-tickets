import os

from django.conf import settings
from django.core.files.storage import FileSystemStorage
from django.utils.deconstruct import deconstructible


@deconstructible
class PrivateMediaStorage(FileSystemStorage):
    """
    Almacenamiento privado fuera de MEDIA_ROOT para adjuntos de tickets.
    Resuelve PRIVATE_MEDIA_ROOT dinámicamente para respetar override_settings en tests
    y evita exponer URLs públicas directas.
    """

    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)

    @property
    def base_location(self):
        return str(settings.PRIVATE_MEDIA_ROOT)

    @property
    def location(self):
        return os.path.abspath(self.base_location)

    def url(self, name):
        raise ValueError("Los archivos privados deben descargarse mediante la API autenticada.")

    def deconstruct(self):
        return ("api.storage.PrivateMediaStorage", [], {})


private_media_storage = PrivateMediaStorage()
