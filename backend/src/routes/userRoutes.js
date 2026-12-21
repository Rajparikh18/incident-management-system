import { Router } from 'express';
import authMiddleware from '../middlewares/authMiddleware.js';
import authorizeMiddleware from '../middlewares/authorizeMiddleware.js';
import validationMiddleware from '../middlewares/validationMiddleware.js';
import {
  activateUserController,
  createUserController,
  deactivateUserController,
  getUserController,
  listUsersController,
} from '../controllers/userController.js';
import {
  createUserValidation,
  listUsersValidation,
  userIdValidation,
} from '../validators/userValidators.js';

const router = Router();
router.use(authMiddleware, authorizeMiddleware('ADMIN'));
router.post('/', createUserValidation, validationMiddleware, createUserController);
router.get('/', listUsersValidation, validationMiddleware, listUsersController);
router.get('/:id', userIdValidation, validationMiddleware, getUserController);
router.patch('/:id/deactivate', userIdValidation, validationMiddleware, deactivateUserController);
router.patch('/:id/activate', userIdValidation, validationMiddleware, activateUserController);

export default router;