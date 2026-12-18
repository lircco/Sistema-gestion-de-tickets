from datetime import timedelta

from django.conf import settings
from django.db import models
from django.contrib.auth.models import AbstractUser
from django.utils import timezone

from .storage import private_media_storage

class Area(models.Model):
    nombre = models.CharField(max_length=100, unique=True)
    descripcion = models.TextField(blank=True, null=True)

    class Meta:
        ordering = ['nombre']

    def __str__(self):
        return self.nombre

class Categoria(models.Model):
    nombre = models.CharField(max_length=100, unique=True)
    descripcion = models.TextField(blank=True, null=True)

    class Meta:
        ordering = ['nombre']

    def __str__(self):
        return self.nombre

class Usuario(AbstractUser):
    # Definición de los roles del sistema
    class Roles(models.TextChoices):
        ESTUDIANTE = 'ESTUDIANTE', 'Estudiante'
        STAFF = 'STAFF', 'Staff de Área'
        SUPERVISOR = 'SUPERVISOR', 'Supervisor'

    rol = models.CharField(max_length=20, choices=Roles.choices, default=Roles.ESTUDIANTE)
    # Solo los usuarios 'STAFF' pertenecerán obligatoriamente a un área
    area = models.ForeignKey(Area, on_delete=models.SET_NULL, null=True, blank=True, related_name='personal')
    dni = models.CharField(max_length=20, unique=True, null=True, blank=True)
    foto_perfil = models.FileField(upload_to='perfiles/', null=True, blank=True)

    def save(self, *args, **kwargs):
        if self.rol == self.Roles.SUPERVISOR:
            self.is_staff = True
            self.is_superuser = True
        elif self.rol == self.Roles.STAFF and not self.is_superuser:
            self.is_staff = False
            self.is_superuser = False
        elif self.rol == self.Roles.ESTUDIANTE and not self.is_superuser:
            self.is_staff = False
            self.is_superuser = False
        super().save(*args, **kwargs)

    def __str__(self):
        return f"{self.username} - {self.get_rol_display()}"

class Ticket(models.Model):
    class Estados(models.TextChoices):
        ABIERTO = 'ABIERTO', 'Abierto'
        EN_PROGRESO = 'EN_PROGRESO', 'En Progreso'
        CERRADO = 'CERRADO', 'Cerrado'

    class Prioridades(models.TextChoices):
        BAJA = 'BAJA', 'Baja'
        MEDIA = 'MEDIA', 'Media'
        ALTA = 'ALTA', 'Alta'

    titulo = models.CharField(max_length=200)
    descripcion = models.TextField()
    
    # Archivos adjuntos (PDFs, imágenes, etc.)
    archivo_adjunto = models.FileField(upload_to='tickets/adjuntos/', null=True, blank=True)
    
    # Relaciones principales
    creado_por = models.ForeignKey(Usuario, on_delete=models.CASCADE, related_name='tickets_creados')
    area_responsable = models.ForeignKey(Area, on_delete=models.PROTECT, related_name='tickets_asignados')
    categoria = models.ForeignKey(Categoria, on_delete=models.PROTECT, related_name='tickets')
    
    estado = models.CharField(max_length=20, choices=Estados.choices, default=Estados.ABIERTO)
    prioridad = models.CharField(max_length=20, choices=Prioridades.choices, default=Prioridades.MEDIA)
    
    creado_el = models.DateTimeField(auto_now_add=True)
    actualizado_el = models.DateTimeField(auto_now=True)
    cerrado_el = models.DateTimeField(null=True, blank=True)
    sla_vencimiento = models.DateTimeField(null=True, blank=True)

    SLA_DEFAULT_HORAS = {
        Prioridades.ALTA: 24,
        Prioridades.MEDIA: 72,
        Prioridades.BAJA: 120,
    }

    def calcular_sla_vencimiento(self, base_dt=None):
        """
        Calcula la fecha límite de SLA a partir de creado_el (o base_dt/now)
        según overrides por categoría y horas configuradas por prioridad.
        """
        horas_por_prioridad = getattr(settings, 'SLA_HORAS_POR_PRIORIDAD', self.SLA_DEFAULT_HORAS)
        horas_por_categoria = getattr(settings, 'SLA_HORAS_POR_CATEGORIA', {}) or {}

        horas = None
        if self.categoria_id and horas_por_categoria:
            cat_nombre = (getattr(self.categoria, 'nombre', '') or '').strip().lower()
            if cat_nombre in horas_por_categoria:
                horas = horas_por_categoria[cat_nombre]

        if horas is None:
            horas = horas_por_prioridad.get(
                self.prioridad,
                self.SLA_DEFAULT_HORAS.get(self.prioridad, 72),
            )

        base = base_dt or self.creado_el or timezone.now()
        return base + timedelta(hours=int(horas))

    def save(self, *args, **kwargs):
        """
        Reglas de ciclo de vida para timestamps explícitos:
        - cerrado_el: se asigna al transicionar a CERRADO, se preserva en ediciones posteriores
          mientras siga CERRADO, y se limpia (None) explícitamente si el ticket se reabre.
        - sla_vencimiento: se calcula al crear y se recalcula al cambiar prioridad o categoría.
        """
        now = timezone.now()
        update_fields = kwargs.get('update_fields')
        extra_fields = set()

        if self._state.adding or not self.pk:
            if self.estado == self.Estados.CERRADO:
                if self.cerrado_el is None:
                    self.cerrado_el = now
            else:
                self.cerrado_el = None

            if self.sla_vencimiento is None:
                self.sla_vencimiento = self.calcular_sla_vencimiento(base_dt=now)
        else:
            previo = (
                Ticket.objects.filter(pk=self.pk)
                .values('estado', 'prioridad', 'categoria_id', 'cerrado_el', 'creado_el')
                .first()
            )
            if previo is not None:
                if self.estado == self.Estados.CERRADO and previo['estado'] != self.Estados.CERRADO:
                    if self.cerrado_el is None or self.cerrado_el == previo['cerrado_el']:
                        self.cerrado_el = now
                        extra_fields.add('cerrado_el')
                elif self.estado != self.Estados.CERRADO and previo['estado'] == self.Estados.CERRADO:
                    # Regla explícita de reapertura: se limpia cerrado_el porque el ciclo vuelve a estar abierto.
                    self.cerrado_el = None
                    extra_fields.add('cerrado_el')
                elif self.estado == self.Estados.CERRADO and previo['estado'] == self.Estados.CERRADO:
                    # Preservar el timestamp de cierre ante ediciones posteriores no relacionadas.
                    if self.cerrado_el is None and previo['cerrado_el'] is not None:
                        self.cerrado_el = previo['cerrado_el']

                cambio_sla = (
                    self.prioridad != previo['prioridad']
                    or self.categoria_id != previo['categoria_id']
                )
                if cambio_sla or self.sla_vencimiento is None:
                    self.sla_vencimiento = self.calcular_sla_vencimiento(base_dt=previo['creado_el'])
                    extra_fields.add('sla_vencimiento')

        if update_fields is not None and extra_fields:
            kwargs['update_fields'] = list(set(update_fields) | extra_fields)

        super().save(*args, **kwargs)

    def __str__(self):
        return f"#{self.id} - {self.titulo} ({self.get_estado_display()})"


class AdjuntoTicket(models.Model):
    ticket = models.ForeignKey(Ticket, on_delete=models.CASCADE, related_name='adjuntos')
    archivo = models.FileField(upload_to='tickets/adjuntos/', storage=private_media_storage)
    nombre_original = models.CharField(max_length=255)
    tamano = models.PositiveIntegerField(default=0)
    creado_el = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['creado_el', 'id']

    def __str__(self):
        return f"Adjunto #{self.id} ({self.nombre_original}) - Ticket #{self.ticket_id}"

class Respuesta(models.Model):
    ticket = models.ForeignKey(Ticket, on_delete=models.CASCADE, related_name='respuestas')
    autor = models.ForeignKey(Usuario, on_delete=models.CASCADE, related_name='respuestas_dadas')
    mensaje = models.TextField()
    creado_el = models.DateTimeField(auto_now_add=True)
    # Área a la que pertenecía el autor al responder. Se guarda como foto del
    # momento para que, si el ticket se deriva o el staff cambia de área, el
    # historial siga mostrando desde qué área se escribió cada mensaje.
    area_autor = models.ForeignKey(Area, on_delete=models.SET_NULL, null=True, blank=True, related_name='+')

    class Meta:
        # Sin orden explícito la base puede devolver las filas en cualquier
        # orden y el chat se desordena. Siempre cronológico.
        ordering = ['creado_el', 'id']

    def save(self, *args, **kwargs):
        if self._state.adding and self.area_autor_id is None and self.autor_id:
            self.area_autor_id = self.autor.area_id
        super().save(*args, **kwargs)

    def __str__(self):
        return f"Respuesta de {self.autor.username} en Ticket #{self.ticket.id}"

class RegistroEmail(models.Model):
    # Guardamos el historial de los correos automáticos enviados
    ticket = models.ForeignKey(Ticket, on_delete=models.SET_NULL, null=True, blank=True, related_name='emails_enviados')
    destinatario = models.EmailField()
    asunto = models.CharField(max_length=255)
    cuerpo = models.TextField()
    enviado_el = models.DateTimeField(auto_now_add=True)
    exitoso = models.BooleanField(default=True)

    def __str__(self):
        return f"Email a {self.destinatario} - {self.asunto}"

class Notificacion(models.Model):
    usuario = models.ForeignKey(Usuario, on_delete=models.CASCADE, related_name='notificaciones')
    ticket = models.ForeignKey(Ticket, on_delete=models.CASCADE, related_name='notificaciones', null=True, blank=True)
    mensaje = models.CharField(max_length=255)
    leida = models.BooleanField(default=False)
    creada_el = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['-creada_el']

    def __str__(self):
        return f"Notificación para {self.usuario.username}: {self.mensaje[:30]}"


class Articulo(models.Model):
    titulo = models.CharField(max_length=200)
    resumen = models.TextField(blank=True, default='')
    contenido = models.TextField()
    categoria = models.CharField(max_length=100)
    visitas = models.PositiveIntegerField(default=0)
    creado_el = models.DateTimeField(auto_now_add=True)
    actualizado_el = models.DateTimeField(auto_now=True)

    class Meta:
        verbose_name = 'Artículo'
        verbose_name_plural = 'Artículos'
        ordering = ['-visitas', '-creado_el']

    def __str__(self):
        return f"{self.titulo} ({self.categoria})"

from django.db.models.signals import post_save
from django.dispatch import receiver

@receiver(post_save, sender=Usuario)
def actualizar_rol_superusuario(sender, instance, created, **kwargs):
    """
    Cuando un usuario es promovido a superusuario,
    automáticamente se actualiza su rol a SUPERVISOR
    """
    if instance.is_superuser and instance.rol != Usuario.Roles.SUPERVISOR:
        instance.rol = Usuario.Roles.SUPERVISOR
        instance.save(update_fields=['rol'])
