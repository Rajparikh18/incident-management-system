import { query } from 'express-validator';

export const dashboardValidation = [
  query('from').optional().isISO8601().toDate(),
  query('to').optional().isISO8601().toDate(),
  query('interval').optional().isIn(['day', 'week', 'month']),
  query().custom((value) => !(value.from && value.to) || new Date(value.from) <= new Date(value.to))
    .withMessage('from must be earlier than or equal to to.'),
];