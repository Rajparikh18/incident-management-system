import { validationResult } from 'express-validator';
import AppError from '../utils/appError.js';

export default (req, _res, next) => {
  const result = validationResult(req);
  if (result.isEmpty()) return next();

  const message = result.array()[0]?.msg || 'Invalid request.';
  next(new AppError(message, 400, 'VALIDATION_ERROR'));
};
