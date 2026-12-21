import AppError from '../utils/appError.js';

export default (...allowedRoles) =>
  (req, _res, next) => {
    if (!req.user || !allowedRoles.includes(req.user.role)) {
      return next(
        new AppError('Insufficient permissions.', 403, 'FORBIDDEN')
      );
    }
    next();
  };
