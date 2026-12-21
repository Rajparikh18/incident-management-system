import User from '../models/User.js';
import AppError from '../utils/appError.js';
import { verifyPassword } from '../utils/passwordUtils.js';
import { hashRefreshToken } from '../utils/refreshTokenUtils.js';
import {
  generateAccessToken,
  generateRefreshToken,
  verifyRefreshToken,
} from '../utils/tokenUtils.js';

const toPublicUser = (user) => ({
  id: user._id.toString(),
  name: user.name,
  email: user.email,
  role: user.role,
  isActive: user.isActive,
  createdAt: user.createdAt,
  updatedAt: user.updatedAt,
});

export const login = async (email, password) => {
  const normalizedEmail = email.trim().toLowerCase();
  const user = await User.findOne({ email: normalizedEmail }).select('+passwordHash');

  if (!user || !user.isActive) {
    throw new AppError('Invalid credentials.', 401, 'INVALID_CREDENTIALS');
  }

  const passwordMatches = await verifyPassword(password, user.passwordHash);
  if (!passwordMatches) {
    throw new AppError('Invalid credentials.', 401, 'INVALID_CREDENTIALS');
  }

  const payload = {
    id: user._id.toString(),
    role: user.role,
    authVersion: user.authVersion ?? 0,
  };
  const accessToken = generateAccessToken(payload);
  const refreshToken = generateRefreshToken(payload);
  const refreshTokenHash = hashRefreshToken(refreshToken);

  const result = await User.updateOne(
    { _id: user._id, isActive: true, authVersion: payload.authVersion },
    { $set: { refreshTokenHash } }
  );
  
  if (result.matchedCount === 0) {
    throw new AppError(
      'Invalid credentials.',
      401,
      'INVALID_CREDENTIALS'
    );
  }

  return {
    accessToken,
    refreshToken,
    user: toPublicUser(user),
  };
};

export const refreshSession = async (refreshToken) => {
  if (!refreshToken) {
    throw new AppError('Refresh token is missing.', 401, 'REFRESH_TOKEN_INVALID');
  }

  let payload;
  try {
    payload = verifyRefreshToken(refreshToken);
  } catch {
    throw new AppError('Refresh token is invalid or expired.', 401, 'REFRESH_TOKEN_INVALID');
  }

  const existingHash = hashRefreshToken(refreshToken);
  const payloadForTokens = {
    id: payload.id,
    role: payload.role,
    authVersion: payload.authVersion ?? 0,
  };
  const accessToken = generateAccessToken(payloadForTokens);
  const newRefreshToken = generateRefreshToken(payloadForTokens);
  const newRefreshHash = hashRefreshToken(newRefreshToken);

  const user = await User.findOneAndUpdate(
    {
      _id: payload.id,
      isActive: true,
      authVersion: payloadForTokens.authVersion,
      refreshTokenHash: existingHash,
    },
    { $set: { refreshTokenHash: newRefreshHash } },
    { returnDocument: 'after', runValidators: true }
  );

  if (!user) {
    throw new AppError(
      'Refresh token was revoked or already rotated.',
      401,
      'REFRESH_TOKEN_INVALID'
    );
  }

  return {
    accessToken,
    refreshToken: newRefreshToken,
    user: toPublicUser(user),
  };
};

export const logout = async (refreshToken) => {
  if (!refreshToken) return;

  let payload;
  try {
    payload = verifyRefreshToken(refreshToken);
  } catch {
    return;
  }

  const refreshTokenHash = hashRefreshToken(refreshToken);
  await User.findOneAndUpdate(
    {
      _id: payload.id,
      isActive: true,
      refreshTokenHash,
    },
    { $set: { refreshTokenHash: null } }
  );
};

export const getCurrentUser = (user) => toPublicUser(user);
