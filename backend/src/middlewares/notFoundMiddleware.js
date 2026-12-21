import AppError from '../utils/appError.js';

export default (req, _res, next) => {
  next(
    new AppError(
      `Route ${req.method} ${req.originalUrl} was not found.`,
      404,
      'NOT_FOUND'
    )
  );
};
