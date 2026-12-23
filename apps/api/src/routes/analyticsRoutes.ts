import { Router } from 'express';
import { analyticsController } from '../controllers/analyticsController';
import { allow } from '../middlewares/accessMiddleware';

const router = Router();

// Ruta principal del dashboard
router.get('/analytics/dashboard', ...allow('admin'), analyticsController.getDashboard.bind(analyticsController));

// Métricas específicas
router.get('/analytics/revenue', ...allow('admin'), analyticsController.getRevenueMetrics.bind(analyticsController));
router.get(
  '/analytics/subscriptions', ...allow('admin'),
  analyticsController.getSubscriptionMetrics.bind(analyticsController)
);
router.get('/analytics/growth', ...allow('admin'), analyticsController.getGrowthMetrics.bind(analyticsController));
router.get('/analytics/payments', ...allow('admin'), analyticsController.getPaymentMetrics.bind(analyticsController));

// Tendencias
router.get(
  '/analytics/trends', ...allow('admin'),
  analyticsController.getSubscriptionTrends.bind(analyticsController)
);

export default router;
