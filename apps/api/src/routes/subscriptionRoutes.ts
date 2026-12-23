import { Router } from 'express';
import { subscriptionController } from '../controllers/subscriptionController';
import { allow, forceOwnId, selfOr, subscriptionOwnerOr } from '../middlewares/accessMiddleware';

const router = Router();

// Rutas de checkout y creación de suscripciones
router.post(
  '/subscriptions/stripe/checkout', ...allow(), forceOwnId('userId'),
  subscriptionController.createStripeCheckout.bind(subscriptionController)
);
router.post(
  '/subscriptions/paypal/create', ...allow(), forceOwnId('userId'),
  subscriptionController.createPayPalSubscription.bind(subscriptionController)
);
router.post(
  '/subscriptions/paypal/activate', ...allow(), forceOwnId('userId'),
  subscriptionController.activatePayPalSubscription.bind(subscriptionController)
);

// Rutas de consulta de suscripciones
router.get(
  '/subscriptions/user/:userId', ...allow(), selfOr('userId', 'admin'),
  subscriptionController.getUserSubscriptions.bind(subscriptionController)
);
router.get(
  '/subscriptions/user/:userId/active', ...allow(), selfOr('userId', 'admin'),
  subscriptionController.getActiveSubscription.bind(subscriptionController)
);

// Rutas de gestión de suscripciones
router.post(
  '/subscriptions/:subscriptionId/cancel', ...allow(), subscriptionOwnerOr('subscriptionId', 'admin'),
  subscriptionController.cancelSubscription.bind(subscriptionController)
);

// Webhooks (estas rutas deben recibir el body raw para verificar firmas)
router.post('/webhooks/stripe', subscriptionController.stripeWebhook.bind(subscriptionController));
router.post('/webhooks/paypal', subscriptionController.paypalWebhook.bind(subscriptionController));

export default router;
