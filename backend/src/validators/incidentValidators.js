import { body, param, query } from 'express-validator';
import { INCIDENT_SEVERITIES, INCIDENT_STATUSES, SERVICE_TYPES } from '../constants/enums.js';

const id = param('id').isMongoId().withMessage('A valid incident identifier is required.');
const version = body('version').isInt({ min: 1 }).toInt().withMessage('A valid incident version is required.');
const only = (fields) => body().custom((value) =>
  value && Object.keys(value).every((key) => fields.includes(key))
).withMessage('Request contains unsupported fields.');

export const createIncidentValidation = [
  body('title').isString().bail().trim().isLength({ min: 1, max: 200 }),
  body('description').isString().bail().trim().isLength({ min: 1, max: 10000 }),
  body('serviceType').isIn(Object.values(SERVICE_TYPES)),
  body('serviceId').custom((value, { req }) =>
    req.body?.serviceType === SERVICE_TYPES.REGISTERED
      ? /^[a-fA-F0-9]{24}$/.test(value || '')
      : value === undefined || value === null
  ).withMessage('serviceId is required only for registered services.'),
  body('customServiceName').custom((value, { req }) =>
    req.body?.serviceType === SERVICE_TYPES.UNREGISTERED
      ? typeof value === 'string' && value.trim().length > 0 && value.trim().length <= 200
      : value === undefined || value === null
  ).withMessage('customServiceName is required only for unregistered services.'),
  body('severity').isIn(Object.values(INCIDENT_SEVERITIES)),
  only(['title', 'description', 'serviceType', 'serviceId', 'customServiceName', 'severity']),
];

export const listIncidentsValidation = [
  query('status').optional().isIn(Object.values(INCIDENT_STATUSES)),
  query('severity').optional().isIn(Object.values(INCIDENT_SEVERITIES)),
  query('serviceId').optional().isMongoId(),
  query('customServiceName').optional().isString().bail().trim().isLength({ min: 1, max: 200 }),
  query('assignedTo').optional().isMongoId(),
  query('from').optional().isISO8601().toDate(),
  query('to').optional().isISO8601().toDate(),
  query('search').optional().isString().bail().trim().isLength({ max: 120 }),
  query('page').optional().isInt({ min: 1 }).toInt(),
  query('limit').optional().isInt({ min: 1, max: 100 }).toInt(),
  query('sortBy').optional().isIn(['createdAt', 'severity']),
  query('sortOrder').optional().isIn(['asc', 'desc']),
  query().custom((value) => !(value.from && value.to) || new Date(value.from) <= new Date(value.to))
    .withMessage('from must be earlier than or equal to to.'),
];

export const incidentIdValidation = [id];
export const updateIncidentValidation = [
  id,
  version,
  body('title').optional().isString().bail().trim().isLength({ min: 1, max: 200 }),
  body('description').optional().isString().bail().trim().isLength({ min: 1, max: 10000 }),
  only(['version', 'title', 'description']),
];
export const claimIncidentValidation = [id, version, only(['version'])];
export const assignIncidentValidation = [
  id, version,
  body('assigneeId').isMongoId(),
  body('reason').optional().isString().bail().trim().isLength({ min: 1, max: 1000 }),
  only(['version', 'assigneeId', 'reason']),
];
export const statusIncidentValidation = [
  id, version,
  body('status').isIn(Object.values(INCIDENT_STATUSES)),
  body('rootCause').optional().isString().bail().trim().isLength({ min: 1, max: 5000 }),
  body('resolutionSummary').optional().isString().bail().trim().isLength({ min: 1, max: 5000 }),
  only(['version', 'status', 'rootCause', 'resolutionSummary']),
];
export const severityIncidentValidation = [
  id, version, body('severity').isIn(Object.values(INCIDENT_SEVERITIES)),
  only(['version', 'severity']),
];
export const commentIncidentValidation = [
  id, version, body('comment').isString().bail().trim().isLength({ min: 1, max: 5000 }),
  only(['version', 'comment']),
];
export const deleteIncidentValidation = [
  id, version, body('reason').isString().bail().trim().isLength({ min: 1, max: 1000 }),
  only(['version', 'reason']),
];
export const restoreIncidentValidation = [id, version, only(['version'])];