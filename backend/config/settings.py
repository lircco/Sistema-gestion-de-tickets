import os
from pathlib import Path
from dotenv import load_dotenv
import dj_database_url
from django.core.exceptions import ImproperlyConfigured

# Build paths inside the project like this: BASE_DIR / 'subdir'.
BASE_DIR = Path(__file__).resolve().parent.parent

# 2. Cargamos el .env del proyecto raíz (si existe) antes de resolver settings.
# No usamos override para evitar pisar variables del entorno (Docker/CI/prod).
env_path = BASE_DIR.parent / ".env"
if env_path.exists():
    load_dotenv(env_path, override=False)

from config.database import DATABASE_URL

# SECURITY WARNING: don't run with debug turned on in production!
DEBUG = os.environ.get("DJANGO_DEBUG", "False").lower() == "true"

# SECURITY WARNING: keep the secret key used in production secret!
# Sin DEBUG la clave es obligatoria: no hay valor por defecto que pueda filtrarse.
SECRET_KEY = os.environ.get("DJANGO_SECRET_KEY", "")
if not SECRET_KEY:
    if not DEBUG:
        raise ImproperlyConfigured(
            "Falta la variable de entorno DJANGO_SECRET_KEY. "
            "Para desarrollo local podés usar DJANGO_DEBUG=True (ver .env.example)."
        )
    SECRET_KEY = "django-insecure-solo-para-desarrollo-local"

ALLOWED_HOSTS = [
    h.strip()
    for h in (
        os.environ.get("DJANGO_ALLOWED_HOSTS")
        or "ingenieriacomputacion.com.ar,api.ingenieriacomputacion.com.ar,api.app2.academia.ar,127.0.0.1,localhost"
    ).split(",")
    if h.strip()
]


# Application definition

INSTALLED_APPS = [
    "django.contrib.admin",
    "django.contrib.auth",
    "django.contrib.contenttypes",
    "django.contrib.sessions",
    "django.contrib.messages",
    "django.contrib.staticfiles",
    "rest_framework",
    "rest_framework_simplejwt.token_blacklist",
    "corsheaders",
    "api",
]

MIDDLEWARE = [
    "corsheaders.middleware.CorsMiddleware",
    "django.middleware.security.SecurityMiddleware",
    "whitenoise.middleware.WhiteNoiseMiddleware",
    "django.contrib.sessions.middleware.SessionMiddleware",
    "django.middleware.common.CommonMiddleware",
    "django.middleware.csrf.CsrfViewMiddleware",
    "django.contrib.auth.middleware.AuthenticationMiddleware",
    "django.contrib.messages.middleware.MessageMiddleware",
    "django.middleware.clickjacking.XFrameOptionsMiddleware",
]

ROOT_URLCONF = "config.urls"

TEMPLATES = [
    {
        "BACKEND": "django.template.backends.django.DjangoTemplates",
        "DIRS": [],
        "APP_DIRS": True,
        "OPTIONS": {
            "context_processors": [
                "django.template.context_processors.request",
                "django.contrib.auth.context_processors.auth",
                "django.contrib.messages.context_processors.messages",
            ],
        },
    },
]

WSGI_APPLICATION = "config.wsgi.application"


# Database
# https://docs.djangoproject.com/en/5.2/ref/settings/#databases

DATABASES = {"default": dj_database_url.config(default=DATABASE_URL, conn_max_age=600)}


# Password validation
# https://docs.djangoproject.com/en/5.2/ref/settings/#auth-password-validators

AUTH_PASSWORD_VALIDATORS = [
    {
        "NAME": "django.contrib.auth.password_validation.UserAttributeSimilarityValidator",
    },
    {
        "NAME": "django.contrib.auth.password_validation.MinimumLengthValidator",
    },
    {
        "NAME": "django.contrib.auth.password_validation.CommonPasswordValidator",
    },
    {
        "NAME": "django.contrib.auth.password_validation.NumericPasswordValidator",
    },
]

# Validez (en segundos) del código de recuperación de contraseña.
PASSWORD_RESET_TIMEOUT = int(os.environ.get("PASSWORD_RESET_TIMEOUT", 60 * 30))


# Internationalization
# https://docs.djangoproject.com/en/5.2/topics/i18n/

LANGUAGE_CODE = "es-ar"

TIME_ZONE = "America/Argentina/Buenos_Aires"

USE_I18N = True

USE_TZ = True


# Logging a consola (Docker / Cloud Logging lo recolectan desde stdout/stderr).
LOG_LEVEL = os.environ.get("DJANGO_LOG_LEVEL", "INFO")

LOGGING = {
    "version": 1,
    "disable_existing_loggers": False,
    "formatters": {
        "simple": {"format": "{levelname} {asctime} {name}: {message}", "style": "{"},
    },
    "handlers": {
        "console": {"class": "logging.StreamHandler", "formatter": "simple"},
    },
    "root": {"handlers": ["console"], "level": "WARNING"},
    "loggers": {
        "django": {"handlers": ["console"], "level": LOG_LEVEL, "propagate": False},
        "api": {"handlers": ["console"], "level": LOG_LEVEL, "propagate": False},
    },
}


# Static files (CSS, JavaScript, Images)
# https://docs.djangoproject.com/en/5.2/howto/static-files/

STATIC_URL = "/static/"
STATIC_ROOT = BASE_DIR / "staticfiles"

# Default primary key field type
# https://docs.djangoproject.com/en/5.2/ref/settings/#default-auto-field

DEFAULT_AUTO_FIELD = "django.db.models.BigAutoField"

CORS_ALLOWED_ORIGINS = [
    o.strip()
    for o in (
        os.environ.get("CORS_ALLOWED_ORIGINS")
        or "http://localhost:5173,https://ingenieriacomputacion.com.ar,https://app2.academia.ar"
    ).split(",")
    if o.strip()
]
# Necesario para que el navegador envíe y reciba cookies HttpOnly (JWT) entre orígenes permitidos.
CORS_ALLOW_CREDENTIALS = True

CSRF_TRUSTED_ORIGINS = [
    o.strip()
    for o in (
        os.environ.get("CSRF_TRUSTED_ORIGINS")
        or "http://localhost:5173,https://ingenieriacomputacion.com.ar,https://api.ingenieriacomputacion.com.ar,https://app2.academia.ar,https://api.app2.academia.ar"
    ).split(",")
    if o.strip()
]

# Sitio servido por HTTPS detrás de un proxy que termina el TLS (nginx, balanceador).
# Apagado por defecto: con las cookies Secure, el panel /admin/ no funciona por HTTP.
DJANGO_HTTPS = os.environ.get("DJANGO_HTTPS", "False").lower() == "true"
if DJANGO_HTTPS:
    # El proxy tiene que fijar X-Forwarded-Proto (y no reenviar el que mande el cliente).
    SECURE_PROXY_SSL_HEADER = ("HTTP_X_FORWARDED_PROTO", "https")
    SESSION_COOKIE_SECURE = True
    CSRF_COOKIE_SECURE = True
    # HSTS: obliga al navegador a usar HTTPS durante esos segundos. 0 = desactivado.
    SECURE_HSTS_SECONDS = int(os.environ.get("DJANGO_HSTS_SECONDS", "0"))

# 1. Configuración de Emails (SMTP - Gmail)
# Usamos el backend de SMTP real en lugar del filebased
EMAIL_BACKEND = "django.core.mail.backends.smtp.EmailBackend"
EMAIL_HOST = "smtp.gmail.com"
EMAIL_PORT = 587
EMAIL_USE_TLS = True
# Máximo de segundos esperando al servidor SMTP antes de dar el envío por fallido.
EMAIL_TIMEOUT = int(os.environ.get("EMAIL_TIMEOUT", 10))
# Enviar las notificaciones de tickets en segundo plano (ver api/emails.py).
EMAIL_ASYNC = os.environ.get("EMAIL_ASYNC", "True").lower() == "true"

# ACÁ VAN TUS DATOS REALES:
EMAIL_HOST_USER = os.environ.get("EMAIL_HOST_USER", "lirccoweb@gmail.com")
EMAIL_HOST_PASSWORD = os.environ.get("EMAIL_HOST_PASSWORD", "")

DEFAULT_FROM_EMAIL = f"Sistema de Tickets Universidad <{EMAIL_HOST_USER}>"

# 2. Configuración de Archivos (públicos para perfiles; privados para adjuntos de tickets)
MEDIA_URL = "/media/"
MEDIA_ROOT = BASE_DIR / "media"
PRIVATE_MEDIA_ROOT = Path(
    (os.environ.get("PRIVATE_MEDIA_ROOT") or "").strip() or (BASE_DIR / "private_media")
)
# Prefijo interno opcional para delegar descargas al reverse proxy (ej. /internal-private-media/)
PRIVATE_MEDIA_ACCEL_REDIRECT_PREFIX = (os.environ.get("PRIVATE_MEDIA_ACCEL_REDIRECT_PREFIX") or "").strip()

# 3. Modelo de Usuario Personalizado
AUTH_USER_MODEL = "api.Usuario"

# Código que habilita el auto-registro como STAFF. Vacío = registro de Staff deshabilitado.
STAFF_REGISTRATION_CODE = os.environ.get("STAFF_REGISTRATION_CODE", "")

# Redirigir a los tickets después de iniciar sesión en DRF
LOGIN_REDIRECT_URL = "/api/tickets/"

# 4. Configuración de Django REST Framework y JWT

# Límite de intentos en login, registro y recuperación de contraseña (por IP).
# Al correr los tests se relaja para no interferir con la suite.
import sys

_TESTING = sys.argv[1:2] == ["test"]
AUTH_THROTTLE_RATE = "10000/minute" if _TESTING else os.environ.get("AUTH_THROTTLE_RATE", "10/minute")

# Caché para throttling compartido entre workers (Gunicorn): usa Redis cuando REDIS_URL está
# definido fuera de tests, y mantiene LocMemCache por defecto para desarrollo simple y tests.
REDIS_URL = (os.environ.get("REDIS_URL") or "").strip()
CACHE_KEY_PREFIX = (os.environ.get("CACHE_KEY_PREFIX") or "").strip() or "unraftickets"
if REDIS_URL and not _TESTING:
    CACHES = {
        "default": {
            "BACKEND": "django.core.cache.backends.redis.RedisCache",
            "LOCATION": REDIS_URL,
            "KEY_PREFIX": CACHE_KEY_PREFIX,
        }
    }
else:
    CACHES = {
        "default": {
            "BACKEND": "django.core.cache.backends.locmem.LocMemCache",
            "LOCATION": "unraftickets-local-cache",
        }
    }

# Reglas de SLA en horas por prioridad (configurables por entorno; overrides opcionales por categoría).
SLA_HORAS_POR_PRIORIDAD = {
    "ALTA": int((os.environ.get("SLA_HOURS_ALTA") or "").strip() or "24"),
    "MEDIA": int((os.environ.get("SLA_HOURS_MEDIA") or "").strip() or "72"),
    "BAJA": int((os.environ.get("SLA_HOURS_BAJA") or "").strip() or "120"),
}
# Diccionario opcional: nombre de categoría en minúsculas -> horas de SLA (tiene prioridad si aplica).
SLA_HORAS_POR_CATEGORIA = {}

REST_FRAMEWORK = {
    "DEFAULT_AUTHENTICATION_CLASSES": (
        "api.auth.CookieJWTAuthentication",
        "rest_framework.authentication.SessionAuthentication",
    ),
    "DEFAULT_THROTTLE_CLASSES": ("api.throttling.AutenticacionRateThrottle",),
    "DEFAULT_THROTTLE_RATES": {"auth": AUTH_THROTTLE_RATE},
    # Cantidad de proxies delante de Django (nginx, balanceador de Cloud Run...), para
    # tomar la IP real del cliente de X-Forwarded-For. Sin definir, se usa el header completo.
    "NUM_PROXIES": int(os.environ["THROTTLE_NUM_PROXIES"]) if os.environ.get("THROTTLE_NUM_PROXIES") else None,
}

# Configuración de JWT con vida corta de access token, rotación y blacklist de refresh tokens.
from datetime import timedelta

JWT_ACCESS_TOKEN_MINUTES = int((os.environ.get("JWT_ACCESS_TOKEN_MINUTES") or "").strip() or "15")
JWT_REFRESH_TOKEN_DAYS = int((os.environ.get("JWT_REFRESH_TOKEN_DAYS") or "").strip() or "7")

SIMPLE_JWT = {
    "ACCESS_TOKEN_LIFETIME": timedelta(minutes=JWT_ACCESS_TOKEN_MINUTES),
    "REFRESH_TOKEN_LIFETIME": timedelta(days=JWT_REFRESH_TOKEN_DAYS),
    "ROTATE_REFRESH_TOKENS": True,
    "BLACKLIST_AFTER_ROTATION": True,
    "AUTH_HEADER_TYPES": ("Bearer",),
}

# Cookies HttpOnly para entrega/renovación segura de JWT (configurable por entorno).
JWT_AUTH_COOKIE = (os.environ.get("JWT_AUTH_COOKIE") or "").strip() or "access_token"
JWT_AUTH_REFRESH_COOKIE = (os.environ.get("JWT_AUTH_REFRESH_COOKIE") or "").strip() or "refresh_token"
JWT_AUTH_COOKIE_PATH = (os.environ.get("JWT_AUTH_COOKIE_PATH") or "").strip() or "/"
JWT_AUTH_REFRESH_COOKIE_PATH = (os.environ.get("JWT_AUTH_REFRESH_COOKIE_PATH") or "").strip() or "/api/"
JWT_AUTH_COOKIE_SAMESITE = (os.environ.get("JWT_AUTH_COOKIE_SAMESITE") or "").strip() or "Lax"
JWT_AUTH_COOKIE_DOMAIN = (os.environ.get("JWT_AUTH_COOKIE_DOMAIN") or "").strip() or None
_jwt_cookie_secure_env = os.environ.get("JWT_COOKIE_SECURE")
if _jwt_cookie_secure_env is not None and _jwt_cookie_secure_env != "":
    JWT_AUTH_COOKIE_SECURE = _jwt_cookie_secure_env.lower() == "true"
else:
    JWT_AUTH_COOKIE_SECURE = DJANGO_HTTPS

AUTHENTICATION_BACKENDS = ['api.auth.CustomAuthBackend', 'django.contrib.auth.backends.ModelBackend']
