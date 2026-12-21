import { randomUUID } from 'node:crypto';
import mongoose from 'mongoose';
import { MongoMemoryReplSet } from 'mongodb-memory-server-core';
import { afterAll, beforeAll, beforeEach, describe, expect, jest, test } from '@jest/globals';

process.env.NODE_ENV = 'test';
process.env.JWT_ACCESS_SECRET = 'integration-access-secret-with-sufficient-length';
process.env.JWT_REFRESH_SECRET = 'integration-refresh-secret-with-sufficient-length';

jest.setTimeout(180000);

const [{ default: User }, { default: Incident }, { default: ActivityLog }] = await Promise.all([
  import('../src/models/User.js'),
  import('../src/models/Incident.js'),
  import('../src/models/ActivityLog.js'),
]);
const { hashPassword } = await import('../src/utils/passwordUtils.js');
const { hashRefreshToken } = await import('../src/utils/refreshTokenUtils.js');
const { login, refreshSession } = await import('../src/services/authService.js');
const incidentService = await import('../src/services/incidentService.js');
const { deactivateUser } = await import('../src/services/userService.js');

const databaseName = `frigga_it_${randomUUID().replaceAll('-', '')}`;
let replicaSet;
let admin;

const createUser = async ({ name, email, role = 'ENGINEER', isActive = true }) => User.create({
  name,
  email,
  role,
  isActive,
  passwordHash: await hashPassword('IntegrationPassword123!'),
});

const createIncident = async ({ assignedTo = null, status = 'OPEN' } = {}) => Incident.create({
  incidentId: `INC-${randomUUID().toUpperCase()}`,
  title: 'Integration incident',
  description: 'Created for isolated replica-set verification.',
  reportedBy: admin._id,
  assignedTo,
  serviceType: 'UNREGISTERED',
  serviceId: null,
  customServiceName: 'Integration service',
  severity: 'SEV-2',
  status,
  version: 1,
});

beforeAll(async () => {
  replicaSet = await MongoMemoryReplSet.create({
    binary: { version: '7.0.14' },
    replSet: { count: 1, storageEngine: 'wiredTiger' },
  });
  await mongoose.connect(replicaSet.getUri(databaseName), { dbName: databaseName });
  await Promise.all([User.init(), Incident.init(), ActivityLog.init()]);
});

beforeEach(async () => {
  await Promise.all([
    User.deleteMany({}),
    Incident.deleteMany({}),
    ActivityLog.deleteMany({}),
  ]);
  admin = await createUser({ name: 'Integration Admin', email: 'admin@integration.test', role: 'ADMIN' });
});

afterAll(async () => {
  if (mongoose.connection.readyState !== 0) await mongoose.disconnect();
  if (replicaSet) await replicaSet.stop();
});

describe('isolated MongoDB replica-set integration', () => {
  test('admin login stores a refresh-token hash and refresh rotates it atomically', async () => {
    const first = await login('ADMIN@INTEGRATION.TEST', 'IntegrationPassword123!');
    const firstHash = hashRefreshToken(first.refreshToken);
    let stored = await User.findById(admin._id).select('+refreshTokenHash');
    expect(stored.refreshTokenHash).toBe(firstHash);

    const rotated = await refreshSession(first.refreshToken);
    expect(rotated.refreshToken).not.toBe(first.refreshToken);
    expect(rotated.user.id).toBe(admin._id.toString());

    stored = await User.findById(admin._id).select('+refreshTokenHash');
    expect(stored.refreshTokenHash).toBe(hashRefreshToken(rotated.refreshToken));
    await expect(refreshSession(first.refreshToken)).rejects.toMatchObject({
      statusCode: 401,
      code: 'REFRESH_TOKEN_INVALID',
    });
  });

  test('concurrent claims produce one assignment and one committed activity', async () => {
    const engineer = await createUser({ name: 'Claim Engineer', email: 'claim@integration.test' });
    const incident = await createIncident();
    const claims = await Promise.allSettled([
      incidentService.claimIncident(incident._id.toString(), 1, engineer),
      incidentService.claimIncident(incident._id.toString(), 1, admin),
    ]);

    expect(claims.filter(({ status }) => status === 'fulfilled')).toHaveLength(1);
    expect(claims.filter(({ status }) => status === 'rejected')).toHaveLength(1);
    const persisted = await Incident.findById(incident._id);
    expect(persisted.assignedTo).not.toBeNull();
    expect(persisted.version).toBe(2);
    expect(await ActivityLog.countDocuments({ incidentId: incident._id, type: 'INCIDENT_CLAIMED' })).toBe(1);
  });

  test('optimistic concurrency rejects simultaneous and subsequent stale versions', async () => {
    const incident = await createIncident({ assignedTo: admin._id });
    const changes = await Promise.allSettled([
      incidentService.changeIncidentSeverity(incident._id.toString(), { version: 1, severity: 'SEV-1' }, admin),
      incidentService.changeIncidentSeverity(incident._id.toString(), { version: 1, severity: 'SEV-3' }, admin),
    ]);

    expect(changes.filter(({ status }) => status === 'fulfilled')).toHaveLength(1);
    expect(changes.filter(({ status }) => status === 'rejected')).toHaveLength(1);
    const persisted = await Incident.findById(incident._id);
    expect(persisted.version).toBe(2);

    await expect(incidentService.changeIncidentSeverity(
      incident._id.toString(),
      { version: 1, severity: 'SEV-4' },
      admin
    )).rejects.toMatchObject({ statusCode: 409, code: 'VERSION_CONFLICT' });
    expect(await ActivityLog.countDocuments({ incidentId: incident._id })).toBe(1);
  });

  test('a database-rejected activity insert rolls the incident mutation back', async () => {
    const incident = await createIncident({ assignedTo: admin._id });
    const collectionName = ActivityLog.collection.collectionName;
    await mongoose.connection.db.command({
      collMod: collectionName,
      validator: {
        $jsonSchema: {
          bsonType: 'object',
          required: ['integrationFailureSentinel'],
        },
      },
      validationLevel: 'strict',
      validationAction: 'error',
    });

    try {
      await expect(incidentService.changeIncidentSeverity(
        incident._id.toString(),
        { version: 1, severity: 'SEV-1' },
        admin
      )).rejects.toThrow();

      const persisted = await Incident.findById(incident._id);
      expect(persisted.severity).toBe('SEV-2');
      expect(persisted.version).toBe(1);
      expect(await ActivityLog.countDocuments({ incidentId: incident._id })).toBe(0);
    } finally {
      await mongoose.connection.db.command({ collMod: collectionName, validator: {} });
    }
  });

  test('concurrent account deactivation and assignment cannot leave an inactive assignee', async () => {
    const engineer = await createUser({ name: 'Race Engineer', email: 'race@integration.test' });
    const incident = await createIncident();
    const outcomes = await Promise.allSettled([
      incidentService.assignIncident(
        incident._id.toString(),
        { version: 1, assigneeId: engineer._id.toString() },
        admin
      ),
      deactivateUser(engineer._id.toString()),
    ]);

    expect(outcomes.filter(({ status }) => status === 'fulfilled')).toHaveLength(1);
    expect(outcomes.filter(({ status }) => status === 'rejected')).toHaveLength(1);

    const [persistedUser, persistedIncident] = await Promise.all([
      User.findById(engineer._id),
      Incident.findById(incident._id),
    ]);
    expect(persistedUser.isActive).toBe(persistedIncident.assignedTo !== null);
    expect(await ActivityLog.countDocuments({ incidentId: incident._id })).toBe(
      persistedIncident.assignedTo === null ? 0 : 1
    );
  });
});