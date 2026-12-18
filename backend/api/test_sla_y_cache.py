import os
import subprocess
import sys
from datetime import timedelta
from pathlib import Path

from django.core.cache import cache
from django.test import SimpleTestCase, override_settings
from django.urls import reverse
from django.utils import timezone
from rest_framework import status
from rest_framework.test import APITestCase

from api.checks import check_sla_and_cache_settings
from api.models import Area, Categoria, Ticket, Usuario
from api.test_throttling import LIMITE_BAJO

BACKEND_DIR = Path(__file__).resolve().parent.parent
LEER_CACHE = (
    "from django.conf import settings as s; "
    "c = s.CACHES['default']; "
    "print(c['BACKEND'], c.get('LOCATION'), c.get('KEY_PREFIX', ''))"
)


class TicketSlaYCierreTests(APITestCase):
    def setUp(self):
        self.area = Area.objects.create(nombre="Soporte Técnico")
        self.cat_general = Categoria.objects.create(nombre="General")
        self.cat_urgente = Categoria.objects.create(nombre="Caída Crítica")
        self.alumno = Usuario.objects.create_user(username="alumno", password="x")
        self.staff = Usuario.objects.create_user(
            username="staff", password="x", rol=Usuario.Roles.STAFF, area=self.area
        )

    def test_ticket_abierto_calcula_sla_y_mantiene_cerrado_el_nulo(self):
        self.client.force_authenticate(self.alumno)
        res = self.client.post(
            reverse("ticket-list"),
            {
                "titulo": "No anda WiFi",
                "descripcion": "Sin conexión",
                "area_responsable": self.area.id,
                "categoria": self.cat_general.id,
            },
            format="json",
        )
        self.assertEqual(res.status_code, status.HTTP_201_CREATED)
        self.assertIsNone(res.data["cerrado_el"])
        self.assertIsNotNone(res.data["sla_vencimiento"])

        ticket = Ticket.objects.get(pk=res.data["id"])
        delta_horas = (ticket.sla_vencimiento - ticket.creado_el).total_seconds() / 3600
        # Prioridad por defecto para estudiante es MEDIA (72h).
        self.assertAlmostEqual(delta_horas, 72.0, delta=0.05)

    def test_cerrar_preservar_y_reabrir_maneja_cerrado_el_explicitamente(self):
        ticket = Ticket.objects.create(
            titulo="Consulta",
            descripcion="d",
            creado_por=self.alumno,
            area_responsable=self.area,
            categoria=self.cat_general,
            prioridad=Ticket.Prioridades.MEDIA,
        )
        self.assertIsNone(ticket.cerrado_el)

        self.client.force_authenticate(self.staff)
        url = reverse("ticket-detail", args=[ticket.id])

        # 1. Pasar a EN_PROGRESO no setea cerrado_el
        res_prog = self.client.patch(url, {"estado": "EN_PROGRESO"}, format="json")
        self.assertEqual(res_prog.status_code, status.HTTP_200_OK)
        self.assertIsNone(res_prog.data["cerrado_el"])

        # 2. Pasar a CERRADO setea cerrado_el
        res_close = self.client.patch(url, {"estado": "CERRADO"}, format="json")
        self.assertEqual(res_close.status_code, status.HTTP_200_OK)
        self.assertIsNotNone(res_close.data["cerrado_el"])
        ticket.refresh_from_db()
        primer_cierre = ticket.cerrado_el

        # 3. Editar un ticket ya CERRADO (sin reabrir) preserva cerrado_el original
        Ticket.objects.filter(pk=ticket.pk).update(cerrado_el=primer_cierre - timedelta(hours=5))
        ticket.refresh_from_db()
        cierre_referencia = ticket.cerrado_el
        res_edit_closed = self.client.patch(url, {"titulo": "Consulta actualizada"}, format="json")
        self.assertEqual(res_edit_closed.status_code, status.HTTP_200_OK)
        ticket.refresh_from_db()
        self.assertEqual(ticket.cerrado_el, cierre_referencia)

        # 4. Reabrir limpia cerrado_el explícitamente
        res_reopen = self.client.patch(url, {"estado": "ABIERTO"}, format="json")
        self.assertEqual(res_reopen.status_code, status.HTTP_200_OK)
        self.assertIsNone(res_reopen.data["cerrado_el"])
        ticket.refresh_from_db()
        self.assertIsNone(ticket.cerrado_el)

    def test_cambiar_prioridad_o_categoria_recalcula_sla_vencimiento(self):
        ticket = Ticket.objects.create(
            titulo="Problema",
            descripcion="d",
            creado_por=self.alumno,
            area_responsable=self.area,
            categoria=self.cat_general,
            prioridad=Ticket.Prioridades.BAJA,
        )
        self.assertAlmostEqual(
            (ticket.sla_vencimiento - ticket.creado_el).total_seconds() / 3600,
            120.0,
            delta=0.05,
        )

        self.client.force_authenticate(self.staff)
        url = reverse("ticket-detail", args=[ticket.id])
        res = self.client.patch(url, {"prioridad": "ALTA"}, format="json")
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        ticket.refresh_from_db()
        self.assertAlmostEqual(
            (ticket.sla_vencimiento - ticket.creado_el).total_seconds() / 3600,
            24.0,
            delta=0.05,
        )

        with override_settings(SLA_HORAS_POR_CATEGORIA={"caída crítica": 4}):
            res_cat = self.client.patch(url, {"categoria": self.cat_urgente.id}, format="json")
            self.assertEqual(res_cat.status_code, status.HTTP_200_OK)
            ticket.refresh_from_db()
            self.assertAlmostEqual(
                (ticket.sla_vencimiento - ticket.creado_el).total_seconds() / 3600,
                4.0,
                delta=0.05,
            )

    def test_campos_cerrado_el_y_sla_son_read_only_en_api(self):
        self.client.force_authenticate(self.staff)
        fecha_falsa = (timezone.now() - timedelta(days=30)).isoformat()
        res = self.client.post(
            reverse("ticket-list"),
            {
                "titulo": "Intento spoof",
                "descripcion": "d",
                "area_responsable": self.area.id,
                "categoria": self.cat_general.id,
                "cerrado_el": fecha_falsa,
                "sla_vencimiento": fecha_falsa,
            },
            format="json",
        )
        self.assertEqual(res.status_code, status.HTTP_201_CREATED)
        self.assertIsNone(res.data["cerrado_el"])
        ticket = Ticket.objects.get(pk=res.data["id"])
        self.assertGreater(ticket.sla_vencimiento, timezone.now())


class CacheConfigTests(SimpleTestCase):
    def _leer_cache(self, **variables):
        env = {**os.environ, "DJANGO_SETTINGS_MODULE": "config.settings", "DJANGO_SECRET_KEY": "x"}
        env.pop("REDIS_URL", None)
        env.pop("CACHE_KEY_PREFIX", None)
        env.update(variables)
        salida = subprocess.run(
            [sys.executable, "-c", LEER_CACHE],
            cwd=BACKEND_DIR,
            env=env,
            capture_output=True,
            text=True,
            check=True,
        )
        return salida.stdout.strip()

    def test_locmem_por_defecto_sin_redis_url(self):
        self.assertIn("django.core.cache.backends.locmem.LocMemCache", self._leer_cache())

    def test_redis_cuando_se_configura_redis_url(self):
        resultado = self._leer_cache(
            REDIS_URL="redis://redis:6379/1", CACHE_KEY_PREFIX="unraf_prod"
        )
        self.assertEqual(
            resultado,
            "django.core.cache.backends.redis.RedisCache redis://redis:6379/1 unraf_prod",
        )


@override_settings(
    REST_FRAMEWORK=LIMITE_BAJO,
    CACHES={
        "default": {
            "BACKEND": "django.core.cache.backends.locmem.LocMemCache",
            "LOCATION": "override-throttle-test",
        }
    },
)
class ThrottleCacheOverrideTests(APITestCase):
    def setUp(self):
        cache.clear()

    def tearDown(self):
        cache.clear()

    def test_throttle_respeta_override_settings_de_cache_y_rate(self):
        url = reverse("recuperar_password")
        for _ in range(3):
            self.assertEqual(
                self.client.post(url, {"email": "test@unraf.edu.ar"}).status_code,
                status.HTTP_200_OK,
            )
        self.assertEqual(
            self.client.post(url, {"email": "test@unraf.edu.ar"}).status_code,
            status.HTTP_429_TOO_MANY_REQUESTS,
        )


class SlaYCacheChecksTests(SimpleTestCase):
    @override_settings(SLA_HORAS_POR_PRIORIDAD={"ALTA": 0, "MEDIA": 72, "BAJA": 120})
    def test_detecta_sla_no_positivo(self):
        ids = [m.id for m in check_sla_and_cache_settings(None)]
        self.assertIn("api.E020", ids)

    @override_settings(REDIS_URL="http://redis:6379/1")
    def test_detecta_redis_url_invalida(self):
        ids = [m.id for m in check_sla_and_cache_settings(None)]
        self.assertIn("api.E021", ids)

    @override_settings(
        DEBUG=False,
        _TESTING=False,
        REDIS_URL="",
        CACHES={
            "default": {
                "BACKEND": "django.core.cache.backends.locmem.LocMemCache",
                "LOCATION": "test-warn",
            }
        },
    )
    def test_advierte_locmem_en_produccion(self):
        ids = [m.id for m in check_sla_and_cache_settings(None)]
        self.assertIn("api.W020", ids)


    def test_variables_de_entorno_vacias_usan_defaults_seguros(self):
        script = (
            "from django.conf import settings as s; "
            "print(s.PRIVATE_MEDIA_ROOT.name, s.SLA_HORAS_POR_PRIORIDAD['ALTA'], "
            "s.JWT_ACCESS_TOKEN_MINUTES, s.JWT_AUTH_COOKIE_SAMESITE)"
        )
        env = {
            **os.environ,
            "DJANGO_SETTINGS_MODULE": "config.settings",
            "DJANGO_SECRET_KEY": "x",
            "PRIVATE_MEDIA_ROOT": "",
            "SLA_HOURS_ALTA": "",
            "JWT_ACCESS_TOKEN_MINUTES": "",
            "JWT_AUTH_COOKIE_SAMESITE": "",
        }
        salida = subprocess.run(
            [sys.executable, "-c", script],
            cwd=BACKEND_DIR,
            env=env,
            capture_output=True,
            text=True,
            check=True,
        )
        self.assertEqual(salida.stdout.strip(), "private_media 24 15 Lax")
