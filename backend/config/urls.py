from pathlib import Path

from django.contrib import admin
from django.urls import path, include, re_path
from django.conf import settings
from django.conf.urls.static import static
from django.views.static import serve

# 1. Importamos las vistas JWT con soporte de cookies HttpOnly
from api.views import (
    CookieTokenObtainPairView,
    CookieTokenRefreshView,
)


def servir_media_perfiles(request, path):
    """Sirve únicamente fotos de perfil públicas desde MEDIA_ROOT/perfiles."""
    return serve(request, path, document_root=Path(settings.MEDIA_ROOT) / 'perfiles')


urlpatterns = [
    path('admin/', admin.site.urls),
    
    # 2. ESTAS SON LAS RUTAS QUE NECESITA REACT PARA EL LOGIN Y LOS TOKENS
    path('api/token/', CookieTokenObtainPairView.as_view(), name='token_obtain_pair'),
    path('api/token/refresh/', CookieTokenRefreshView.as_view(), name='token_refresh'),

    # Conectamos todas las rutas de la app 'api' bajo el prefijo 'api/'
    path('api/', include('api.urls')), 
    path('api-auth/', include('rest_framework.urls')),

    # Servir únicamente archivos públicos de perfiles (los adjuntos de tickets son privados vía API JWT)
    re_path(r'^media/perfiles/(?P<path>.*)$', servir_media_perfiles),
]

if settings.DEBUG:
    urlpatterns += static(settings.STATIC_URL, document_root=settings.STATIC_ROOT)