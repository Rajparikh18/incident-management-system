import { Router } from 'express';
import authMiddleware from '../middlewares/authMiddleware.js';
import validationMiddleware from '../middlewares/validationMiddleware.js';
import {
  dashboardServicesController,
  dashboardSummaryController,
  dashboardTrendsController,
} from '../controllers/dashboardController.js';
import { dashboardValidation } from '../validators/dashboardValidators.js';

const router = Router();
router.use(authMiddleware, dashboardValidation, validationMiddleware);
router.get('/summary', dashboardSummaryController);
router.get('/trends', dashboardTrendsController);
router.get('/services', dashboardServicesController);

export default router;