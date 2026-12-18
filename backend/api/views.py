import mimetypes
import os

from django.conf import settings
from django.contrib.auth import authenticate, login, logout
from django.contrib.auth.password_validation import validate_password
from django.contrib.auth.tokens import default_token_generator
from django.core.exceptions import ValidationError as DjangoValidationError
from django.core.mail import send_mail
from django.db import models
from django.db.models import Count
from django.http import FileResponse, Http404, HttpResponse
from django.middleware.csrf import get_token as get_csrf_token
from rest_framework import viewsets, mixins, filters, permissions, status
from rest_framework.decorators import action
from rest_framework.pagination import PageNumberPagination
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework_simplejwt.exceptions import InvalidToken, TokenError
from rest_framework_simplejwt.tokens import RefreshToken
from rest_framework_simplejwt.views import TokenObtainPairView, TokenRefreshView

from .auth import clear_jwt_cookies, enforce_csrf, set_jwt_cookies
from .models import Ticket, Usuario, Area, Categoria, Respuesta, Notificacion, Articulo
from .serializers import (
    TicketSerializer, RegistroSerializer, AreaSerializer, CategoriaSerializer,
    UsuarioSerializer, RespuestaSerializer, NotificacionSerializer, ArticuloSerializer
)
from .permissions import PuedeGestionarTicket


def obtener_personal_area(area, excluir_usuario=None):
    if not area:
        return Usuario.objects.none()
    qs = Usuario.objects.filter(
        models.Q(rol=Usuario.Roles.STAFF, area=area) |
        models.Q(rol=Usuario.Roles.SUPERVISOR, area=area)
    )
    if excluir_usuario:
        qs = qs.exclude(pk=excluir_usuario.pk)
    return qs


class RegistroUsuarioViewSet(mixins.CreateModelMixin, viewsets.GenericViewSet):
    # Solo alta de cuentas: listar, editar o borrar usuarios no es público.
    queryset = Usuario.objects.all()
    serializer_class = RegistroSerializer
    permission_classes = [permissions.AllowAny]

    def perform_create(self, serializer):
        user = serializer.save()
        if user.email:
            try:
                send_mail(
                    subject='¡Bienvenido al Sistema de Tickets de la UnRaf!',
                    message=f'Hola {user.first_name},\n\nTu cuenta ha sido creada exitosamente. ¡Bienvenido a nuestra plataforma de soporte!\n\nSaludos,\nEl soporte técnico de UnRaf.',
                    from_email=settings.DEFAULT_FROM_EMAIL,
                    recipient_list=[user.email],
                    fail_silently=True,
                )
            except Exception:
                pass


class StandardResultsSetPagination(PageNumberPagination):
    page_size = 10
    page_size_query_param = 'page_size'
    max_page_size = 100


class TicketViewSet(viewsets.ModelViewSet):
    serializer_class = TicketSerializer
    pagination_class = StandardResultsSetPagination
    permission_classes = [permissions.IsAuthenticated, PuedeGestionarTicket]
    filter_backends = [filters.SearchFilter]
    search_fields = ['titulo', 'descripcion', 'estado']

    def get_queryset(self):
        user = self.request.user
        from django.db.models import Q

        # Superusers can see all tickets
        if user.is_superuser:
            return Ticket.objects.all().order_by('-creado_el')

        if hasattr(user, 'rol') and user.rol in ['STAFF', 'SUPERVISOR'] or user.is_staff:
            area_id = getattr(user, 'area_id', None)
            if area_id:
                # Staff/Supervisor only sees tickets from their area, plus any they created themselves
                return Ticket.objects.filter(Q(area_responsable_id=area_id) | Q(creado_por=user)).order_by('-creado_el')
            else:
                # If they have no area assigned yet, maybe they shouldn't see other areas' tickets.
                return Ticket.objects.filter(creado_por=user).order_by('-creado_el')

        return Ticket.objects.filter(creado_por=user).order_by('-creado_el')

    def perform_create(self, serializer):
        ticket = serializer.save(creado_por=self.request.user)
        # Notificación In-App para el Estudiante/Creador
        Notificacion.objects.create(
            usuario=self.request.user,
            ticket=ticket,
            mensaje="Tu ticket ha sido generado exitosamente"
        )
        # Notificación In-App para Staff del área asignada
        personal = obtener_personal_area(ticket.area_responsable, excluir_usuario=self.request.user)
        notifs = [
            Notificacion(
                usuario=staff,
                ticket=ticket,
                mensaje=f"Nuevo ticket #{ticket.id} asignado a tu área: {ticket.titulo}"
            )
            for staff in personal
        ]
        if notifs:
            Notificacion.objects.bulk_create(notifs)

    def perform_update(self, serializer):
        instancia_previa = Ticket.objects.get(pk=serializer.instance.pk)
        area_previa = instancia_previa.area_responsable
        prioridad_previa = instancia_previa.prioridad
        estado_previo = instancia_previa.estado

        ticket_actualizado = serializer.save()
        usuario_actual = self.request.user

        # 1. Cambio de Prioridad
        if ticket_actualizado.prioridad != prioridad_previa:
            personal = obtener_personal_area(ticket_actualizado.area_responsable, excluir_usuario=usuario_actual)
            notifs = [
                Notificacion(
                    usuario=staff,
                    ticket=ticket_actualizado,
                    mensaje=f"El ticket #{ticket_actualizado.id} cambió de prioridad a {ticket_actualizado.get_prioridad_display()}"
                )
                for staff in personal
            ]
            if notifs:
                Notificacion.objects.bulk_create(notifs)

        # 2. Ticket Derivado
        if ticket_actualizado.area_responsable_id != area_previa.id:
            personal_receptor = obtener_personal_area(ticket_actualizado.area_responsable, excluir_usuario=usuario_actual)
            notifs_receptores = [
                Notificacion(
                    usuario=staff,
                    ticket=ticket_actualizado,
                    mensaje=f"El ticket #{ticket_actualizado.id} ha sido derivado a tu área"
                )
                for staff in personal_receptor
            ]
            if notifs_receptores:
                Notificacion.objects.bulk_create(notifs_receptores)

            Notificacion.objects.create(
                usuario=usuario_actual,
                ticket=ticket_actualizado,
                mensaje=f"Tu ticket #{ticket_actualizado.id} ha sido derivado exitosamente al área {ticket_actualizado.area_responsable.nombre}"
            )

        # 3. Ticket Cerrado
        if ticket_actualizado.estado == 'CERRADO' and estado_previo != 'CERRADO':
            if ticket_actualizado.creado_por != usuario_actual:
                Notificacion.objects.create(
                    usuario=ticket_actualizado.creado_por,
                    ticket=ticket_actualizado,
                    mensaje=f"Tu ticket #{ticket_actualizado.id} ha sido cerrado"
                )

    @action(detail=False, methods=['get'])
    def estadisticas(self, request):
        # Mismo alcance que el listado: propios, del área o todos según el rol.
        stats = self.get_queryset().aggregate(
            total=Count('id'),
            abiertos=Count('id', filter=models.Q(estado='ABIERTO')),
            en_progreso=Count('id', filter=models.Q(estado='EN_PROGRESO')),
            cerrados=Count('id', filter=models.Q(estado='CERRADO'))
        )
        return Response(stats)

    @action(detail=True, methods=['post'])
    def responder(self, request, pk=None):
        ticket = self.get_object()
        if ticket.estado == Ticket.Estados.CERRADO:
            return Response(
                {'error': 'El ticket está cerrado: no se pueden enviar más mensajes.'},
                status=status.HTTP_400_BAD_REQUEST,
            )
        mensaje = (request.data.get('mensaje') or '').strip()

        if not mensaje:
            return Response({'error': 'El mensaje no puede estar vacío.'}, status=status.HTTP_400_BAD_REQUEST)

        respuesta = Respuesta.objects.create(ticket=ticket, autor=request.user, mensaje=mensaje)

        # Notificaciones por nuevo mensaje
        if request.user.rol == Usuario.Roles.ESTUDIANTE:
            apellido = request.user.last_name or request.user.first_name or request.user.username
            cat_nombre = ticket.categoria.nombre if ticket.categoria else ""
            mensaje_notif = f"Alumno {apellido} te ha enviado un mensaje con respecto al ticket #{ticket.id}, {cat_nombre}"
            personal = obtener_personal_area(ticket.area_responsable, excluir_usuario=request.user)
            notifs = [
                Notificacion(usuario=staff, ticket=ticket, mensaje=mensaje_notif)
                for staff in personal
            ]
            if notifs:
                Notificacion.objects.bulk_create(notifs)
        elif request.user.rol in [Usuario.Roles.STAFF, Usuario.Roles.SUPERVISOR]:
            if ticket.creado_por != request.user:
                Notificacion.objects.create(
                    usuario=ticket.creado_por,
                    ticket=ticket,
                    mensaje=f"Nuevo mensaje del staff con respecto al ticket #{ticket.id}"
                )

        return Response(RespuestaSerializer(respuesta).data, status=status.HTTP_201_CREATED)

    def _servir_archivo_adjunto(self, archivo_field, nombre_original=None):
        nombre_crudo = os.path.basename((nombre_original or archivo_field.name).replace('\\', '/'))
        nombre = ''.join(ch for ch in nombre_crudo if ch >= ' ' and ch not in {'"', '\r', '\n', '\x00'}) or 'adjunto'
        content_type, _ = mimetypes.guess_type(nombre)
        # Bloqueamos cualquier tipo activo o ejecutable por defensa en profundidad.
        if not content_type or content_type in ('image/svg+xml', 'text/html', 'application/javascript'):
            content_type = 'application/octet-stream'

        accel_prefix = getattr(settings, 'PRIVATE_MEDIA_ACCEL_REDIRECT_PREFIX', '')
        if accel_prefix:
            prefijo = accel_prefix.rstrip('/')
            response = HttpResponse(content_type=content_type)
            response['X-Accel-Redirect'] = f'{prefijo}/{archivo_field.name}'
            response['Content-Disposition'] = f'inline; filename="{nombre}"'
        else:
            try:
                file_handle = archivo_field.open('rb')
            except FileNotFoundError as exc:
                raise Http404('El archivo adjunto no se encuentra disponible.') from exc
            response = FileResponse(file_handle, content_type=content_type, filename=nombre)

        response['X-Content-Type-Options'] = 'nosniff'
        return response

    @action(detail=True, methods=['get'])
    def adjunto(self, request, pk=None):
        # Sirve el primer adjunto solo a quien puede ver el ticket (get_object aplica get_queryset).
        ticket = self.get_object()
        primer_adjunto = ticket.adjuntos.first()
        if primer_adjunto and primer_adjunto.archivo:
            return self._servir_archivo_adjunto(primer_adjunto.archivo, primer_adjunto.nombre_original)
        if ticket.archivo_adjunto:
            return self._servir_archivo_adjunto(ticket.archivo_adjunto)
        raise Http404('El ticket no tiene adjunto.')

    @action(detail=True, methods=['get'], url_path=r'adjuntos/(?P<adjunto_id>\d+)', url_name='adjunto-detalle')
    def adjunto_detalle(self, request, pk=None, adjunto_id=None):
        # Exige JWT y las mismas reglas de visibilidad de get_queryset(), verificando
        # además que el adjunto pertenezca explícitamente al ticket solicitado (anti-IDOR).
        ticket = self.get_object()
        adjunto = ticket.adjuntos.filter(pk=adjunto_id).first()
        if not adjunto or not adjunto.archivo:
            raise Http404('Adjunto no encontrado.')
        return self._servir_archivo_adjunto(adjunto.archivo, adjunto.nombre_original)


class AreaViewSet(viewsets.ReadOnlyModelViewSet):
    queryset = Area.objects.all()
    serializer_class = AreaSerializer
    permission_classes = [permissions.AllowAny]


class CategoriaViewSet(viewsets.ReadOnlyModelViewSet):
    queryset = Categoria.objects.all()
    serializer_class = CategoriaSerializer
    permission_classes = [permissions.IsAuthenticated]


class NotificacionViewSet(
    mixins.ListModelMixin,
    mixins.RetrieveModelMixin,
    mixins.UpdateModelMixin,
    viewsets.GenericViewSet,
):
    # Las notificaciones las crea el sistema: el usuario solo las lista y las
    # marca como leídas (el serializer deja escribir únicamente 'leida').
    serializer_class = NotificacionSerializer
    http_method_names = ['get', 'patch', 'post', 'head', 'options']
    permission_classes = [permissions.IsAuthenticated]
    pagination_class = None

    def get_queryset(self):
        return Notificacion.objects.filter(usuario=self.request.user).order_by('-creada_el')

    @action(detail=False, methods=['post'], url_path='marcar-todas-leidas')
    def marcar_todas_leidas(self, request):
        Notificacion.objects.filter(usuario=request.user, leida=False).update(leida=True)
        return Response({'message': 'Todas las notificaciones han sido marcadas como leídas.'}, status=status.HTTP_200_OK)


class ArticuloViewSet(viewsets.ReadOnlyModelViewSet):
    queryset = Articulo.objects.all().order_by('-visitas', '-creado_el')
    serializer_class = ArticuloSerializer
    permission_classes = [permissions.AllowAny]
    filter_backends = [filters.SearchFilter]
    search_fields = ['titulo', 'contenido', 'resumen', 'categoria']

    def retrieve(self, request, *args, **kwargs):
        instance = self.get_object()
        instance.visitas += 1
        instance.save(update_fields=['visitas'])
        serializer = self.get_serializer(instance)
        return Response(serializer.data)

    @action(detail=True, methods=['post'])
    def leer(self, request, pk=None):
        articulo = self.get_object()
        articulo.visitas += 1
        articulo.save(update_fields=['visitas'])
        return Response(self.get_serializer(articulo).data)


class UsuarioActualView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    EXTENSIONES_FOTO = {'.png', '.jpg', '.jpeg', '.webp'}
    MAX_FOTO_BYTES = 5 * 1024 * 1024

    def get(self, request):
        # Asegura que el navegador reciba la cookie csrftoken para mutaciones autenticadas por cookie.
        get_csrf_token(request)
        usuario = request.user
        foto_url = None
        if usuario.foto_perfil:
            foto_url = usuario.foto_perfil.url
        data = {
            'id': usuario.id,
            'username': usuario.username,
            'email': usuario.email,
            'first_name': usuario.first_name,
            'last_name': usuario.last_name,
            'name': f"{usuario.first_name} {usuario.last_name}".strip() or usuario.username,
            'rol': usuario.rol if hasattr(usuario, 'rol') else 'ESTUDIANTE',
            'is_staff': usuario.is_staff,
            'area': usuario.area_id if hasattr(usuario, 'area_id') else None,
            'dni': usuario.dni,
            'foto_perfil': foto_url,
        }
        return Response(data)

    def patch(self, request):
        usuario = request.user
        campos_modificados = []

        # 1. Actualización de DNI (Regla de negocio: inmutable una vez asignado)
        if 'dni' in request.data:
            dni_nuevo = str(request.data.get('dni', '')).strip()
            if not dni_nuevo:
                return Response({'error': 'El DNI no puede estar vacío.'}, status=status.HTTP_400_BAD_REQUEST)

            if usuario.dni and usuario.dni.strip() and usuario.dni != dni_nuevo:
                return Response({'error': 'El DNI ya fue registrado y no se puede modificar.'}, status=status.HTTP_400_BAD_REQUEST)

            if not (dni_nuevo.isdigit() and 6 <= len(dni_nuevo) <= 12):
                return Response({'error': 'El DNI debe contener solo números (entre 6 y 12 dígitos).'}, status=status.HTTP_400_BAD_REQUEST)

            if Usuario.objects.filter(dni=dni_nuevo).exclude(pk=usuario.pk).exists():
                return Response({'error': 'Ya existe una cuenta registrada con este DNI.'}, status=status.HTTP_400_BAD_REQUEST)

            usuario.dni = dni_nuevo
            campos_modificados.append('dni')

        # 2. Subida de Foto de Perfil
        if 'foto_perfil' in request.FILES:
            archivo = request.FILES['foto_perfil']
            if not archivo.name.lower().endswith(tuple(self.EXTENSIONES_FOTO)):
                return Response({'error': 'Solo se permiten imágenes (PNG, JPG, JPEG, WEBP).'}, status=status.HTTP_400_BAD_REQUEST)
            if archivo.size > self.MAX_FOTO_BYTES:
                return Response({'error': 'La foto de perfil supera el límite de 5 MB.'}, status=status.HTTP_400_BAD_REQUEST)
            usuario.foto_perfil = archivo
            campos_modificados.append('foto_perfil')

        # 3. Asignación de Área (solo staff)
        if 'area' in request.data:
            if usuario.rol != Usuario.Roles.STAFF:
                return Response({'error': 'Solo el personal de Staff tiene un área asignada.'}, status=status.HTTP_403_FORBIDDEN)

            try:
                area = Area.objects.get(pk=request.data.get('area'))
            except (Area.DoesNotExist, ValueError, TypeError):
                return Response({'error': 'El área seleccionada no existe.'}, status=status.HTTP_400_BAD_REQUEST)

            if usuario.area_id is not None and usuario.area_id != area.id:
                return Response({'error': 'Tu área ya está asignada. Para cambiarla, pedíselo a un supervisor.'}, status=status.HTTP_403_FORBIDDEN)

            usuario.area = area
            campos_modificados.append('area')

        if campos_modificados:
            usuario.save(update_fields=campos_modificados)

        foto_url = None
        if usuario.foto_perfil:
            foto_url = usuario.foto_perfil.url

        return Response({
            'message': 'Perfil actualizado',
            'id': usuario.id,
            'username': usuario.username,
            'dni': usuario.dni,
            'foto_perfil': foto_url,
            'area': usuario.area_id if hasattr(usuario, 'area_id') else None
        }, status=status.HTTP_200_OK)


class CookieTokenObtainPairView(TokenObtainPairView):
    """Emite JWT y los entrega además en cookies HttpOnly seguras."""
    authentication_classes = []

    def post(self, request, *args, **kwargs):
        response = super().post(request, *args, **kwargs)
        if response.status_code == status.HTTP_200_OK:
            access = response.data.get("access")
            refresh = response.data.get("refresh")
            if access:
                set_jwt_cookies(response, access, refresh)
                get_csrf_token(request)
        return response


class CookieTokenRefreshView(TokenRefreshView):
    """Renueva el access token leyendo el refresh desde el body o la cookie HttpOnly."""
    authentication_classes = []

    def post(self, request, *args, **kwargs):
        refresh_cookie_name = getattr(settings, "JWT_AUTH_REFRESH_COOKIE", "refresh_token")
        from_cookie = not request.data.get("refresh")
        raw_refresh = request.data.get("refresh") or request.COOKIES.get(refresh_cookie_name)

        if from_cookie and raw_refresh:
            enforce_csrf(request)

        if not raw_refresh:
            response = Response(
                {"detail": "No se proporcionó un token de refresco.", "code": "token_not_valid"},
                status=status.HTTP_401_UNAUTHORIZED,
            )
            clear_jwt_cookies(response)
            return response

        serializer = self.get_serializer(data={"refresh": raw_refresh})
        try:
            serializer.is_valid(raise_exception=True)
        except (TokenError, InvalidToken) as exc:
            response = Response(
                {"detail": str(exc), "code": "token_not_valid"},
                status=status.HTTP_401_UNAUTHORIZED,
            )
            if from_cookie:
                clear_jwt_cookies(response)
            return response

        data = serializer.validated_data
        response = Response(data, status=status.HTTP_200_OK)
        set_jwt_cookies(response, data.get("access"), data.get("refresh"))
        get_csrf_token(request)
        return response


class LoginView(APIView):
    authentication_classes = []
    permission_classes = [permissions.AllowAny]

    def post(self, request):
        # CustomAuthBackend resuelve tanto el username como "Nombre Apellido".
        user = authenticate(request, username=request.data.get('username'), password=request.data.get('password'))
        if user:
            login(request, user)
            response = Response(UsuarioSerializer(user).data)
            refresh = RefreshToken.for_user(user)
            set_jwt_cookies(response, refresh.access_token, refresh)
            get_csrf_token(request)
            return response
        return Response({'error': 'Credenciales inválidas'}, status=status.HTTP_401_UNAUTHORIZED)


class LogoutView(APIView):
    authentication_classes = []
    permission_classes = [permissions.AllowAny]

    def post(self, request):
        refresh_cookie_name = getattr(settings, "JWT_AUTH_REFRESH_COOKIE", "refresh_token")
        from_cookie = not request.data.get("refresh")
        raw_refresh = request.data.get("refresh") or request.COOKIES.get(refresh_cookie_name)
        if from_cookie and (raw_refresh or request.COOKIES.get(getattr(settings, "JWT_AUTH_COOKIE", "access_token"))):
            enforce_csrf(request)
        if raw_refresh:
            try:
                RefreshToken(raw_refresh).blacklist()
            except TokenError:
                pass
        logout(request)
        response = Response({'message': 'Sesión cerrada correctamente'})
        clear_jwt_cookies(response)
        return response


# --- VISTA DE RECUPERACIÓN DE CONTRASEÑA ---
class RecuperarPasswordView(APIView):
    """
    Envía por mail un código de un solo uso para restablecer la contraseña.
    No modifica la contraseña actual: eso recién pasa en RestablecerPasswordView,
    con el código. El código vence a los PASSWORD_RESET_TIMEOUT segundos y deja de
    servir apenas la contraseña cambia.
    """
    permission_classes = [permissions.AllowAny]

    def post(self, request):
        email = request.data.get('email')
        if not email:
            return Response({'error': 'Por favor, ingrese un correo electrónico.'}, status=status.HTTP_400_BAD_REQUEST)

        minutos_validez = settings.PASSWORD_RESET_TIMEOUT // 60
        email_desde = f'Sistema de Tickets Universidad <{settings.EMAIL_HOST_USER}>'
        for usuario in Usuario.objects.filter(email=email, is_active=True):
            codigo = default_token_generator.make_token(usuario)
            mensaje = (
                f'Hola {usuario.first_name or usuario.username},\n\n'
                f'Recibimos un pedido para restablecer tu contraseña en UnrafTickets.\n\n'
                f'Tu código de recuperación es:\n\n{codigo}\n\n'
                f'Copialo en la pantalla de recuperación junto con tu nueva contraseña. '
                f'El código vence en {minutos_validez} minutos y sirve una sola vez.\n\n'
                f'Si no pediste este cambio, ignorá este mensaje: tu contraseña actual sigue funcionando.\n\n'
                f'Saludos,\nSoporte Técnico Institucional.'
            )
            try:
                send_mail('Código para restablecer tu contraseña - UnRafTickets', mensaje, email_desde, [email], fail_silently=False)
            except Exception:
                pass

        # Para evitar enumeración de usuarios, la respuesta es la misma exista o no el email.
        return Response({'message': 'Si el correo electrónico está registrado, recibirás las instrucciones para restablecer tu contraseña.'}, status=status.HTTP_200_OK)


# --- VISTA DE CAMBIO DE CONTRASEÑA (desde el perfil, usuario ya logueado) ---
class CambiarPasswordView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request):
        password_actual = request.data.get('password_actual')
        password_nueva = request.data.get('password_nueva')
        usuario = request.user

        if not password_actual or not password_nueva:
            return Response({'error': 'Debe ingresar la contraseña actual y la nueva.'}, status=status.HTTP_400_BAD_REQUEST)

        if not usuario.check_password(password_actual):
            return Response({'error': 'La contraseña actual es incorrecta.'}, status=status.HTTP_400_BAD_REQUEST)

        try:
            validate_password(password_nueva, user=usuario)
        except DjangoValidationError as e:
            return Response({'error': ' '.join(e.messages)}, status=status.HTTP_400_BAD_REQUEST)

        usuario.set_password(password_nueva)
        usuario.save()

        if usuario.email:
            try:
                send_mail(
                    subject='Actualización de contraseña',
                    message=f'Hola {usuario.first_name},\n\nTe informamos que tu contraseña ha sido actualizada correctamente.\n\nSaludos,\nEl soporte técnico de UnRaf.',
                    from_email=settings.DEFAULT_FROM_EMAIL,
                    recipient_list=[usuario.email],
                    fail_silently=True,
                )
            except Exception:
                pass

        return Response({'message': 'Contraseña actualizada correctamente.'}, status=status.HTTP_200_OK)


class RestablecerPasswordView(APIView):
    permission_classes = [permissions.AllowAny]

    def post(self, request):
        email = request.data.get('email')
        codigo = request.data.get('codigo')
        nueva_password = request.data.get('nueva_password')

        if not all([email, codigo, nueva_password]):
            return Response({'error': 'Faltan datos obligatorios.'}, status=status.HTTP_400_BAD_REQUEST)

        # Misma respuesta si el email no existe o si el código no coincide, para no
        # revelar qué emails están registrados. El email no es único: se prueban todas.
        usuario = next(
            (u for u in Usuario.objects.filter(email=email, is_active=True) if default_token_generator.check_token(u, codigo)),
            None,
        )
        if usuario is None:
            return Response({'error': 'El email o el código ingresado no son válidos, o el código venció.'}, status=status.HTTP_400_BAD_REQUEST)

        try:
            validate_password(nueva_password, user=usuario)
        except DjangoValidationError as e:
            return Response({'error': ' '.join(e.messages)}, status=status.HTTP_400_BAD_REQUEST)

        usuario.set_password(nueva_password)
        usuario.save()
        return Response({'mensaje': 'Contraseña actualizada correctamente.'}, status=status.HTTP_200_OK)
