# Centro de notificaciones de Pedidos CDF

## Prototipo local

- Campana personal disponible en todas las secciones del panel. El administrador elige **Estándar** o **Navidad** en **Preferencias → Temporada**. La selección se guarda en este navegador. También se puede previsualizar con `?holiday=1` o comparar con `?holiday=0`.
- El centro se activa con `notificationCenter: true`. El servidor de demo lo activa con Supabase simulado. La activación del centro actual no requiere migraciones y es independiente de las opciones de seguimiento y repartidores.
- Se reutilizan las suscripciones del panel a pedidos, solicitudes y conversaciones. El navegador guarda hasta 160 avisos o 30 días de actividad observada, por cuenta y origen. Guarda identificadores, tipo, fecha y estado de lectura. Los títulos se traducen al mostrar, y las referencias se resuelven desde los registros que la sesión puede consultar.
- Admin recibe pedidos nuevos, solicitudes, cambios de asignación, conversaciones, entregas e incidencias. Floristas y repartidores ven avisos vinculados a sus propias asignaciones. El prototipo muestra pasos relevantes de entrega y evita avisar de mensajes propios o de una conversación abierta. Los mensajes mostrados son los de las conversaciones existentes del panel. El cliente del formulario público no dispone de un canal de mensajes independiente.
- Needs attention sigue representando trabajo pendiente. Leer una notificación solo cambia su estado de lectura.
- El historial se conserva en el navegador. Los eventos con la app cerrada, los permisos efectivos de una instalación concreta y el uso en varios dispositivos requieren el diseño del servidor descrito abajo.

## Auditoría del sistema actual

| Componente | Uso actual | Decisión |
| --- | --- | --- |
| `cdf_notifications` y `cdf-notify` | Registro de comunicaciones salientes y sus intentos por pedido, con destinatarios y permisos operativos. | Mantenerlo como registro de comunicaciones, sin usarlo como bandeja personal. |
| `cdf_order_events` | Historial operativo de los pedidos y trazabilidad de cambios. | Usarlo como fuente de eventos candidatos y evitar incluir datos de pago o notas internas en la bandeja. |
| `cdf_push_subs`, servicio de push y service worker | Suscripciones por dispositivo, entrega de avisos y enlaces de apertura. | Mantener su ciclo actual. Si un evento produce push y aviso interno, compartir su identidad y el enlace de destino. |
| `cdf_outbox` | Entrega y reintentos de avisos asociados a solicitudes. | Aprovechar su patrón y la identidad de las solicitudes. Mantener los reintentos de envío independientes del estado de lectura. |
| Realtime del panel | Cambios de pedidos, solicitudes, conversaciones e integraciones. | Mantener las suscripciones actuales. Para un historial duradero, recargar la bandeja desde un cursor cuando se recupera la conexión. |

## Propuesta técnica pendiente de aprobación

1. **Persistencia.** Añadir una bandeja por destinatario autenticado con identificador de evento estable, tipo, referencia lógica, fechas de creación y lectura. Evitar nombres, teléfonos, direcciones, cuerpo de mensajes y datos de pago. Aplicar una retención inicial de 90 días y confirmar ese plazo con el equipo.
2. **Selección de eventos y deduplicación.** Un productor controlado por el servidor determinaría el destinatario al confirmar una operación. Empezar por solicitud nueva, asignación, mensaje autorizado, intento fallido y entrega confirmada. Incorporar incidencias de Lalamove y de pago solo cuando exista transición operativa verificable. Usar una restricción única entre destinatario, origen e identificador del evento; los reintentos mantendrían el mismo identificador.
3. **Permisos.** El productor resolvería las asignaciones con las reglas vigentes. La lectura exigiría destinatario igual a `auth.uid()` y acceso actual al pedido, solicitud o conversación. Toda apertura de un destino seguiría pasando por sus permisos existentes. Las escrituras del usuario se limitarían a RPC de marcar una o todas como leídas; ni el navegador ni los destinatarios insertarían avisos. Un cambio de asignación impediría mostrar el aviso anterior al usuario que pierde el acceso.
4. **Tiempo real y paginación.** Añadir un índice por destinatario, fecha e ID y otro parcial para pendientes. Consultar por cursor compuesto fecha/ID, con páginas cortas y contador separado. En Realtime, avisar al destinatario por canal privado con un mensaje mínimo y consultar luego las filas autorizadas. Revalidar después de reconexiones y cambios de rol. [Supabase Realtime](https://supabase.com/docs/guides/realtime/authorization)
5. **Verificación antes de publicar.** Probar en una instancia local los roles de administrador, florista y repartidor, cambios de asignación, deduplicación concurrente, reconexión y lectura en dos dispositivos. Revisar límites y volumen antes de definir la limpieza automática.

Esta propuesta requiere aprobación para crear la migración. La rama no incluye migraciones ni cambios en Supabase.
