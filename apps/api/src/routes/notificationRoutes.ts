import { Router } from 'express';
import { notificationController } from '../controllers/notificationController';
import { allow, notificationOwnerOr, selfOr } from '../middlewares/accessMiddleware';

const router = Router();

// Obtener todas las notificaciones (Admin)
router.get('/notifications', ...allow('admin'), notificationController.getAllNotifications);

// Obtener estadísticas de notificaciones de un usuario
router.get('/notifications/stats/:userId', ...allow(), selfOr('userId', 'admin'), notificationController.getNotificationStats);

// Obtener notificaciones de un usuario
router.get('/notifications/user/:userId', ...allow(), selfOr('userId', 'admin'), notificationController.getNotificationsByUser);

// Obtener notificaciones no leídas de un usuario
router.get('/notifications/user/:userId/unread', ...allow(), selfOr('userId', 'admin'), notificationController.getUnreadNotifications);

// Contar notificaciones no leídas de un usuario
router.get('/notifications/user/:userId/unread/count', ...allow(), selfOr('userId', 'admin'), notificationController.getUnreadCount);

// Obtener notificaciones por tipo de un usuario
router.get('/notifications/user/:userId/type', ...allow(), selfOr('userId', 'admin'), notificationController.getNotificationsByType);

// Marcar una notificación como leída
router.put('/notifications/:notificationId/read', ...allow(), notificationOwnerOr('notificationId', 'admin'), notificationController.markAsRead);

// Marcar todas las notificaciones de un usuario como leídas
router.put('/notifications/user/:userId/read-all', ...allow(), selfOr('userId', 'admin'), notificationController.markAllAsRead);

// Eliminar una notificación
router.delete('/notifications/:notificationId', ...allow(), notificationOwnerOr('notificationId', 'admin'), notificationController.deleteNotification);

// Eliminar todas las notificaciones de un usuario
router.delete('/notifications/user/:userId', ...allow(), selfOr('userId', 'admin'), notificationController.deleteAllNotifications);

export default router;
