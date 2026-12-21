import { body } from 'express-validator';

export const loginValidation = [
  body('email')
    .isString().bail().trim()
    .isEmail()
    .withMessage('A valid email is required.')
    .bail()
    .toLowerCase(),
  body('password')
    .isString()
    .withMessage('Password is required.')
    .bail()
    .isByteLength({ min: 1, max: 72 })
    .withMessage('Password must be between 1 and 72 bytes.')
];
