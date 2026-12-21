import { body, param, query } from 'express-validator';

const editableFields = ['name', 'slug', 'serviceType', 'description'];
const onlyFields = (fields) => body().custom((value) =>
  value && Object.keys(value).every((key) => fields.includes(key))
).withMessage('Request contains unsupported fields.');

export const createServiceValidation = [
  body('name').isString().bail().trim().isLength({ min: 1, max: 120 }),
  body('slug').isString().bail().trim().matches(/^[a-zA-Z0-9]+(?:-[a-zA-Z0-9]+)*$/),
  body('serviceType').isString().bail().trim().isLength({ min: 1, max: 80 }),
  body('description').optional().isString().bail().trim().isLength({ max: 1000 }),
  onlyFields(['name', 'slug', 'serviceType', 'description']),
];

export const updateServiceValidation = [
  param('id').isMongoId(),
  body('name').optional().isString().bail().trim().isLength({ min: 1, max: 120 }),
  body('slug').optional().isString().bail().trim().matches(/^[a-zA-Z0-9]+(?:-[a-zA-Z0-9]+)*$/),
  body('serviceType').optional().isString().bail().trim().isLength({ min: 1, max: 80 }),
  body('description').optional().isString().bail().trim().isLength({ max: 1000 }),
  onlyFields(editableFields),
];

export const serviceIdValidation = [param('id').isMongoId()];
export const listServicesValidation = [query('isActive').optional().isIn(['true', 'false']).toBoolean()];