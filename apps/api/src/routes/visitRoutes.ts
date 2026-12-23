import { Router } from 'express';
import { visitController } from '../controllers/visitController';
import { upload } from '../middlewares/uploadMiddleware';
import { allow, forceOwnId, limitVisitUpdate, selfOr, visitOwnerOr } from '../middlewares/accessMiddleware';

const router = Router();

// Realiza una consulta de todas las visitass
router.get('/visits', ...allow('admin'), visitController.getAllVisits);

// Genera un reporte de visitas (Admin)
router.get('/visits/report', ...allow('admin'), visitController.generateReport);

// Autoriza [crea] una visita (Residente)
router.post('/visits/authorize', ...allow('admin', 'residente'), forceOwnId('resident'), visitController.authorizeVisit);

// Envia un Email de confirmación al residente autorizador sobre la autorización de visita
router.post('/visits/notify/:id', ...allow('admin', 'residente'), visitOwnerOr('id', 'admin'), visitController.notifyVisit);

// Registra y valida la entrada de una visita (Guardia)
router.put('/visits/entry', ...allow('admin', 'guardia'), forceOwnId('guardId'), visitController.registerEntry);

// Registra y valida la salida de una visita (Guardia)
router.put('/visits/exit', ...allow('admin', 'guardia'), forceOwnId('guardId'), visitController.registerExit);

// Realiza una consulta una visita por su QR ID
router.get('/visits/qr/:qrId', ...allow('admin', 'guardia'), visitController.getVisitByQR);

// Realizar una consulta de las visitas de un residente (unica por documento)
router.get(
  '/visits/resident/document/:residentId', ...allow(), selfOr('residentId', 'admin', 'guardia'),
  visitController.getVisitsByResidentGroupedByDocument
);

// Realiza una consulta de todas las visitas de un residente
router.get('/visits/resident/:residentId', ...allow(), selfOr('residentId', 'admin', 'guardia'), visitController.getVisitsByResident);

// Realiza una consulta de todas las visitas registradas por un guardia
router.get('/visits/guard/:guardId', ...allow('admin', 'guardia'), selfOr('guardId', 'admin'), visitController.getVisitsByGuard);

// Realiza una consulta todas las ultimas visitas por su documento unico
router.get('/visits/document', ...allow('admin', 'guardia'), visitController.getAllLatestVisitsGroupedByDocument);

// Realiza una consulta de la ultima visita por su documento
router.get('/visits/document/:document', ...allow('admin', 'guardia'), visitController.getLatestVisitByDocument);

// Procesamiento de imagen con OCR
router.post('/visits/ocr/process', ...allow(), upload.single('image'), visitController.processImageOCR);

// Subida de imagen de visita con OCR
router.post(
  '/visits/ocr/upload-visit/:document', ...allow('admin', 'guardia'),
  upload.single('image'),
  visitController.uploadVisitImageWithOCR
);

// Subida de imagen de vehiculo con OCR
router.post(
  '/visits/ocr/upload-vehicle/:document', ...allow('admin', 'guardia'),
  upload.single('image'),
  visitController.uploadVehicleImageWithOCR
);

// Subida de imagen de visita
router.post(
  '/visits/upload-visit/:document', ...allow('admin', 'guardia'),
  upload.single('image'),
  visitController.uploadVisitImage
);

// Subida de imagen de vehiculo
router.post(
  '/visits/upload-vehicle/:document', ...allow('admin', 'guardia'),
  upload.single('image'),
  visitController.uploadVehicleImage
);

// Eliminacion de todas las imagenes de cloudinary (eliminacion de folder 'visits')
router.delete('/visits/upload', ...allow('admin'), visitController.deleteAllVisitsImages);

// Eliminacion de ambas imagenes (profile / vehiculo) de visita
router.delete('/visits/upload/:document', ...allow('admin'), visitController.deleteVisitImage);

// Realiza una consulta de una visita por su id
router.get('/visits/:id', ...allow(), visitOwnerOr('id', 'admin', 'guardia'), visitController.getVisitById);

// Elimina a una visita por su id
router.delete('/visits/:id', ...allow('admin', 'residente'), visitOwnerOr('id', 'admin'), visitController.deleteVisit);

// Cambia el estado de una visita por su id
router.patch('/visits/:id', ...allow('admin', 'guardia'), visitController.updateVisitStatus);

// Actualiza un visita por su documento (Actualiza todas las visitas con el mismo documento)
router.put('/visits/:document', ...allow('admin', 'residente'), limitVisitUpdate, visitController.updateVisit);

export default router;
