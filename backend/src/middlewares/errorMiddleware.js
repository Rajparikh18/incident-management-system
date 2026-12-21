export default (error, _req, res, _next) => {
  const duplicateKey = error.code === 11000;
  const invalidInput = error.name === 'ValidationError' || error.name === 'CastError';
  const statusCode = duplicateKey ? 409 : invalidInput ? 400 : error.statusCode || 500;
  const code = duplicateKey
    ? 'DUPLICATE_RESOURCE'
    : invalidInput
      ? error.name === 'CastError' ? 'INVALID_ID' : 'VALIDATION_ERROR'
      : error.code || 'INTERNAL_ERROR';
  const message =
    statusCode === 500
      ? 'An unexpected server error occurred.'
      : error.message;

  res.status(statusCode).json({
    success: false,
    error: {
      code,
      message: duplicateKey
        ? 'A resource with that unique value already exists.'
        : invalidInput
          ? 'The request contains an invalid value.'
          : message,
      ...(error.details ? { details: error.details } : {}),
    },
  });
};
