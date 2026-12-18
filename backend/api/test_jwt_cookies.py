from django.conf import settings
from django.test import override_settings
from django.urls import reverse
from rest_framework import status
from rest_framework.test import APITestCase
from rest_framework_simplejwt.tokens import RefreshToken

from api.models import Area, Usuario


class JwtCookiesAuthTests(APITestCase):
    def setUp(self):
        self.user = Usuario.objects.create_user(
            username="alumno_jwt",
            email="alumno_jwt@unraf.edu.ar",
            password="ClaveSegura123!",
            first_name="Ana",
            last_name="Pérez",
        )
        self.area = Area.objects.create(nombre="Sistemas")
        self.token_url = reverse("token_obtain_pair")
        self.refresh_url = reverse("token_refresh")
        self.logout_url = reverse("logout")
        self.me_url = reverse("usuario-actual")
        self.areas_url = reverse("area-list")

    def test_token_obtain_setea_cookies_httponly(self):
        response = self.client.post(
            self.token_url,
            {"username": "alumno_jwt", "password": "ClaveSegura123!"},
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertIn("access", response.data)
        self.assertIn("refresh", response.data)

        access_cookie = response.cookies.get(settings.JWT_AUTH_COOKIE)
        refresh_cookie = response.cookies.get(settings.JWT_AUTH_REFRESH_COOKIE)
        self.assertIsNotNone(access_cookie)
        self.assertIsNotNone(refresh_cookie)
        self.assertTrue(access_cookie["httponly"])
        self.assertTrue(refresh_cookie["httponly"])
        self.assertEqual(access_cookie["samesite"], settings.JWT_AUTH_COOKIE_SAMESITE)
        self.assertEqual(refresh_cookie["samesite"], settings.JWT_AUTH_COOKIE_SAMESITE)
        self.assertEqual(access_cookie["path"], settings.JWT_AUTH_COOKIE_PATH)
        self.assertEqual(refresh_cookie["path"], settings.JWT_AUTH_REFRESH_COOKIE_PATH)

    @override_settings(JWT_AUTH_COOKIE_SECURE=True)
    def test_token_obtain_respeta_flag_secure(self):
        response = self.client.post(
            self.token_url,
            {"username": "alumno_jwt", "password": "ClaveSegura123!"},
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertTrue(response.cookies[settings.JWT_AUTH_COOKIE]["secure"])
        self.assertTrue(response.cookies[settings.JWT_AUTH_REFRESH_COOKIE]["secure"])

    def test_autentica_desde_cookie_httponly_sin_header_authorization(self):
        login_res = self.client.post(
            self.token_url,
            {"username": "alumno_jwt", "password": "ClaveSegura123!"},
            format="json",
        )
        self.assertEqual(login_res.status_code, status.HTTP_200_OK)

        # APIClient conserva las cookies del response anterior automáticamente.
        me_res = self.client.get(self.me_url)
        self.assertEqual(me_res.status_code, status.HTTP_200_OK)
        self.assertEqual(me_res.data["username"], "alumno_jwt")

    def test_fallback_a_header_authorization_bearer_sigue_funcionando(self):
        token = str(RefreshToken.for_user(self.user).access_token)
        self.client.cookies.clear()
        me_res = self.client.get(self.me_url, HTTP_AUTHORIZATION=f"Bearer {token}")
        self.assertEqual(me_res.status_code, status.HTTP_200_OK)
        self.assertEqual(me_res.data["username"], "alumno_jwt")

    def test_refresh_por_cookie_rota_y_pone_en_blacklist_el_token_anterior(self):
        login_res = self.client.post(
            self.token_url,
            {"username": "alumno_jwt", "password": "ClaveSegura123!"},
            format="json",
        )
        old_refresh = login_res.cookies[settings.JWT_AUTH_REFRESH_COOKIE].value

        # Refresh sin body: lee la cookie HttpOnly refresh_token.
        refresh_res = self.client.post(self.refresh_url, {}, format="json")
        self.assertEqual(refresh_res.status_code, status.HTTP_200_OK)
        self.assertIn("access", refresh_res.data)
        self.assertIn("refresh", refresh_res.data)

        new_refresh = refresh_res.cookies[settings.JWT_AUTH_REFRESH_COOKIE].value
        self.assertNotEqual(new_refresh, old_refresh)
        self.assertTrue(refresh_res.cookies[settings.JWT_AUTH_COOKIE]["httponly"])
        self.assertTrue(refresh_res.cookies[settings.JWT_AUTH_REFRESH_COOKIE]["httponly"])

        # El refresh token anterior quedó en blacklist y ya no puede reutilizarse.
        reuso_res = self.client.post(self.refresh_url, {"refresh": old_refresh}, format="json")
        self.assertEqual(reuso_res.status_code, status.HTTP_401_UNAUTHORIZED)

    def test_cookie_access_invalida_no_rompe_endpoints_publicos_ni_refresh(self):
        login_res = self.client.post(
            self.token_url,
            {"username": "alumno_jwt", "password": "ClaveSegura123!"},
            format="json",
        )
        self.assertEqual(login_res.status_code, status.HTTP_200_OK)

        # Simulamos access_token expirado/inválido conservando el refresh_token válido.
        self.client.cookies[settings.JWT_AUTH_COOKIE] = "token-invalido-o-expirado"

        # Protegido sigue dando 401 para disparar el flujo de refresh en frontend.
        self.assertEqual(self.client.get(self.me_url).status_code, status.HTTP_401_UNAUTHORIZED)
        # Público (AllowAny) sigue funcionando sin 401 espurio.
        self.assertEqual(self.client.get(self.areas_url).status_code, status.HTTP_200_OK)
        # Refresh con cookie válida funciona aunque el access esté vencido.
        refresh_res = self.client.post(self.refresh_url, {}, format="json")
        self.assertEqual(refresh_res.status_code, status.HTTP_200_OK)
        # Y con la cookie renovada, /api/me/ vuelve a responder 200.
        self.assertEqual(self.client.get(self.me_url).status_code, status.HTTP_200_OK)

    def test_logout_limpia_cookies_y_revoca_refresh_token(self):
        login_res = self.client.post(
            self.token_url,
            {"username": "alumno_jwt", "password": "ClaveSegura123!"},
            format="json",
        )
        old_refresh = login_res.cookies[settings.JWT_AUTH_REFRESH_COOKIE].value

        logout_res = self.client.post(self.logout_url, {}, format="json")
        self.assertEqual(logout_res.status_code, status.HTTP_200_OK)
        self.assertEqual(logout_res.cookies[settings.JWT_AUTH_COOKIE].value, "")
        self.assertEqual(logout_res.cookies[settings.JWT_AUTH_REFRESH_COOKIE].value, "")

        # El refresh revocado no permite renovar sesión.
        refresh_res = self.client.post(self.refresh_url, {"refresh": old_refresh}, format="json")
        self.assertEqual(refresh_res.status_code, status.HTTP_401_UNAUTHORIZED)

        # Sin cookies válidas, /api/me/ devuelve 401.
        self.assertEqual(self.client.get(self.me_url).status_code, status.HTTP_401_UNAUTHORIZED)
