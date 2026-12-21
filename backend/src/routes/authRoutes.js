import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import authMiddleware from '../middlewares/authMiddleware.js';
import validationMiddleware from '../middlewares/validationMiddleware.js';
import { loginValidation } from '../validators/authValidators.js';
import {
  loginController,
  logoutController,
  meController,
  refreshController,
} from '../controllers/authController.js';
import { issueCsrfToken } from '../middlewares/csrfMiddleware.js';

const router = Router();

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: {
    success: false,
    error: {
      code: 'AUTH_RATE_LIMITED',
      message: 'Too many authentication requests.',
    },
  },
});

router.get('/csrf', issueCsrfToken);
router.post('/login', authLimiter, loginValidation, validationMiddleware, loginController);
router.post('/refresh', authLimiter, refreshController);
router.post('/logout', logoutController);
router.get('/me', authMiddleware, meController);

export default router;
