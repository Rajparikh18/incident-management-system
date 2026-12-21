import { afterAll, beforeEach, test } from '@jest/globals';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import supertest from 'supertest';

process.env.NODE_ENV = 'test';
process.env.FRONTEND_ORIGIN = 'http://localhost:5173';
process.env.JWT_ACCESS_SECRET = 'test-access-secret-which-is-long-enough';
process.env.JWT_REFRESH_SECRET = 'test-refresh-secret-which-is-long-enough';
process.env.COOKIE_SECURE = 'false';
process.env.COOKIE_SAME_SITE = 'lax';

const { default: app } = await import('../src/app.js');
const { default: Incident } = await import('../src/models/Incident.js');
const { default: ActivityLog } = await import('../src/models/ActivityLog.js');
const { default: User } = await import('../src/models/User.js');
const { generateAccessToken } = await import('../src/utils/tokenUtils.js');
const incidentService = await import('../src/services/incidentService.js');
const userService = await import('../src/services/userService.js');
const dashboardService = await import('../src/services/dashboardService.js');

const incidentId = '507f1f77bcf86cd799439011';
const actorId = '507f1f77bcf86cd799439012';
let state;
let activityRows;
let failActivityInsert;

const copyState = () => ({ ...state });
const queryFor = (value) => {
  const query = Promise.resolve(value);
  query.session = () => query;
  query.select = () => query;
  return query;
};

const actor = (role = 'ENGINEER', id = actorId) => ({
  _id: id,
  name: role === 'ADMIN' ? 'Admin' : 'Engineer',
  role,
  isActive: true,
});

const resetModels = () => {
  state = {
    _id: incidentId,
    incidentId: 'INC-test',
    title: 'API outage',
    description: 'Requests are failing',
    reportedBy: actorId,
    assignedTo: actorId,
    serviceType: 'UNREGISTERED',
    serviceId: null,
    customServiceName: 'Gateway',
    severity: 'SEV-2',
    status: 'OPEN',
    version: 1,
    rootCause: null,
    resolutionSummary: null,
    resolvedAt: null,
    closedAt: null,
    deletedAt: null,
    deletedBy: null,
    deletionReason: null,
  };
  activityRows = [];
  failActivityInsert = false;

  Incident.findOne = (filter) => {
    const visible = filter.deletedAt === null && state.deletedAt !== null ? null : state;
    return queryFor(visible && visible._id === filter._id ? visible : null);
  };
  Incident.findById = (id) => queryFor(id === state._id ? state : null);
  Incident.findOneAndUpdate = async (filter, update) => {
    if (filter._id !== state._id || filter.version !== state.version) return null;
    if (filter.deletedAt === null && state.deletedAt !== null) return null;
    if (filter.deletedAt?.$ne === null && state.deletedAt === null) return null;
    if (Object.hasOwn(filter, 'assignedTo') && filter.assignedTo === null && state.assignedTo !== null) return null;
    if (typeof filter.status === 'string' && filter.status !== state.status) return null;
    if (filter.status?.$in && !filter.status.$in.includes(state.status)) return null;
    Object.assign(state, update.$set || {});
    for (const [key, value] of Object.entries(update.$inc || {})) state[key] = (state[key] || 0) + value;
    return copyState();
  };
  User.findOneAndUpdate = async (filter) => ({ ...actor('ENGINEER', filter._id), authVersion: 0 });
  ActivityLog.create = async (rows) => {
    if (failActivityInsert) throw new Error('injected activity insert failure');
    activityRows.push(...rows);
    return rows;
  };
  mongoose.startSession = async () => ({
    withTransaction: async (operation) => {
      const before = copyState();
      const activityCount = activityRows.length;
      try {
        return await operation();
      } catch (error) {
        if (failActivityInsert) {
          Object.assign(state, before);
          activityRows.length = activityCount;
        }
        throw error;
      }
    },
    endSession: async () => {},
  });
};

const originals = {
  incidentFindOne: Incident.findOne,
  incidentFindById: Incident.findById,
  incidentFind: Incident.find,
  incidentAggregate: Incident.aggregate,
  incidentFindOneAndUpdate: Incident.findOneAndUpdate,
  userFindById: User.findById,
  userFindOneAndUpdate: User.findOneAndUpdate,
  activityCreate: ActivityLog.create,
  startSession: mongoose.startSession,
};

beforeEach(resetModels);
afterAll(() => {
  Incident.findOne = originals.incidentFindOne;
  Incident.findById = originals.incidentFindById;
  Incident.find = originals.incidentFind;
  Incident.aggregate = originals.incidentAggregate;
  Incident.findOneAndUpdate = originals.incidentFindOneAndUpdate;
  User.findById = originals.userFindById;
  User.findOneAndUpdate = originals.userFindOneAndUpdate;
  ActivityLog.create = originals.activityCreate;
  mongoose.startSession = originals.startSession;
});

test('engineers cannot create users and malformed incident identifiers return 400', async () => {
  User.findById = async () => actor();
  const token = generateAccessToken({ id: actorId, role: 'ENGINEER', authVersion: 0 });
  const agent = supertest.agent(app);
  const csrf = await agent
    .get('/api/v1/auth/csrf')
    .set('Origin', 'http://localhost:5173');

  const denied = await agent
    .post('/api/v1/users')
    .set('Origin', 'http://localhost:5173')
    .set('X-CSRF-Token', csrf.body.csrfToken)
    .set('Authorization', `Bearer ${token}`)
    .send({ name: 'New Engineer', email: 'new@example.com', password: 'LongPassword123!' });
  assert.equal(denied.status, 403);

  const invalidId = await supertest(app)
    .get('/api/v1/incidents/not-an-object-id')
    .set('Authorization', `Bearer ${token}`);
  assert.equal(invalidId.status, 400);
  assert.equal(invalidId.body.error.code, 'VALIDATION_ERROR');
});

test('incident creation rejects fields that contradict the selected service type', async () => {
  User.findById = async () => actor();
  const token = generateAccessToken({ id: actorId, role: 'ENGINEER', authVersion: 0 });
  const agent = supertest.agent(app);
  const csrf = await agent
    .get('/api/v1/auth/csrf')
    .set('Origin', 'http://localhost:5173');

  const response = await agent
    .post('/api/v1/incidents')
    .set('Origin', 'http://localhost:5173')
    .set('X-CSRF-Token', csrf.body.csrfToken)
    .set('Authorization', `Bearer ${token}`)
    .send({
      title: 'API outage',
      description: 'Requests are failing',
      serviceType: 'UNREGISTERED',
      serviceId: incidentId,
      customServiceName: 'Gateway',
      severity: 'SEV-2',
    });

  assert.equal(response.status, 400);
});

test('stale incident versions conflict without changing state', async () => {
  state.version = 2;
  await assert.rejects(
    incidentService.changeIncidentStatus(incidentId, { version: 1, status: 'ACKNOWLEDGED' }, actor()),
    (error) => error.statusCode === 409 && error.code === 'VERSION_CONFLICT'
  );
  assert.equal(state.status, 'OPEN');
  assert.equal(activityRows.length, 0);
});

test('only one concurrent claim succeeds and the winner is audited', async () => {
  state.assignedTo = null;
  const outcomes = await Promise.allSettled([
    incidentService.claimIncident(incidentId, 1, actor('ENGINEER', actorId)),
    incidentService.claimIncident(incidentId, 1, actor('ENGINEER', '507f1f77bcf86cd799439013')),
  ]);
  assert.equal(outcomes.filter((result) => result.status === 'fulfilled').length, 1);
  assert.equal(outcomes.filter((result) => result.status === 'rejected').length, 1);
  assert.equal(state.version, 2);
  assert.equal(activityRows.length, 1);
  assert.equal(activityRows[0].type, 'INCIDENT_CLAIMED');
});

test('invalid status transitions conflict and resolution requires both details', async () => {
  await assert.rejects(
    incidentService.changeIncidentStatus(incidentId, { version: 1, status: 'CLOSED' }, actor()),
    (error) => error.statusCode === 409
  );
  state.status = 'IN_PROGRESS';
  await assert.rejects(
    incidentService.changeIncidentStatus(incidentId, { version: 1, status: 'RESOLVED' }, actor()),
    (error) => error.statusCode === 400 && error.code === 'RESOLUTION_REQUIRED'
  );
  assert.equal(state.version, 1);
});

test('activity insert failure rolls back the incident mutation', async () => {
  state.status = 'OPEN';
  failActivityInsert = true;
  await assert.rejects(
    incidentService.changeIncidentStatus(incidentId, { version: 1, status: 'ACKNOWLEDGED' }, actor()),
    /injected activity insert failure/
  );
  assert.equal(state.status, 'OPEN');
  assert.equal(state.version, 1);
  assert.equal(activityRows.length, 0);
});

test('soft-deleted incidents are excluded from normal reads and restoration is versioned', async () => {
  const admin = actor('ADMIN');
  const deleted = await incidentService.deleteIncident(incidentId, { version: 1, reason: 'Duplicate report' }, admin);
  assert.ok(deleted.deletedAt);
  assert.equal(state.version, 2);
  await assert.rejects(incidentService.getIncidentById(incidentId), (error) => error.statusCode === 404);

  Incident.findOne = (filter) => {
    const matches = filter._id === state._id && (filter.deletedAt === undefined || state.deletedAt !== null);
    return queryFor(matches ? state : null);
  };
  const restored = await incidentService.restoreIncident(incidentId, 2, admin);
  assert.equal(restored.deletedAt, null);
  assert.equal(state.version, 3);
  assert.equal(activityRows.at(-1).type, 'INCIDENT_RESTORED');
});

test('deactivation increments auth version so prior access tokens stay invalid after reactivation', async () => {
  const { default: authMiddleware } = await import('../src/middlewares/authMiddleware.js');
  const token = generateAccessToken({ id: actorId, role: 'ENGINEER', authVersion: 0 });
  User.findById = async () => ({ ...actor(), authVersion: 1 });

  let receivedError;
  await authMiddleware({
    cookies: {},
    headers: { authorization: `Bearer ${token}` },
  }, {}, (error) => { receivedError = error; });
  assert.equal(receivedError.statusCode, 401);
});

test('deactivation is blocked while unresolved incidents remain assigned', async () => {
  const engineer = { ...actor(), _id: actorId, isActive: true };
  User.findById = () => queryFor(engineer);
  Incident.find = () => queryFor([{ incidentId: 'INC-test' }]);

  await assert.rejects(
    userService.deactivateUser(actorId),
    (error) => error.statusCode === 409 &&
      error.code === 'UNRESOLVED_INCIDENTS' &&
      error.details.incidentIds[0] === 'INC-test'
  );
});

test('assignments reject inactive users before mutating incidents', async () => {
  User.findOneAndUpdate = async () => null;
  await assert.rejects(
    incidentService.assignIncident(
      incidentId,
      { version: 1, assigneeId: actorId },
      actor('ADMIN')
    ),
    (error) => error.statusCode === 400 && error.code === 'INVALID_ASSIGNEE'
  );
  assert.equal(state.version, 1);
  assert.equal(activityRows.length, 0);
});

test('activity log metadata is constrained by event type', async () => {
  const invalid = new ActivityLog({
    incidentId: new mongoose.Types.ObjectId(),
    actorId: new mongoose.Types.ObjectId(),
    type: 'COMMENT_ADDED',
    message: 'A note was added.',
    metadata: { unrelated: 'value' },
  });
  await assert.rejects(invalid.validate(), /metadata does not match/);

  const valid = new ActivityLog({
    incidentId: new mongoose.Types.ObjectId(),
    actorId: new mongoose.Types.ObjectId(),
    type: 'COMMENT_ADDED',
    message: 'A note was added.',
    metadata: { comment: 'Investigating now.' },
  });
  await valid.validate();
});

test('dashboard aggregation starts from nondeleted incidents', async () => {
  let pipeline;
  Incident.aggregate = async (value) => {
    pipeline = value;
    return [];
  };
  const summary = await dashboardService.getSummary({});
  assert.deepEqual(pipeline[0], { $match: { deletedAt: null } });
  assert.equal(summary.totalIncidents, 0);
  await dashboardService.getServiceBreakdown({});
  assert.deepEqual(pipeline[0], { $match: { deletedAt: null } });
});