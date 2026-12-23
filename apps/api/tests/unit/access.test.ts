import express, { Router } from 'express';
import fs from 'fs';
import path from 'path';
import request from 'supertest';
import {
  forceOwnId,
  limitOwnProfile,
  limitVisitUpdate,
  selfOr,
  setupGuard,
  visitOwnerOr,
  whitelistOwnerOrAdmin,
} from '../../src/middlewares/accessMiddleware';
import { configureSanitization } from '../../src/middlewares/securityMiddleware';
import { Visit } from '../../src/models/Visit';
import { AccessList } from '../../src/models/AccessList';
import { paypalPaymentService } from '../../src/services/PayPalPaymentService';
import { isStrongPassword } from '../../src/utils/initAdminUser';
import { jwtSecret } from '../../src/utils/jwtSecret';

jest.mock('../../src/middlewares/rateLimitMiddleware', () => {
  const pass = (_req: unknown, _res: unknown, next: () => void) => next();
  return new Proxy({ __esModule: true }, { get: (target, key) => (key in target ? true : pass) });
});

// Únicas rutas que responden sin sesión. Añadir una aquí es una decisión de seguridad.
const PUBLIC = new Set([
  'authRoutes POST /auth/login',
  'subscriptionRoutes POST /webhooks/stripe',
  'subscriptionRoutes POST /webhooks/paypal',
  'setupRoutes GET /status',
  'setupRoutes GET /needs-wizard',
  'setupRoutes GET /temporary-admin-active',
  'qrLoginRoutes POST /create',
  'qrLoginRoutes GET /status/:sessionId',
  'qrLoginRoutes POST /cancel',
  'magicLinkRoutes POST /create',
  'magicLinkRoutes POST /verify',
]);

const dir = path.join(__dirname, '../../src/routes');
const routes = fs
  .readdirSync(dir)
  .filter((file) => file.endsWith('Routes.ts'))
  .flatMap((file) => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const router: Router = require(path.join(dir, file)).default;
    return router.stack
      .filter((layer) => layer.route)
      .flatMap((layer) =>
        Object.keys((layer.route as unknown as { methods: object }).methods).map((method) => ({
          name: `${file.replace('.ts', '')} ${method.toUpperCase()} ${layer.route?.path}`,
          method,
          url: String(layer.route?.path).replace(/:\w+/g, '656565656565656565656565'),
          router,
        }))
      );
  });

describe('Acceso sin sesión', () => {
  it('encuentra las rutas', () => expect(routes.length).toBeGreaterThan(100));

  it.each(routes.filter((route) => !PUBLIC.has(route.name)).map((route) => [route.name, route] as const))(
    '%s está cerrada',
    async (_name, route) => {
      const app = express().use(express.json()).use(route.router);
      const response = await (request(app) as unknown as Record<string, (url: string) => request.Test>)[route.method](route.url);
      expect([401, 403]).toContain(response.status);
    }
  );
});

describe('Reglas por usuario', () => {
  const run = (handler: express.RequestHandler, req: object) => {
    const next = jest.fn();
    const res = { status: jest.fn().mockReturnThis(), json: jest.fn() };
    handler(req as express.Request, res as unknown as express.Response, next);
    return { next, res };
  };

  it('nadie se cambia su propio rol', () => {
    const req = { user: { _id: '1', role: 'residente' }, body: { role: 'admin', apartment: 'Z-9', name: 'Ana' } };
    run(limitOwnProfile, req);
    expect(req.body).toEqual({ name: 'Ana' });
  });

  it('las acciones quedan a nombre de quien tiene la sesión', () => {
    const req = { user: { _id: '1', role: 'guardia' }, body: { guardId: '2' } };
    run(forceOwnId('guardId'), req);
    expect(req.body.guardId).toBe('1');
  });

  it('no se ve la información de otro usuario', () => {
    const { next, res } = run(selfOr('id', 'admin'), { user: { _id: '1', role: 'residente' }, params: { id: '2' } });
    expect(next).not.toHaveBeenCalled();
    expect(res.status).toHaveBeenCalledWith(403);
  });

  it('un residente no aprueba su propia visita', () => {
    const req = {
      user: { _id: '1', role: 'residente' },
      body: { visit: { name: 'Ana' }, authorization: { state: 'aprobada', reason: 'cena' }, registry: {} },
    };
    run(limitVisitUpdate, req);
    expect(req.body).toEqual({ visit: { name: 'Ana' }, authorization: { reason: 'cena' } });
  });

  it.each([
    ['su dueño', '1', 'residente', true],
    ['otro residente', '2', 'residente', false],
    ['un guardia', '3', 'guardia', true],
  ])('una visita la abre: %s', async (_name, _id, role, allowed) => {
    jest.spyOn(Visit, 'findById').mockReturnValue({
      select: async () => ({ authorization: { resident: '1' } }),
    } as unknown as ReturnType<typeof Visit.findById>);
    const req = { user: { _id, role }, params: { id: '656565656565656565656565' } };
    const next = jest.fn();
    const res = { status: jest.fn().mockReturnThis(), json: jest.fn() };
    await visitOwnerOr('id', 'guardia')(req as unknown as express.Request, res as unknown as express.Response, next);
    expect(next).toHaveBeenCalledTimes(allowed ? 1 : 0);
  });

  it('un residente no quita de la lista blanca a quien agregó otro', async () => {
    jest.spyOn(AccessList, 'exists').mockResolvedValue(null as never);
    const next = jest.fn();
    const res = { status: jest.fn().mockReturnThis(), json: jest.fn() };
    const req = { user: { _id: '1', role: 'residente' }, params: { document: '00100000011' } };
    await whitelistOwnerOrAdmin(req as unknown as express.Request, res as unknown as express.Response, next);
    expect(res.status).toHaveBeenCalledWith(403);
  });

  it('el asistente de instalación está cerrado si no hay SETUP_TOKEN', () => {
    delete process.env.SETUP_TOKEN;
    expect(run(setupGuard, { header: () => '' }).next).not.toHaveBeenCalled();
  });
});

describe('Avisos de PayPal', () => {
  const verify = (status: string) => {
    jest.spyOn(paypalPaymentService as unknown as { getAccessToken: () => Promise<string> }, 'getAccessToken').mockResolvedValue('t');
    global.fetch = jest.fn().mockResolvedValue({ json: async () => ({ verification_status: status }) }) as typeof fetch;
    return paypalPaymentService.isWebhookAuthentic({}, {});
  };

  it('no acepta ninguno sin PAYPAL_WEBHOOK_ID', async () => {
    delete process.env.PAYPAL_WEBHOOK_ID;
    expect(await verify('SUCCESS')).toBe(false);
  });

  it('solo acepta los que PayPal confirma', async () => {
    process.env.PAYPAL_WEBHOOK_ID = 'WH-1';
    expect(await verify('SUCCESS')).toBe(true);
    expect(await verify('FAILURE')).toBe(false);
  });
});

describe('Entrada de datos y claves', () => {
  it('quita los operadores de MongoDB del cuerpo y de la dirección', async () => {
    const app = express().use(express.json());
    configureSanitization(app);
    app.post('/', (req, res) => {
      res.json({ body: req.body, query: req.query });
    });
    const { body } = await request(app).post('/?$where=1&b=2').send({ email: { $gt: '' } });
    expect(JSON.stringify(body)).not.toContain('$');
    expect(body.query.b).toBe('2');
  });

  it('rechaza las claves que estuvieron publicadas', () => {
    expect(isStrongPassword('Factory@SecureP@ss2024!')).toBe(false);
    expect(isStrongPassword('Otra-Clave-2026-larga')).toBe(true);
  });

  it('no arranca en producción con una clave de sesión de ejemplo', () => {
    const { NODE_ENV, JWT_SECRET } = process.env;
    process.env.NODE_ENV = 'production';
    process.env.JWT_SECRET = 'CHANGE_THIS_TO_A_VERY_STRONG_RANDOM_SECRET_KEY';
    expect(jwtSecret).toThrow();
    process.env.NODE_ENV = NODE_ENV;
    process.env.JWT_SECRET = JWT_SECRET;
  });
});
