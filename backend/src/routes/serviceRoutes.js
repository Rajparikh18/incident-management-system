import { Router } from 'express';
import authMiddleware from '../middlewares/authMiddleware.js';
import authorizeMiddleware from '../middlewares/authorizeMiddleware.js';
import validationMiddleware from '../middlewares/validationMiddleware.js';
import {
  createServiceController,
  deactivateServiceController,
  getServiceController,
  listServicesController,
  updateServiceController,
} from '../controllers/serviceController.js';
import {
  createServiceValidation,
  listServicesValidation,
  serviceIdValidation,
  updateServiceValidation,
} from '../validators/serviceValidators.js';

const router = Router();
router.use(authMiddleware);
router.get('/', listServicesValidation, validationMiddleware, listServicesController);
router.get('/:id', serviceIdValidation, validationMiddleware, getServiceController);
router.post('/', authorizeMiddleware('ADMIN'), createServiceValidation, validationMiddleware, createServiceController);
router.patch('/:id', authorizeMiddleware('ADMIN'), updateServiceValidation, validationMiddleware, updateServiceController);
router.patch('/:id/deactivate', authorizeMiddleware('ADMIN'), serviceIdValidation, validationMiddleware, deactivateServiceController);

export default router;