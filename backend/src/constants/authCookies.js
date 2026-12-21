export const AUTH_COOKIES = Object.freeze({
  ACCESS: 'accessToken',
  REFRESH: 'refreshToken',
  CSRF: 'csrfToken',
});

export const getCookieOptions = ({ httpOnly = false, maxAge } = {}) => {
  const sameSite = process.env.COOKIE_SAME_SITE || 'lax';
  const secure =
    process.env.NODE_ENV === 'production' || process.env.COOKIE_SECURE === 'true';

  return {
    httpOnly,
    secure,
    sameSite,
    path: '/',
    ...(typeof maxAge === 'number' ? { maxAge } : {}),
  };
};

export const getRefreshCookieOptions = () =>
  getCookieOptions({
    httpOnly: true,
    maxAge: 7 * 24 * 60 * 60 * 1000,
  });
