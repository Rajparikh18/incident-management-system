import User from '../models/User.js';
import AppError from '../utils/appError.js';
import { verifyAccessToken } from '../utils/tokenUtils.js';
import { AUTH_COOKIES } from '../constants/authCookies.js';

export default async (req, _res, next) => {
  try {
    const token =
      req.cookies?.[AUTH_COOKIES.ACCESS] ||
      (req.headers.authorization?.startsWith('Bearer ')
        ? req.headers.authorization.slice(7)
        : null);

    if (!token) {
      throw new AppError('Authentication required.', 401, 'UNAUTHENTICATED');
    }

    let payload;
    try {
      payload = verifyAccessToken(token);
    } catch {
      throw new AppError('Access token is invalid or expired.', 401, 'UNAUTHENTICATED');
    }

    const user = await User.findById(payload.id);
    if (
      !user ||
      !user.isActive ||
      (payload.authVersion ?? 0) !== (user.authVersion ?? 0)
    ) {
      throw new AppError('User account is inactive or unavailable.', 401, 'UNAUTHENTICATED');
    }

    req.user = user;
    req.auth = payload;
    next();
  } catch (error) {
    next(error);
  }
};
