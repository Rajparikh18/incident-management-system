import crypto from 'crypto';
import jwt from 'jsonwebtoken';

const ACCESS_TOKEN_EXPIRY = '15m';
const REFRESH_TOKEN_EXPIRY = '7d';
const JWT_ALGORITHMS = ['HS256'];

const getSecretPair = () => {
  const accessSecret = process.env.JWT_ACCESS_SECRET;
  const refreshSecret = process.env.JWT_REFRESH_SECRET;

  if (!accessSecret || !refreshSecret) {
    throw new Error('JWT access and refresh secrets must be configured.');
  }

  if (accessSecret === refreshSecret) {
    throw new Error('JWT access and refresh secrets must be different.');
  }

  return { accessSecret, refreshSecret };
};

export const generateAccessToken = (payload) => {
  const { accessSecret } = getSecretPair();

  return jwt.sign(
    { ...payload, purpose: 'access' },
    accessSecret,
    { algorithm: 'HS256', expiresIn: ACCESS_TOKEN_EXPIRY }
  );
};

export const generateRefreshToken = (payload) => {
  const { refreshSecret } = getSecretPair();

  return jwt.sign(
    { ...payload, purpose: 'refresh', jti: crypto.randomUUID() },
    refreshSecret,
    { algorithm: 'HS256', expiresIn: REFRESH_TOKEN_EXPIRY }
  );
};

export const verifyAccessToken = (token) => {
  const { accessSecret } = getSecretPair();
  const payload = jwt.verify(token, accessSecret, { algorithms: JWT_ALGORITHMS });

  if (payload.purpose !== 'access') {
    throw new Error('Invalid access token purpose.');
  }

  return payload;
};

export const verifyRefreshToken = (token) => {
  const { refreshSecret } = getSecretPair();
  const payload = jwt.verify(token, refreshSecret, { algorithms: JWT_ALGORITHMS });

  if (payload.purpose !== 'refresh') {
    throw new Error('Invalid refresh token purpose.');
  }

  if (typeof payload.jti !== 'string' || payload.jti.length === 0) {
    throw new Error('Refresh token is missing a jti.');
  }

  return payload;
};
