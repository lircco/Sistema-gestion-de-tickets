import os
import shutil

from django.conf import settings
from django.db import migrations


def migrar_adjuntos_a_modelo(apps, schema_editor):
    Ticket = apps.get_model("api", "Ticket")
    AdjuntoTicket = apps.get_model("api", "AdjuntoTicket")

    media_root = str(settings.MEDIA_ROOT)
    private_root = str(settings.PRIVATE_MEDIA_ROOT)

    tickets_con_adjunto = Ticket.objects.exclude(archivo_adjunto="").exclude(
        archivo_adjunto__isnull=True
    )
    for ticket in tickets_con_adjunto:
        if AdjuntoTicket.objects.filter(ticket=ticket).exists():
            continue

        rel_name = ticket.archivo_adjunto.name.replace("\\", "/").lstrip("/")
        nombre_original = os.path.basename(rel_name) or "adjunto"
        tamano = 0

        origen = os.path.normpath(os.path.join(media_root, rel_name))
        destino = os.path.normpath(os.path.join(private_root, rel_name))
        media_root_abs = os.path.abspath(media_root)
        private_root_abs = os.path.abspath(private_root)
        if not os.path.abspath(origen).startswith(media_root_abs + os.sep):
            continue
        if not os.path.abspath(destino).startswith(private_root_abs + os.sep):
            continue
        if os.path.isfile(origen):
            os.makedirs(os.path.dirname(destino), exist_ok=True)
            if not os.path.exists(destino):
                shutil.copy2(origen, destino)
            tamano = os.path.getsize(destino)
        elif os.path.isfile(destino):
            tamano = os.path.getsize(destino)

        AdjuntoTicket.objects.create(
            ticket=ticket,
            archivo=rel_name,
            nombre_original=nombre_original,
            tamano=tamano,
        )


def revertir_migracion_adjuntos(apps, schema_editor):
    # Conservamos Ticket.archivo_adjunto intacto durante la transición, por lo que
    # revertir simplemente elimina las filas migradas sin pérdida de datos.
    AdjuntoTicket = apps.get_model("api", "AdjuntoTicket")
    AdjuntoTicket.objects.all().delete()


class Migration(migrations.Migration):

    dependencies = [
        ("api", "0006_adjuntoticket"),
    ]

    operations = [
        migrations.RunPython(migrar_adjuntos_a_modelo, revertir_migracion_adjuntos),
    ]
