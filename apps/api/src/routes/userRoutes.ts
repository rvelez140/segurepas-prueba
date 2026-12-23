import { Router } from 'express';
import { authController } from '../controllers/authController';
import { authMiddleware, roleMiddleware } from '../middlewares/authMiddleware';
import { userController } from '../controllers/userController';
import { upload } from '../middlewares/uploadMiddleware';
import { allow, limitOwnProfile, selfOr } from '../middlewares/accessMiddleware';

const router = Router();

// Rutas de usuarios
router.get('/residents', ...allow('admin', 'guardia'), userController.getResidents);
router.get('/guards', ...allow('admin', 'guardia'), userController.getGuards);
router.get('/admins', ...allow('admin'), userController.getAdmins);
router.get('/users', ...allow('admin'), userController.getAllUsers);
router.get('/users/:id', ...allow(), selfOr('id', 'admin'), userController.getUser);
router.put('/users/:id', ...allow(), selfOr('id', 'admin'), limitOwnProfile, userController.updateUser);
router.delete('/users/:id', ...allow('admin'), userController.deleteUser);

// Rutas de subida de imágenes de usuarios
router.post(
  '/users/:id/upload-document', ...allow('admin'),
  upload.single('image'),
  userController.uploadDocumentImage
);
router.post(
  '/users/:id/upload-vehicle-plate', ...allow(), selfOr('id', 'admin'),
  upload.single('image'),
  userController.uploadVehiclePlateImage
);
router.delete('/users/:id/upload', ...allow('admin'), userController.deleteUserImages);

export default router;
