import { Router } from 'express';
import { paymentController } from '../controllers/paymentController';
import { allow, selfOr } from '../middlewares/accessMiddleware';

const router = Router();

// Payment Intent routes
router.post('/payments/intent', ...allow('admin'), paymentController.createPaymentIntent.bind(paymentController));
router.post(
  '/payments/intent/:paymentIntentId/confirm', ...allow('admin'),
  paymentController.confirmPaymentIntent.bind(paymentController)
);
router.get(
  '/payments/intent/:paymentIntentId/status', ...allow('admin'),
  paymentController.getPaymentIntentStatus.bind(paymentController)
);
router.post(
  '/payments/intent/:paymentIntentId/cancel', ...allow('admin'),
  paymentController.cancelPaymentIntent.bind(paymentController)
);

// Card payment routes
router.post('/payments/card', ...allow('admin'), paymentController.processCardPayment.bind(paymentController));

// Setup Intent routes (para guardar tarjetas)
router.post('/payments/setup-intent', ...allow('admin'), paymentController.createSetupIntent.bind(paymentController));

// Payment methods routes
router.get(
  '/payments/methods/:customerId', ...allow('admin'),
  paymentController.getPaymentMethods.bind(paymentController)
);
router.delete(
  '/payments/methods/:paymentMethodId', ...allow('admin'),
  paymentController.detachPaymentMethod.bind(paymentController)
);
router.post(
  '/payments/methods/attach', ...allow('admin'),
  paymentController.attachPaymentMethod.bind(paymentController)
);

// Refund routes
router.post('/payments/:paymentId/refund', ...allow('admin'), paymentController.refundPayment.bind(paymentController));

// Payment history routes
router.get('/payments/user/:userId', ...allow(), selfOr('userId', 'admin'), paymentController.getUserPayments.bind(paymentController));
router.get('/payments/:paymentId', ...allow('admin'), paymentController.getPaymentById.bind(paymentController));

// Customer routes
router.post('/payments/customers', ...allow('admin'), paymentController.createCustomer.bind(paymentController));

export default router;
