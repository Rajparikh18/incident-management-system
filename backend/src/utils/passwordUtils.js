
import bcrypt from 'bcrypt';

const BCRYPT_SALT_ROUNDS = 12;

export const hashPassword = async (password) => {
  if (typeof password !== 'string' || password.length === 0) {
    throw new Error('Password is required.');
  }

  if (Buffer.byteLength(password, 'utf8') > 72) {
    throw new Error('Password must not exceed 72 bytes.');
  }

  return bcrypt.hash(password, BCRYPT_SALT_ROUNDS);
};

export const verifyPassword = async (password, passwordHash) => {
  if (typeof password !== 'string' || typeof passwordHash !== 'string') {
    return false;
  }

  if (Buffer.byteLength(password, 'utf8') > 72) {
    return false;
  }

  return bcrypt.compare(password, passwordHash);
};
