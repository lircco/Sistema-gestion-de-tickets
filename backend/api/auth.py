from django.conf import settings
from django.contrib.auth import get_user_model
from django.contrib.auth.backends import ModelBackend
from django.middleware.csrf import CsrfViewMiddleware
from rest_framework import exceptions
from rest_framework_simplejwt.authentication import JWTAuthentication
from rest_framework_simplejwt.exceptions import InvalidToken, TokenError

Usuario = get_user_model()


class _CSRFCheck(CsrfViewMiddleware):
    def _reject(self, request, reason):
        return reason


def enforce_csrf(request):
    """
    Aplica la verificación CSRF de Django sobre métodos inseguros (POST/PUT/PATCH/DELETE)
    cuando la autenticación proviene de una cookie HttpOnly.
    """
    django_request = getattr(request, "_request", request)
    check = _CSRFCheck(lambda req: None)
    check.process_request(django_request)
    reason = check.process_view(django_request, None, (), {})
    if reason:
        raise exceptions.PermissionDenied(f"CSRF Failed: {reason}")


class CustomAuthBackend(ModelBackend):
    def authenticate(self, request, username=None, password=None, **kwargs):
        user = super().authenticate(request, username=username, password=password, **kwargs)
        if user:
            return user

        if username and '@' in username:
            user_by_email = Usuario.objects.filter(email__iexact=username).first()
            if user_by_email and user_by_email.check_password(password) and self.user_can_authenticate(user_by_email):
                return user_by_email

        if username and ' ' in username:
            parts = username.split(' ', 1)
            first_name = parts[0]
            last_name = parts[1] if len(parts) > 1 else ''

            users = Usuario.objects.filter(first_name__iexact=first_name, last_name__iexact=last_name)
            for u in users:
                # Igual que el login por username: un usuario inactivo no entra.
                if u.check_password(password) and self.user_can_authenticate(u):
                    return u
        return None


class CookieJWTAuthentication(JWTAuthentication):
    """
    Autenticación JWT que soporta el header Authorization (Bearer) para
    scripts/tests y cookies HttpOnly (con chequeo CSRF en mutaciones) para el cliente web.
    """

    def authenticate(self, request):
        header = self.get_header(request)
        if header is not None:
            raw_token = self.get_raw_token(header)
            if raw_token is None:
                return None
            validated_token = self.get_validated_token(raw_token)
            return self.get_user(validated_token), validated_token

        cookie_name = getattr(settings, "JWT_AUTH_COOKIE", "access_token")
        raw_token = request.COOKIES.get(cookie_name)
        if not raw_token:
            return None

        try:
            validated_token = self.get_validated_token(raw_token)
            user = self.get_user(validated_token)
        except (InvalidToken, TokenError, exceptions.AuthenticationFailed):
            # Si la cookie expiró o es inválida, devolvemos None para no romper
            # endpoints AllowAny (/api/areas/, /api/token/refresh/, /api/logout/).
            # Los endpoints con IsAuthenticated seguirán devolviendo 401.
            return None

        # Defensa en profundidad contra CSRF: toda mutación autenticada vía cookie
        # debe presentar el token CSRF válido en el header X-CSRFToken.
        enforce_csrf(request)
        return user, validated_token


def set_jwt_cookies(response, access_token, refresh_token=None):
    """Setea las cookies HttpOnly de access y (opcionalmente) refresh token."""
    secure = getattr(settings, "JWT_AUTH_COOKIE_SECURE", False)
    samesite = getattr(settings, "JWT_AUTH_COOKIE_SAMESITE", "Lax")
    domain = getattr(settings, "JWT_AUTH_COOKIE_DOMAIN", None)

    access_max_age = int(settings.SIMPLE_JWT["ACCESS_TOKEN_LIFETIME"].total_seconds())
    response.set_cookie(
        key=getattr(settings, "JWT_AUTH_COOKIE", "access_token"),
        value=str(access_token),
        max_age=access_max_age,
        httponly=True,
        secure=secure,
        samesite=samesite,
        path=getattr(settings, "JWT_AUTH_COOKIE_PATH", "/"),
        domain=domain,
    )

    if refresh_token is not None:
        refresh_max_age = int(settings.SIMPLE_JWT["REFRESH_TOKEN_LIFETIME"].total_seconds())
        response.set_cookie(
            key=getattr(settings, "JWT_AUTH_REFRESH_COOKIE", "refresh_token"),
            value=str(refresh_token),
            max_age=refresh_max_age,
            httponly=True,
            secure=secure,
            samesite=samesite,
            path=getattr(settings, "JWT_AUTH_REFRESH_COOKIE_PATH", "/api/"),
            domain=domain,
        )


def clear_jwt_cookies(response):
    """Elimina las cookies HttpOnly de JWT respetando path, domain y SameSite."""
    samesite = getattr(settings, "JWT_AUTH_COOKIE_SAMESITE", "Lax")
    domain = getattr(settings, "JWT_AUTH_COOKIE_DOMAIN", None)

    response.delete_cookie(
        key=getattr(settings, "JWT_AUTH_COOKIE", "access_token"),
        path=getattr(settings, "JWT_AUTH_COOKIE_PATH", "/"),
        domain=domain,
        samesite=samesite,
    )
    response.delete_cookie(
        key=getattr(settings, "JWT_AUTH_REFRESH_COOKIE", "refresh_token"),
        path=getattr(settings, "JWT_AUTH_REFRESH_COOKIE_PATH", "/api/"),
        domain=domain,
        samesite=samesite,
    )
