import { Response, NextFunction, RequestHandler } from 'express';
import crypto from 'crypto';
import { Types } from 'mongoose';
import { AuthenticatedRequest } from '../types/auth.types';
import { authMiddleware, roleMiddleware } from './authMiddleware';
import { Visit } from '../models/Visit';
import { Notification } from '../models/Notification';
import { Subscription } from '../models/Subscription';
import { RecurringVisit } from '../models/RecurringVisit';
import { AccessList } from '../models/AccessList';
import { ListType } from '../interfaces/IAccessList';

/**
 * Reglas de acceso de la API. Toda ruta que no sea pública a propósito debe usar `allow`.
 * tests/unit/access.test.ts falla si aparece una ruta sin protección.
 */
type Role = 'admin' | 'guardia' | 'residente';
type Handler = (req: AuthenticatedRequest, res: Response, next: NextFunction) => unknown;

const myId = (req: AuthenticatedRequest) => String(req.user?._id);
const forbid = (res: Response) => {
  res.status(403).json({ error: 'Acceso no autorizado' });
};

/** Exige sesión y uno de los roles (sin roles: cualquier usuario con sesión). */
export const allow = (...roles: Role[]): RequestHandler[] =>
  [authMiddleware, ...(roles.length ? [roleMiddleware(roles)] : [])] as unknown as RequestHandler[];

/** El parámetro debe ser el propio usuario, salvo para los roles indicados. */
export const selfOr = (param: string, ...roles: Role[]) =>
  ((req, res, next) =>
    req.params[param] === myId(req) || roles.includes(req.user?.role as Role) ? next() : forbid(res)) as Handler as RequestHandler;

/** Quien no es administrador actúa siempre a nombre propio, diga lo que diga la petición. */
export const forceOwnId = (field: string) =>
  ((req, _res, next) => {
    if (req.user?.role !== 'admin') req.body[field] = myId(req);
    next();
  }) as Handler as RequestHandler;

const ownerCheck = (find: (id: string) => Promise<unknown>, param: string, ...roles: Role[]) =>
  (async (req, res, next) => {
    try {
      if (roles.includes(req.user?.role as Role)) return next();
      const id = req.params[param];
      const owner = Types.ObjectId.isValid(id) ? await find(id) : null;
      return owner && String(owner) === myId(req) ? next() : forbid(res);
    } catch (error) {
      return next(error);
    }
  }) as Handler as RequestHandler;

export const visitOwnerOr = (param: string, ...roles: Role[]) =>
  ownerCheck(async (id) => (await Visit.findById(id).select('authorization.resident'))?.authorization.resident, param, ...roles);

export const notificationOwnerOr = (param: string, ...roles: Role[]) =>
  ownerCheck(async (id) => (await Notification.findById(id).select('recipient'))?.recipient, param, ...roles);

export const subscriptionOwnerOr = (param: string, ...roles: Role[]) =>
  ownerCheck(async (id) => (await Subscription.findById(id).select('userId'))?.userId, param, ...roles);

export const recurringOwnerOr = (param: string, ...roles: Role[]) =>
  ownerCheck(async (id) => (await RecurringVisit.findById(id).select('resident'))?.resident, param, ...roles);

/** Un residente solo quita de la lista blanca a quien él mismo agregó. */
export const whitelistOwnerOrAdmin = (async (req, res, next) => {
  try {
    if (req.user?.role === 'admin') return next();
    const own = await AccessList.exists({ document: String(req.params.document), type: ListType.WHITELIST, addedBy: req.user?._id });
    return own ? next() : forbid(res);
  } catch (error) {
    return next(error);
  }
}) as Handler as RequestHandler;

/** Un usuario edita solo sus datos de contacto: nunca su rol, apartamento ni documento. */
const OWN_FIELDS = ['name', 'tel', 'vehiclePlate'];
export const limitOwnProfile = ((req, _res, next) => {
  if (req.user?.role !== 'admin') {
    req.body = Object.fromEntries(Object.entries(req.body ?? {}).filter(([key]) => OWN_FIELDS.includes(key)));
  }
  next();
}) as Handler as RequestHandler;

/** Al corregir una visita se aceptan los datos del visitante, no el estado ni los registros. */
const VISIT_FIELDS = ['name', 'email', 'document', 'visitImage', 'vehicleImage', 'vehiclePlate'];
export const limitVisitUpdate = ((req, _res, next) => {
  if (req.user?.role !== 'admin') {
    const { visit = {}, authorization = {} } = req.body ?? {};
    req.body = {
      visit: Object.fromEntries(Object.entries(visit).filter(([key]) => VISIT_FIELDS.includes(key))),
      ...(typeof authorization.reason === 'string' && { authorization: { reason: authorization.reason } }),
    };
  }
  next();
}) as Handler as RequestHandler;

/** El asistente de instalación solo abre con la clave SETUP_TOKEN que define quien instala. */
export const setupGuard: RequestHandler = (req, res, next) => {
  const expected = process.env.SETUP_TOKEN || '';
  const given = String(req.header('x-setup-token') || '');
  const hash = (value: string) => crypto.createHash('sha256').update(value).digest();
  if (expected.length >= 24 && crypto.timingSafeEqual(hash(expected), hash(given))) return next();
  res.status(403).json({
    success: false,
    message: 'El asistente está cerrado. Define ADMIN_EMAIL y ADMIN_PASSWORD en el servidor para crear el administrador.',
  });
};
