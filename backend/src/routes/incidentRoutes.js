import { Router } from 'express';
import authMiddleware from '../middlewares/authMiddleware.js';
import authorizeMiddleware from '../middlewares/authorizeMiddleware.js';
import validationMiddleware from '../middlewares/validationMiddleware.js';
import {
  activitiesIncidentController,
  assignIncidentController,
  claimIncidentController,
  commentIncidentController,
  createIncidentController,
  deleteIncidentController,
  getIncidentController,
  listIncidentsController,
  listTrashController,
  restoreIncidentController,
  severityIncidentController,
  statusIncidentController,
  updateIncidentController,
} from '../controllers/incidentController.js';
import {
  assignIncidentValidation,
  claimIncidentValidation,
  commentIncidentValidation,
  createIncidentValidation,
  deleteIncidentValidation,
  incidentIdValidation,
  listIncidentsValidation,
  restoreIncidentValidation,
  severityIncidentValidation,
  statusIncidentValidation,
  updateIncidentValidation,
} from '../validators/incidentValidators.js';

const router = Router();
router.use(authMiddleware);
router.get('/trash', authorizeMiddleware('ADMIN'), listIncidentsValidation, validationMiddleware, listTrashController);
router.post('/', createIncidentValidation, validationMiddleware, createIncidentController);
router.get('/', listIncidentsValidation, validationMiddleware, listIncidentsController);
router.get('/:id/activities', incidentIdValidation, validationMiddleware, activitiesIncidentController);
router.post('/:id/comments', commentIncidentValidation, validationMiddleware, commentIncidentController);
router.patch('/:id/claim', claimIncidentValidation, validationMiddleware, claimIncidentController);
router.patch('/:id/assign', authorizeMiddleware('ADMIN'), assignIncidentValidation, validationMiddleware, assignIncidentController);
router.patch('/:id/status', statusIncidentValidation, validationMiddleware, statusIncidentController);
router.patch('/:id/severity', severityIncidentValidation, validationMiddleware, severityIncidentController);
router.patch('/:id/restore', authorizeMiddleware('ADMIN'), restoreIncidentValidation, validationMiddleware, restoreIncidentController);
router.get('/:id', incidentIdValidation, validationMiddleware, getIncidentController);
router.patch('/:id', updateIncidentValidation, validationMiddleware, updateIncidentController);
router.delete('/:id', authorizeMiddleware('ADMIN'), deleteIncidentValidation, validationMiddleware, deleteIncidentController);

export default router;