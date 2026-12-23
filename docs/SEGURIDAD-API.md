# Seguridad de la API

## Antes de instalar

Define en `.env` (o usa `./scripts/generate-env.sh`): `JWT_SECRET`, `ADMIN_EMAIL`, `ADMIN_PASSWORD`,
`MONGO_ROOT_USER` y `MONGO_ROOT_PASSWORD`. No hay valores por defecto: si faltan, no arranca.

| Variable opcional | Para qué |
| --- | --- |
| `SETUP_TOKEN` (24+ caracteres) | Abre el asistente web de instalación. Sin ella está cerrado. |
| `PAYPAL_WEBHOOK_ID` | Aceptar avisos de PayPal. Sin ella se rechazan todos. |

## Quién puede qué

- **Residente:** ve, crea, corrige y borra solo sus visitas. De su perfil cambia nombre, teléfono y placa.
- **Guardia:** busca visitas, lee códigos QR y registra entradas y salidas, siempre a su propio nombre.
- **Administrador:** usuarios, reportes, pagos, auditoría y configuración.

Las reglas están en `apps/api/src/middlewares/accessMiddleware.ts`. La prueba `tests/unit/access.test.ts`
recorre todas las rutas y falla si alguna nueva queda abierta sin estar en la lista de públicas.

## Si instalaste una versión anterior

La clave de fábrica y la clave de sesión de ejemplo estuvieron publicadas en este repositorio y siguen en su
historial. Cambia la contraseña de `factory@securepass.local` (o borra ese usuario) y genera un `JWT_SECRET` nuevo.
