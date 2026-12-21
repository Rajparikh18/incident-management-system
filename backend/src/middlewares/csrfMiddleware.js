import crypto from 'crypto';
import AppError from '../utils/appError.js';
import { AUTH_COOKIES, getCookieOptions } from '../constants/authCookies.js';

const UNSAFE_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

const getConfiguredOrigin = () =>
  process.env.FRONTEND_ORIGIN || 'http://localhost:5173';

export const issueCsrfToken = (req, res) => {
  const token = crypto.randomBytes(32).toString('hex');
  res.cookie(
    AUTH_COOKIES.CSRF,
    token,
    getCookieOptions({ maxAge: 2 * 60 * 60 * 1000 })
  );
  res.status(200).json({ success: true, csrfToken: token });
};

export default (req, _res, next) => {
  if (!UNSAFE_METHODS.has(req.method.toUpperCase())) return next();

  const origin = req.get('origin');
  const referer = req.get('referer');
  let requestOrigin = origin || null;
  if (!requestOrigin && referer) {
    try {
      requestOrigin = new URL(referer).origin;
    } catch {
      requestOrigin = null;
    }
  }

  if (requestOrigin !== getConfiguredOrigin()) {
    return next(new AppError('Invalid request origin.', 403, 'CSRF_INVALID'));
  }

  const cookieToken = req.cookies?.[AUTH_COOKIES.CSRF];
  const headerToken = req.get('x-csrf-token');

  if (
    typeof cookieToken !== 'string' ||
    typeof headerToken !== 'string' ||
    cookieToken.length === 0 ||
    cookieToken !== headerToken
  ) {
    return next(new AppError('Invalid CSRF token.', 403, 'CSRF_INVALID'));
  }

  next();
};
