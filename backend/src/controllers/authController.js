import crypto from 'crypto';
import {
  login,
  logout,
  refreshSession,
  getCurrentUser,
} from '../services/authService.js';
import {
  AUTH_COOKIES,
  getCookieOptions,
  getRefreshCookieOptions,
} from '../constants/authCookies.js';

const setAuthCookies = (res, accessToken, refreshToken) => {
  res.cookie(
    AUTH_COOKIES.ACCESS,
    accessToken,
    getCookieOptions({ httpOnly: true, maxAge: 15 * 60 * 1000 })
  );

  const refreshOptions = getRefreshCookieOptions();
  res.cookie(
    AUTH_COOKIES.REFRESH,
    refreshToken,
    { ...refreshOptions, path: '/api/v1/auth' }
  );

  res.cookie(
    AUTH_COOKIES.CSRF,
    crypto.randomBytes(32).toString('hex'),
    getCookieOptions({ maxAge: 2 * 60 * 60 * 1000 })
  );
};

const clearAuthCookies = (res) => {
  res.clearCookie(AUTH_COOKIES.ACCESS, getCookieOptions({ httpOnly: true }));
  res.clearCookie(
    AUTH_COOKIES.REFRESH,
    { ...getCookieOptions({ httpOnly: true }), path: '/api/v1/auth' }
  );
  res.clearCookie(AUTH_COOKIES.CSRF, getCookieOptions());
};

export const loginController = async (req, res, next) => {
  try {
    const result = await login(req.body.email, req.body.password);
    setAuthCookies(res, result.accessToken, result.refreshToken);
    res.status(200).json({ success: true, user: result.user });
  } catch (error) {
    next(error);
  }
};

export const refreshController = async (req, res, next) => {
  try {
    const refreshToken = req.cookies?.[AUTH_COOKIES.REFRESH];
    const result = await refreshSession(refreshToken);
    setAuthCookies(res, result.accessToken, result.refreshToken);
    res.status(200).json({ success: true, user: result.user });
  } catch (error) {
    clearAuthCookies(res);
    next(error);
  }
};

export const logoutController = async (req, res, next) => {
  try {
    await logout(req.cookies?.[AUTH_COOKIES.REFRESH]);
    res.status(200);
  } catch (error) {
    clearAuthCookies(res);
    return next(error);
  }

  clearAuthCookies(res);
  res.json({ success: true, message: 'Logged out.' });
};

export const meController = (req, res) => {
  res.status(200).json({
    success: true,
    user: getCurrentUser(req.user),
  });
};
