import { Router } from 'express';
import { auditController } from '../controllers/auditController';
import { readLimiter } from '../middlewares/rateLimitMiddleware';
import { allow } from '../middlewares/accessMiddleware';

const router = Router();

// Obtener logs de auditoría (solo admin)
router.get('/audit/logs', ...allow('admin'), readLimiter, auditController.getLogs);

// Obtener estadísticas de auditoría (solo admin)
router.get('/audit/stats', ...allow('admin'), readLimiter, auditController.getStats);

// Obtener logs de un usuario específico (admin o el propio usuario)
router.get('/audit/user/:userId', ...allow('admin'), readLimiter, auditController.getUserLogs);

// Obtener acciones fallidas (solo admin)
router.get('/audit/failed', ...allow('admin'), readLimiter, auditController.getFailedActions);

// Limpiar logs antiguos (solo admin)
router.delete('/audit/clean', ...allow('admin'), auditController.cleanOldLogs);

export default router;
