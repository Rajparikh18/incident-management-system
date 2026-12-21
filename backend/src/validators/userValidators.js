import { body, param, query } from 'express-validator';
import { USER_ROLES } from '../constants/enums.js';

const objectId = (field) => param(field).isMongoId().withMessage(`A valid ${field} is required.`);

export const createUserValidation = [
  body('name').isString().bail().trim().isLength({ min: 1, max: 120 }),
  body('email').isString().bail().trim().isEmail().bail().toLowerCase(),
  body('password').isString().bail().isByteLength({ min: 12, max: 72 }),
  body().custom((value) => Object.keys(value).every((key) => ['name', 'email', 'password'].includes(key)))
    .withMessage('Only name, email and password may be supplied.'),
];

export const listUsersValidation = [
  query('role').optional().isIn(Object.values(USER_ROLES)),
  query('isActive').optional().isIn(['true', 'false']).toBoolean(),
];

export const userIdValidation = [objectId('id')];