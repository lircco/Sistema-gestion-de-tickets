import importlib
import os
import shutil
import tempfile

from django.apps import apps
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import SimpleTestCase, override_settings
from django.urls import reverse
from rest_framework import status
from rest_framework.test import APITestCase

from api.checks import check_private_media_isolation
from api.models import AdjuntoTicket, Area, Categoria, Ticket, Usuario

MEDIA_TEMPORAL = tempfile.mkdtemp()
PRIVATE_MEDIA_TEMPORAL = tempfile.mkdtemp()
PNG_1x1 = (
    b"\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR\x00\x00\x00\x01\x00\x00\x00\x01\x08\x06\x00\x00\x00\x1f\x15\xc4\x89"
    b"\x00\x00\x00\rIDATx\x9cc\xf8\x0f\x00\x00\x01\x01\x00\x05\x18\xd8N\x00\x00\x00\x00IEND\xaeB`\x82"
)
PDF_MINIMO = b"%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF"


@override_settings(MEDIA_ROOT=MEDIA_TEMPORAL, PRIVATE_MEDIA_ROOT=PRIVATE_MEDIA_TEMPORAL)
class AdjuntosTests(APITestCase):
    @classmethod
    def tearDownClass(cls):
        super().tearDownClass()
        shutil.rmtree(MEDIA_TEMPORAL, ignore_errors=True)
        shutil.rmtree(PRIVATE_MEDIA_TEMPORAL, ignore_errors=True)

    def setUp(self):
        self.area = Area.objects.create(nombre="Soporte")
        self.categoria = Categoria.objects.create(nombre="General")
        self.alumno = Usuario.objects.create_user(username="alumno", password="x")
        self.otro_alumno = Usuario.objects.create_user(username="otro", password="x")
        self.client.force_authenticate(self.alumno)

    def _crear(self, archivo, campo="archivo_adjunto"):
        return self.client.post(
            reverse("ticket-list"),
            {
                "titulo": "Con adjunto",
                "descripcion": "d",
                "area_responsable": self.area.id,
                "categoria": self.categoria.id,
                campo: archivo,
            },
            format="multipart",
        )

    def test_acepta_una_imagen_y_la_guarda_en_storage_privado(self):
        response = self._crear(SimpleUploadedFile("captura.png", PNG_1x1, content_type="image/png"))
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertEqual(len(response.data["adjuntos"]), 1)
        self.assertEqual(response.data["adjuntos"][0]["nombre_original"], "captura.png")
        self.assertEqual(response.data["adjuntos"][0]["tamano"], len(PNG_1x1))

        adjunto = AdjuntoTicket.objects.get(pk=response.data["adjuntos"][0]["id"])
        ruta_privada = os.path.join(PRIVATE_MEDIA_TEMPORAL, adjunto.archivo.name)
        ruta_publica = os.path.join(MEDIA_TEMPORAL, adjunto.archivo.name)
        self.assertTrue(os.path.isfile(ruta_privada))
        self.assertFalse(os.path.exists(ruta_publica))

    def test_acepta_multiples_adjuntos_en_un_solo_ticket(self):
        f1 = SimpleUploadedFile("foto1.png", PNG_1x1, content_type="image/png")
        f2 = SimpleUploadedFile("constancia.pdf", PDF_MINIMO, content_type="application/pdf")
        response = self._crear([f1, f2], campo="adjuntos")

        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        nombres = [a["nombre_original"] for a in response.data["adjuntos"]]
        self.assertEqual(nombres, ["foto1.png", "constancia.pdf"])
        self.assertEqual(AdjuntoTicket.objects.filter(ticket_id=response.data["id"]).count(), 2)

    def test_rechaza_extensiones_no_permitidas_y_svg_explicito(self):
        for nombre in ("script.html", "imagen.svg", "programa.exe"):
            response = self._crear(SimpleUploadedFile(nombre, b"<script>alert(1)</script>"))
            self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST, nombre)
            self.assertIn("archivo_adjunto", response.data)

        svg_disfrazado = SimpleUploadedFile(
            "vector.png", b"<svg onload=alert(1)></svg>", content_type="image/svg+xml"
        )
        res_svg = self._crear([svg_disfrazado], campo="adjuntos")
        self.assertEqual(res_svg.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("adjuntos", res_svg.data)

    def test_rechaza_archivos_de_mas_de_5_mb(self):
        grande = SimpleUploadedFile("grande.pdf", b"0" * (5 * 1024 * 1024 + 1), content_type="application/pdf")
        response = self._crear(grande)
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("archivo_adjunto", response.data)

    def test_rechaza_mas_de_5_adjuntos_por_ticket(self):
        archivos = [
            SimpleUploadedFile(f"img_{i}.png", PNG_1x1, content_type="image/png") for i in range(6)
        ]
        response = self._crear(archivos, campo="adjuntos")
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("adjuntos", response.data)


@override_settings(MEDIA_ROOT=MEDIA_TEMPORAL, PRIVATE_MEDIA_ROOT=PRIVATE_MEDIA_TEMPORAL)
class DescargaAdjuntoTests(APITestCase):
    def setUp(self):
        area = Area.objects.create(nombre="Soporte")
        otra_area = Area.objects.create(nombre="Alumnado")
        categoria = Categoria.objects.create(nombre="General")
        self.alumno = Usuario.objects.create_user(username="alumno", password="x")
        self.otro_alumno = Usuario.objects.create_user(username="otro", password="x")
        self.staff_area = Usuario.objects.create_user(username="s1", password="x", rol=Usuario.Roles.STAFF, area=area)
        self.staff_otra = Usuario.objects.create_user(username="s2", password="x", rol=Usuario.Roles.STAFF, area=otra_area)

        self.ticket = Ticket.objects.create(
            titulo="t", descripcion="d", creado_por=self.alumno, area_responsable=area, categoria=categoria,
        )
        self.adjunto_1 = AdjuntoTicket.objects.create(
            ticket=self.ticket,
            archivo=SimpleUploadedFile("captura.png", PNG_1x1, content_type="image/png"),
            nombre_original="captura.png",
            tamano=len(PNG_1x1),
        )
        self.adjunto_2 = AdjuntoTicket.objects.create(
            ticket=self.ticket,
            archivo=SimpleUploadedFile("doc.pdf", PDF_MINIMO, content_type="application/pdf"),
            nombre_original="doc.pdf",
            tamano=len(PDF_MINIMO),
        )
        self.ticket_otro = Ticket.objects.create(
            titulo="t_otro", descripcion="d", creado_por=self.otro_alumno, area_responsable=otra_area, categoria=categoria,
        )
        self.adjunto_ajeno = AdjuntoTicket.objects.create(
            ticket=self.ticket_otro,
            archivo=SimpleUploadedFile("secreto.pdf", PDF_MINIMO, content_type="application/pdf"),
            nombre_original="secreto.pdf",
            tamano=len(PDF_MINIMO),
        )
        self.sin_adjunto = Ticket.objects.create(
            titulo="t2", descripcion="d", creado_por=self.alumno, area_responsable=area, categoria=categoria,
        )
        self.url = reverse("ticket-adjunto", args=[self.ticket.id])
        self.url_detalle_2 = reverse("ticket-adjunto-detalle", args=[self.ticket.id, self.adjunto_2.id])

    def _get(self, usuario, url=None):
        self.client.force_authenticate(usuario)
        return self.client.get(url or self.url)

    def test_el_creador_descarga_su_adjunto_y_cada_adjunto_por_id(self):
        response = self._get(self.alumno)
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response["Content-Type"], "image/png")
        self.assertEqual(response["X-Content-Type-Options"], "nosniff")
        self.assertEqual(b"".join(response.streaming_content), PNG_1x1)

        response_pdf = self._get(self.alumno, self.url_detalle_2)
        self.assertEqual(response_pdf.status_code, status.HTTP_200_OK)
        self.assertEqual(response_pdf["Content-Type"], "application/pdf")
        self.assertEqual(response_pdf["X-Content-Type-Options"], "nosniff")
        self.assertEqual(b"".join(response_pdf.streaming_content), PDF_MINIMO)

    def test_staff_del_area_puede_verlo(self):
        self.assertEqual(self._get(self.staff_area).status_code, status.HTTP_200_OK)
        self.assertEqual(self._get(self.staff_area, self.url_detalle_2).status_code, status.HTTP_200_OK)

    def test_otro_alumno_o_staff_de_otra_area_no_pueden(self):
        self.assertEqual(self._get(self.otro_alumno).status_code, status.HTTP_404_NOT_FOUND)
        self.assertEqual(self._get(self.staff_otra).status_code, status.HTTP_404_NOT_FOUND)
        self.assertEqual(self._get(self.otro_alumno, self.url_detalle_2).status_code, status.HTTP_404_NOT_FOUND)
        self.assertEqual(self._get(self.staff_otra, self.url_detalle_2).status_code, status.HTTP_404_NOT_FOUND)

    def test_idor_cruzado_entre_tickets_devuelve_404(self):
        # El alumno pide un adjunto perteneciente a otro ticket usando el ID de su propio ticket.
        url_idor = reverse("ticket-adjunto-detalle", args=[self.ticket.id, self.adjunto_ajeno.id])
        self.assertEqual(self._get(self.alumno, url_idor).status_code, status.HTTP_404_NOT_FOUND)

    def test_anonimo_no_puede(self):
        self.client.force_authenticate(None)
        self.assertEqual(self.client.get(self.url).status_code, status.HTTP_401_UNAUTHORIZED)
        self.assertEqual(self.client.get(self.url_detalle_2).status_code, status.HTTP_401_UNAUTHORIZED)

    def test_ticket_sin_adjunto_devuelve_404(self):
        url = reverse("ticket-adjunto", args=[self.sin_adjunto.id])
        self.assertEqual(self._get(self.alumno, url).status_code, status.HTTP_404_NOT_FOUND)

    def test_ruta_publica_media_bloquea_adjuntos_de_tickets(self):
        self.client.force_authenticate(None)
        res = self.client.get(f"/media/{self.adjunto_1.archivo.name}")
        self.assertEqual(res.status_code, status.HTTP_404_NOT_FOUND)

    @override_settings(PRIVATE_MEDIA_ACCEL_REDIRECT_PREFIX="/internal-private-media/")
    def test_soporte_x_accel_redirect_cuando_esta_configurado(self):
        response = self._get(self.alumno, self.url_detalle_2)
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(
            response["X-Accel-Redirect"],
            f"/internal-private-media/{self.adjunto_2.archivo.name}",
        )
        self.assertEqual(response["X-Content-Type-Options"], "nosniff")


    def test_rechaza_svg_o_html_disfrazado_como_png_y_magic_bytes_invalidos(self):
        self.client.force_authenticate(self.alumno)
        area = self.ticket.area_responsable
        categoria = self.ticket.categoria
        for nombre, contenido, mime in (
            ("disfraz.png", b"<svg xmlns='http://www.w3.org/2000/svg' onload='alert(1)'/>", "image/png"),
            ("pagina.jpg", b"<!DOCTYPE html><html><script>alert(1)</script></html>", "image/jpeg"),
            ("falso.pdf", b"esto no es un pdf real", "application/pdf"),
        ):
            res = self.client.post(
                reverse("ticket-list"),
                {
                    "titulo": "Intento polyglot",
                    "descripcion": "d",
                    "area_responsable": area.id,
                    "categoria": categoria.id,
                    "adjuntos": [SimpleUploadedFile(nombre, contenido, content_type=mime)],
                },
                format="multipart",
            )
            self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST, nombre)
            self.assertIn("adjuntos", res.data)

    def test_media_perfiles_es_publico_pero_media_tickets_y_traversal_bloqueados(self):
        # Foto de perfil sí se sirve bajo /media/perfiles/
        perfil_dir = os.path.join(MEDIA_TEMPORAL, "perfiles")
        os.makedirs(perfil_dir, exist_ok=True)
        with open(os.path.join(perfil_dir, "avatar.png"), "wb") as f:
            f.write(PNG_1x1)

        # Aunque exista un archivo heredado bajo media/tickets/adjuntos/, /media/ lo bloquea
        legacy_dir = os.path.join(MEDIA_TEMPORAL, "tickets", "adjuntos")
        os.makedirs(legacy_dir, exist_ok=True)
        with open(os.path.join(legacy_dir, "heredado.png"), "wb") as f:
            f.write(PNG_1x1)

        self.client.force_authenticate(None)
        res_perfil = self.client.get("/media/perfiles/avatar.png")
        self.assertEqual(res_perfil.status_code, status.HTTP_200_OK)
        res_perfil.close()

        self.assertEqual(
            self.client.get("/media/tickets/adjuntos/heredado.png").status_code,
            status.HTTP_404_NOT_FOUND,
        )
        self.assertIn(
            self.client.get("/media/perfiles/../tickets/adjuntos/heredado.png").status_code,
            (status.HTTP_400_BAD_REQUEST, status.HTTP_404_NOT_FOUND),
        )


@override_settings(MEDIA_ROOT=MEDIA_TEMPORAL, PRIVATE_MEDIA_ROOT=PRIVATE_MEDIA_TEMPORAL)
class MigracionAdjuntosLegadosTests(APITestCase):
    def setUp(self):
        self.area = Area.objects.create(nombre="Soporte")
        self.categoria = Categoria.objects.create(nombre="General")
        self.alumno = Usuario.objects.create_user(username="alumno_mig", password="x")

    def test_migracion_datos_copia_adjuntos_legados_a_storage_privado_y_es_idempotente(self):
        ticket = Ticket.objects.create(
            titulo="Ticket legado",
            descripcion="d",
            creado_por=self.alumno,
            area_responsable=self.area,
            categoria=self.categoria,
            archivo_adjunto=SimpleUploadedFile("legado.png", PNG_1x1, content_type="image/png"),
        )
        self.assertEqual(AdjuntoTicket.objects.filter(ticket=ticket).count(), 0)

        mig_module = importlib.import_module("api.migrations.0008_migrar_adjuntos_existentes")
        mig_module.migrar_adjuntos_a_modelo(apps, None)

        adjuntos = list(AdjuntoTicket.objects.filter(ticket=ticket))
        self.assertEqual(len(adjuntos), 1)
        self.assertEqual(adjuntos[0].tamano, len(PNG_1x1))
        self.assertTrue(
            os.path.isfile(os.path.join(PRIVATE_MEDIA_TEMPORAL, adjuntos[0].archivo.name))
        )

        # Idempotencia: correr la migración otra vez no duplica filas.
        mig_module.migrar_adjuntos_a_modelo(apps, None)
        self.assertEqual(AdjuntoTicket.objects.filter(ticket=ticket).count(), 1)

        # El adjunto migrado se descarga autenticado por API y está bloqueado por /media/.
        self.client.force_authenticate(self.alumno)
        url = reverse("ticket-adjunto-detalle", args=[ticket.id, adjuntos[0].id])
        res = self.client.get(url)
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertEqual(b"".join(res.streaming_content), PNG_1x1)

        self.client.force_authenticate(None)
        self.assertEqual(
            self.client.get(f"/media/{ticket.archivo_adjunto.name}").status_code,
            status.HTTP_404_NOT_FOUND,
        )


class PrivateMediaChecksTests(SimpleTestCase):
    @override_settings(MEDIA_ROOT="/tmp/app_media", PRIVATE_MEDIA_ROOT="/tmp/app_media/privado")
    def test_detecta_private_media_dentro_de_media_root(self):
        ids = [m.id for m in check_private_media_isolation(None)]
        self.assertIn("api.E010", ids)

    @override_settings(MEDIA_ROOT="/tmp/app/media", PRIVATE_MEDIA_ROOT="/tmp/app", BASE_DIR="/tmp/app")
    def test_detecta_private_media_en_base_dir_o_padre_de_media(self):
        ids = [m.id for m in check_private_media_isolation(None)]
        self.assertIn("api.E011", ids)

    @override_settings(MEDIA_ROOT="/tmp/app_media", PRIVATE_MEDIA_ROOT="/tmp/app_private_media")
    def test_acepta_directorios_separados(self):
        self.assertEqual(check_private_media_isolation(None), [])
