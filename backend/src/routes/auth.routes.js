import { Router } from 'express';
import rateLimit from 'express-rate-limit';

import {
  login,
  getMe,
  refresh,
  logout,
  changePassword
} from '../controllers/auth.controller.js';

import {
  authenticate
} from '../middleware/auth.js';

import {
  validate,
  loginSchema,
  refreshSchema,
  changePasswordSchema
} from '../validators/auth.validator.js';

const router = Router();

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: true,
  legacyHeaders: false,
  skipSuccessfulRequests: true,

  message: {
    success: false,
    message: 'Too many login attempts. Try again later.'
  }
});

router.use((req, res, next) => {
  res.set('Cache-Control', 'no-store');
  next();
});

router.post(
  '/login',
  loginLimiter,
  validate(loginSchema),
  login
);

router.post(
  '/refresh',
  validate(refreshSchema),
  refresh
);

router.get(
  '/me',
  authenticate,
  getMe
);

router.post(
  '/logout',
  authenticate,
  logout
);

router.patch(
  '/change-password',
  authenticate,
  loginLimiter,
  validate(changePasswordSchema),
  changePassword
);

export default router;