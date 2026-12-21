import { INCIDENT_STATUSES } from '../constants/enums.js';
import Incident from '../models/Incident.js';

const ACTIVE_STATUSES = [
  INCIDENT_STATUSES.OPEN,
  INCIDENT_STATUSES.ACKNOWLEDGED,
  INCIDENT_STATUSES.IN_PROGRESS,
];

const dateMatch = ({ from, to }) => {
  const match = { deletedAt: null };
  if (from || to) {
    match.createdAt = {};
    if (from) match.createdAt.$gte = new Date(from);
    if (to) match.createdAt.$lte = new Date(to);
  }
  return match;
};

export const getSummary = async (range) => {
  const [result = {}] = await Incident.aggregate([
    { $match: dateMatch(range) },
    {
      $group: {
        _id: null,
        totalIncidents: { $sum: 1 },
        resolvedOrClosed: {
          $sum: { $cond: [{ $in: ['$status', [INCIDENT_STATUSES.RESOLVED, INCIDENT_STATUSES.CLOSED]] }, 1, 0] },
        },
        activeAssigned: {
          $sum: { $cond: [{ $and: [{ $in: ['$status', ACTIVE_STATUSES] }, { $ne: ['$assignedTo', null] }] }, 1, 0] },
        },
        activeUnassigned: {
          $sum: { $cond: [{ $and: [{ $in: ['$status', ACTIVE_STATUSES] }, { $eq: ['$assignedTo', null] }] }, 1, 0] },
        },
        activeCritical: {
          $sum: { $cond: [{ $and: [{ $in: ['$status', ACTIVE_STATUSES] }, { $eq: ['$severity', 'SEV-1'] }] }, 1, 0] },
        },
        meanTimeToResolutionMs: {
          $avg: {
            $cond: [
              { $and: [
                { $in: ['$status', [INCIDENT_STATUSES.RESOLVED, INCIDENT_STATUSES.CLOSED]] },
                { $ne: ['$resolvedAt', null] },
              ] },
              { $subtract: ['$resolvedAt', '$createdAt'] },
              null,
            ],
          },
        },
      },
    },
    { $project: { _id: 0 } },
  ]);
  return {
    totalIncidents: result.totalIncidents || 0,
    resolvedOrClosed: result.resolvedOrClosed || 0,
    activeAssigned: result.activeAssigned || 0,
    activeUnassigned: result.activeUnassigned || 0,
    activeCritical: result.activeCritical || 0,
    meanTimeToResolutionMs: result.meanTimeToResolutionMs ?? null,
  };
};

export const getTrends = async (range, interval = 'day') => {
  const rows = await Incident.aggregate([
    { $match: dateMatch(range) },
    {
      $group: {
        _id: {
          period: { $dateTrunc: { date: '$createdAt', unit: interval, timezone: 'UTC' } },
          status: '$status',
        },
        count: { $sum: 1 },
      },
    },
    { $sort: { '_id.period': 1, '_id.status': 1 } },
  ]);
  const periods = new Map();
  for (const row of rows) {
    const key = row._id.period.toISOString();
    const period = periods.get(key) || { date: key, total: 0, byStatus: {} };
    period.total += row.count;
    period.byStatus[row._id.status] = row.count;
    periods.set(key, period);
  }
  return [...periods.values()];
};

export const getServiceBreakdown = async (range) => Incident.aggregate([
  { $match: dateMatch(range) },
  {
    $group: {
      _id: { serviceId: '$serviceId', customServiceName: '$customServiceName', serviceType: '$serviceType' },
      count: { $sum: 1 },
    },
  },
  {
    $lookup: {
      from: 'services',
      localField: '_id.serviceId',
      foreignField: '_id',
      as: 'service',
    },
  },
  {
    $project: {
      _id: 0,
      serviceId: '$_id.serviceId',
      serviceType: '$_id.serviceType',
      serviceName: { $ifNull: [{ $arrayElemAt: ['$service.name', 0] }, '$_id.customServiceName'] },
      incidentCount: '$count',
    },
  },
  { $sort: { incidentCount: -1, serviceName: 1 } },
]);