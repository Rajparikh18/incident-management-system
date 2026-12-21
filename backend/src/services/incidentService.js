import crypto from 'crypto';
import mongoose from 'mongoose';
import {
  ACTIVITY_LOG_TYPES,
  INCIDENT_SEVERITIES,
  INCIDENT_STATUSES,
  SERVICE_TYPES,
  USER_ROLES,
} from '../constants/enums.js';
import ActivityLog from '../models/ActivityLog.js';
import Incident from '../models/Incident.js';
import Service from '../models/Service.js';
import User from '../models/User.js';
import AppError from '../utils/appError.js';

const ACTIVE_STATUSES = [INCIDENT_STATUSES.OPEN, INCIDENT_STATUSES.ACKNOWLEDGED, INCIDENT_STATUSES.IN_PROGRESS];
const EDITABLE_FIELDS = ['title', 'description'];
const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const requireId = (id, label = 'incident') => {
  if (!mongoose.isValidObjectId(id)) {
    throw new AppError(`Invalid ${label} identifier.`, 400, 'INVALID_ID');
  }
};

const requireVersion = (version) => {
  if (!Number.isInteger(version) || version < 1) {
    throw new AppError('A valid incident version is required.', 400, 'VALIDATION_ERROR');
  }
};

const transact = async (operation) => {
  const session = await mongoose.startSession();
  let result;
  try {
    await session.withTransaction(async () => {
      result = await operation(session);
    });
  } finally {
    await session.endSession();
  }
  return result;
};

const addActivity = async (session, { incident, actorId, type, message, metadata = {} }) => {
  await ActivityLog.create([{
    incidentId: incident._id,
    actorId,
    type,
    message,
    metadata,
  }], { session });
};

const getIncident = async (id, { session, includeDeleted = false } = {}) => {
  requireId(id);
  let query = Incident.findOne({ _id: id, ...(includeDeleted ? {} : { deletedAt: null }) });
  if (session) query = query.session(session);
  const incident = await query;
  if (!incident) throw new AppError('Incident not found.', 404, 'NOT_FOUND');
  return incident;
};

const applyVersionedUpdate = async (session, incident, expectedVersion, filter, update) => {
  const updated = await Incident.findOneAndUpdate(
    { _id: incident._id, version: expectedVersion, deletedAt: null, ...filter },
    { ...update, $inc: { ...(update.$inc || {}), version: 1 } },
    { returnDocument: 'after', runValidators: true, session }
  );
  if (updated) return updated;
  const current = await Incident.findById(incident._id).session(session);
  if (!current) throw new AppError('Incident not found.', 404, 'NOT_FOUND');
  throw new AppError('The incident has been modified.', 409, 'VERSION_CONFLICT');
};

const assertAssignedActor = (incident, actor) => {
  if (incident.assignedTo?.toString() !== actor._id.toString()) {
    throw new AppError('Only the assigned user may perform this action.', 403, 'FORBIDDEN');
  }
};

const lockActiveUser = async (session, userId) => {
  const user = await User.findOneAndUpdate(
    { _id: userId, isActive: true, role: { $in: Object.values(USER_ROLES) } },
    { $inc: { __v: 1 } },
    { returnDocument: 'after', session }
  );
  if (!user) throw new AppError('Assignments require an active user.', 400, 'INVALID_ASSIGNEE');
  return user;
};

const canManage = (user) => user.role === USER_ROLES.ADMIN;

export const createIncident = async (data, actor) => {
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      return await transact(async (session) => {
        if (data.serviceType === SERVICE_TYPES.REGISTERED) {
          const service = await Service.findOne({ _id: data.serviceId, isActive: true }).session(session);
          if (!service) throw new AppError('An active registered service is required.', 400, 'INVALID_SERVICE');
        }

        const incidentId = `INC-${crypto.randomUUID().toUpperCase()}`;
        const [incident] = await Incident.create([{
          incidentId,
          title: data.title.trim(),
          description: data.description.trim(),
          reportedBy: actor._id,
          serviceType: data.serviceType,
          serviceId: data.serviceType === SERVICE_TYPES.REGISTERED ? data.serviceId : null,
          customServiceName: data.serviceType === SERVICE_TYPES.UNREGISTERED ? data.customServiceName.trim() : null,
          severity: data.severity,
          status: INCIDENT_STATUSES.OPEN,
          assignedTo: null,
          version: 1,
        }], { session });
        await addActivity(session, {
          incident,
          actorId: actor._id,
          type: ACTIVITY_LOG_TYPES.INCIDENT_CREATED,
          message: `Incident ${incident.incidentId} was reported.`,
        });
        return incident;
      });
    } catch (error) {
      if (error.code !== 11000 || attempt === 2) throw error;
    }
  }
};

const makeListFilter = (query, includeDeleted = false) => {
  const filter = { deletedAt: includeDeleted ? { $ne: null } : null };
  if (query.status) filter.status = query.status;
  if (query.severity) filter.severity = query.severity;
  if (query.serviceId) filter.serviceId = query.serviceId;
  if (query.customServiceName) {
    filter.customServiceName = new RegExp(`^${escapeRegex(query.customServiceName.trim())}$`, 'i');
  }
  if (query.assignedTo) filter.assignedTo = query.assignedTo;
  if (query.from || query.to) {
    filter.createdAt = {};
    if (query.from) filter.createdAt.$gte = new Date(query.from);
    if (query.to) filter.createdAt.$lte = new Date(query.to);
  }
  if (query.search) {
    const expression = new RegExp(escapeRegex(query.search.trim()), 'i');
    filter.$or = [{ title: expression }, { incidentId: expression }];
  }
  return filter;
};

const listPage = async (query, { trash = false } = {}) => {
  const page = Number(query.page || 1);
  const limit = Number(query.limit || 20);
  const sortBy = query.sortBy || 'createdAt';
  const sortOrder = query.sortOrder === 'asc' ? 1 : -1;
  const filter = makeListFilter(query, trash);
  const sort = sortBy === 'severity' ? { severity: sortOrder, createdAt: -1 } : { createdAt: sortOrder };
  const [items, total] = await Promise.all([
    Incident.find(filter).sort(sort).skip((page - 1) * limit).limit(limit),
    Incident.countDocuments(filter),
  ]);
  return { items, pagination: { total, page, limit, totalPages: Math.ceil(total / limit) } };
};

export const listIncidents = async (query) => listPage(query);
export const listDeletedIncidents = async (query) => listPage(query, { trash: true });

export const getIncidentById = async (id) => getIncident(id);

export const updateIncident = async (id, data, actor) => {
  if (!canManage(actor)) throw new AppError('Only admins may edit incident details.', 403, 'FORBIDDEN');
  requireVersion(data.version);
  const changes = Object.fromEntries(EDITABLE_FIELDS
    .filter((field) => data[field] !== undefined)
    .map((field) => [field, data[field].trim()]));
  if (!Object.keys(changes).length) {
    throw new AppError('At least one editable field is required.', 400, 'VALIDATION_ERROR');
  }
  return transact(async (session) => {
    const incident = await getIncident(id, { session });
    const updated = await applyVersionedUpdate(session, incident, data.version, {}, { $set: changes });
    await addActivity(session, {
      incident: updated,
      actorId: actor._id,
      type: ACTIVITY_LOG_TYPES.INCIDENT_UPDATED,
      message: `Incident ${updated.incidentId} details were updated.`,
      metadata: changes,
    });
    return updated;
  });
};

export const claimIncident = async (id, version, actor) => {
  requireVersion(version);
  return transact(async (session) => {
    const incident = await getIncident(id, { session });
    if (!ACTIVE_STATUSES.includes(incident.status)) {
      throw new AppError('Only active incidents may be claimed.', 409, 'INVALID_INCIDENT_STATE');
    }
    await lockActiveUser(session, actor._id);
    const updated = await applyVersionedUpdate(
      session,
      incident,
      version,
      { assignedTo: null, status: { $in: ACTIVE_STATUSES } },
      { $set: { assignedTo: actor._id } }
    );
    await addActivity(session, {
      incident: updated,
      actorId: actor._id,
      type: ACTIVITY_LOG_TYPES.INCIDENT_CLAIMED,
      message: `${actor.name} claimed incident ${updated.incidentId}.`,
      metadata: { newAssignee: actor._id.toString() },
    });
    return updated;
  });
};

export const assignIncident = async (id, data, actor) => {
  if (!canManage(actor)) throw new AppError('Only admins may assign incidents.', 403, 'FORBIDDEN');
  requireVersion(data.version);
  requireId(data.assigneeId, 'user');
  return transact(async (session) => {
    const incident = await getIncident(id, { session });
    const oldAssignee = incident.assignedTo?.toString() || null;
    const nextAssignee = data.assigneeId.toString();
    const assignee = await lockActiveUser(session, data.assigneeId);
    const reassignment = oldAssignee !== null && oldAssignee !== nextAssignee;
    if (reassignment && !data.reason?.trim()) {
      throw new AppError('A reason is required when reassigning an incident.', 400, 'VALIDATION_ERROR');
    }
    const updated = await applyVersionedUpdate(
      session,
      incident,
      data.version,
      {},
      { $set: { assignedTo: assignee._id } }
    );
    await addActivity(session, {
      incident: updated,
      actorId: actor._id,
      type: reassignment ? ACTIVITY_LOG_TYPES.INCIDENT_REASSIGNED : ACTIVITY_LOG_TYPES.INCIDENT_ASSIGNED,
      message: reassignment
        ? `Incident ${updated.incidentId} was reassigned to ${assignee.name}.`
        : `Incident ${updated.incidentId} was assigned to ${assignee.name}.`,
      metadata: {
        previousAssignee: oldAssignee,
        newAssignee: assignee._id.toString(),
        ...(reassignment ? { reason: data.reason.trim() } : {}),
      },
    });
    return updated;
  });
};

const transitionFor = (incident, nextStatus, actor, data) => {
  const current = incident.status;
  const update = { $set: { status: nextStatus } };
  let type = ACTIVITY_LOG_TYPES.STATUS_CHANGED;
  let message = `Status changed from ${current} to ${nextStatus}.`;
  let metadata = { previousStatus: current, newStatus: nextStatus };

  if (nextStatus === INCIDENT_STATUSES.CLOSED) {
    if (!canManage(actor) || current !== INCIDENT_STATUSES.RESOLVED) {
      throw new AppError('Only admins may close resolved incidents.', 409, 'INVALID_STATUS_TRANSITION');
    }
    update.$set.closedAt = new Date();
    type = ACTIVITY_LOG_TYPES.INCIDENT_CLOSED;
  } else if (nextStatus === INCIDENT_STATUSES.IN_PROGRESS && current === INCIDENT_STATUSES.RESOLVED) {
    if (!canManage(actor)) throw new AppError('Only admins may reopen resolved incidents.', 403, 'FORBIDDEN');
    update.$set = {
      status: nextStatus,
      rootCause: null,
      resolutionSummary: null,
      resolvedAt: null,
      closedAt: null,
    };
    type = ACTIVITY_LOG_TYPES.INCIDENT_REOPENED;
    metadata = {
      ...metadata,
      previousResolution: {
        rootCause: incident.rootCause,
        resolutionSummary: incident.resolutionSummary,
        resolvedAt: incident.resolvedAt,
      },
    };
  } else if (nextStatus === INCIDENT_STATUSES.OPEN && current === INCIDENT_STATUSES.CLOSED) {
    if (!canManage(actor)) throw new AppError('Only admins may reopen closed incidents.', 403, 'FORBIDDEN');
    update.$set = {
      status: nextStatus,
      rootCause: null,
      resolutionSummary: null,
      resolvedAt: null,
      closedAt: null,
    };
    type = ACTIVITY_LOG_TYPES.INCIDENT_REOPENED;
    metadata = {
      ...metadata,
      previousResolution: {
        rootCause: incident.rootCause,
        resolutionSummary: incident.resolutionSummary,
        resolvedAt: incident.resolvedAt,
      },
    };
  } else {
    const allowed = {
      [INCIDENT_STATUSES.OPEN]: [INCIDENT_STATUSES.ACKNOWLEDGED],
      [INCIDENT_STATUSES.ACKNOWLEDGED]: [INCIDENT_STATUSES.IN_PROGRESS],
      [INCIDENT_STATUSES.IN_PROGRESS]: [INCIDENT_STATUSES.RESOLVED],
    };
    if (!allowed[current]?.includes(nextStatus)) {
      throw new AppError('The requested status transition is not allowed.', 409, 'INVALID_STATUS_TRANSITION');
    }
    assertAssignedActor(incident, actor);
    if (nextStatus === INCIDENT_STATUSES.RESOLVED) {
      if (!data.rootCause?.trim() || !data.resolutionSummary?.trim()) {
        throw new AppError('rootCause and resolutionSummary are required to resolve an incident.', 400, 'RESOLUTION_REQUIRED');
      }
      update.$set.rootCause = data.rootCause.trim();
      update.$set.resolutionSummary = data.resolutionSummary.trim();
      update.$set.resolvedAt = new Date();
      metadata.rootCause = data.rootCause.trim();
      metadata.resolutionSummary = data.resolutionSummary.trim();
      type = ACTIVITY_LOG_TYPES.INCIDENT_RESOLVED;
    }
  }
  return { update, type, message, metadata };
};

export const changeIncidentStatus = async (id, data, actor) => {
  requireVersion(data.version);
  return transact(async (session) => {
    const incident = await getIncident(id, { session });
    const transition = transitionFor(incident, data.status, actor, data);
    const updated = await applyVersionedUpdate(session, incident, data.version, { status: incident.status }, transition.update);
    await addActivity(session, { incident: updated, actorId: actor._id, ...transition });
    return updated;
  });
};

export const changeIncidentSeverity = async (id, data, actor) => {
  requireVersion(data.version);
  return transact(async (session) => {
    const incident = await getIncident(id, { session });
    if (actor.role !== USER_ROLES.ADMIN) assertAssignedActor(incident, actor);
    if (incident.severity === data.severity) throw new AppError('Severity is unchanged.', 409, 'NO_CHANGE');
    const updated = await applyVersionedUpdate(
      session,
      incident,
      data.version,
      {},
      { $set: { severity: data.severity } }
    );
    await addActivity(session, {
      incident: updated,
      actorId: actor._id,
      type: ACTIVITY_LOG_TYPES.SEVERITY_CHANGED,
      message: `Severity changed from ${incident.severity} to ${data.severity}.`,
      metadata: { previousSeverity: incident.severity, newSeverity: data.severity },
    });
    return updated;
  });
};

export const addIncidentComment = async (id, data, actor) => {
  requireVersion(data.version);
  return transact(async (session) => {
    const incident = await getIncident(id, { session });
    const updated = await applyVersionedUpdate(session, incident, data.version, {}, { $set: {} });
    await addActivity(session, {
      incident: updated,
      actorId: actor._id,
      type: ACTIVITY_LOG_TYPES.COMMENT_ADDED,
      message: data.comment.trim(),
      metadata: { comment: data.comment.trim() },
    });
    return updated;
  });
};

export const deleteIncident = async (id, data, actor) => {
  if (!canManage(actor)) throw new AppError('Only admins may delete incidents.', 403, 'FORBIDDEN');
  requireVersion(data.version);
  return transact(async (session) => {
    const incident = await getIncident(id, { session });
    const updated = await applyVersionedUpdate(session, incident, data.version, {}, {
      $set: { deletedAt: new Date(), deletedBy: actor._id, deletionReason: data.reason.trim() },
    });
    await addActivity(session, {
      incident: updated,
      actorId: actor._id,
      type: ACTIVITY_LOG_TYPES.INCIDENT_DELETED,
      message: `Incident ${updated.incidentId} was deleted.`,
      metadata: { reason: data.reason.trim() },
    });
    return updated;
  });
};

export const restoreIncident = async (id, version, actor) => {
  if (!canManage(actor)) throw new AppError('Only admins may restore incidents.', 403, 'FORBIDDEN');
  requireVersion(version);
  return transact(async (session) => {
    const incident = await getIncident(id, { session, includeDeleted: true });
    if (!incident.deletedAt) throw new AppError('Incident is not deleted.', 409, 'INCIDENT_NOT_DELETED');
    const updated = await Incident.findOneAndUpdate(
      { _id: incident._id, version, deletedAt: { $ne: null } },
      {
        $set: { deletedAt: null, deletedBy: null, deletionReason: null },
        $inc: { version: 1 },
      },
      { returnDocument: 'after', runValidators: true, session }
    );
    if (!updated) throw new AppError('The incident has been modified.', 409, 'VERSION_CONFLICT');
    await addActivity(session, {
      incident: updated,
      actorId: actor._id,
      type: ACTIVITY_LOG_TYPES.INCIDENT_RESTORED,
      message: `Incident ${updated.incidentId} was restored.`,
    });
    return updated;
  });
};

export const getIncidentActivities = async (id) => {
  const incident = await getIncident(id);
  return ActivityLog.find({ incidentId: incident._id }).sort({ createdAt: 1 });
};

export const incidentConstants = { ACTIVE_STATUSES, INCIDENT_SEVERITIES, INCIDENT_STATUSES, SERVICE_TYPES };