import crypto from 'crypto';

export const hashRefreshToken = (refreshToken) => {
  if (typeof refreshToken !== 'string' || refreshToken.length === 0) {
    throw new Error('Refresh token is required.');
  }

  return crypto.createHash('sha256').update(refreshToken).digest('hex');
};
