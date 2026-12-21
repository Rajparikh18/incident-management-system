import { randomBytes, randomUUID } from 'node:crypto';

// ==================================================
// 1. Explicit local environment configuration
// ==================================================

delete process.env.MONGODB_URI;
delete process.env.INITIAL_ADMIN_NAME;
delete process.env.INITIAL_ADMIN_EMAIL;
delete process.env.INITIAL_ADMIN_PASSWORD;

Object.assign(process.env, {
  NODE_ENV: 'development',
  PORT: '5000',
  FRONTEND_ORIGIN: 'http://localhost:5173',
  JWT_ACCESS_SECRET: randomBytes(48).toString('hex'),
  JWT_REFRESH_SECRET: randomBytes(48).toString('hex'),
  COOKIE_SECURE: 'false',
  COOKIE_SAME_SITE: 'lax',
  MONGOMS_RUNTIME_DOWNLOAD: 'false',
  MONGOMS_DISABLE_POSTINSTALL: 'true',
});

const dbName = `demo_${randomUUID().replaceAll('-', '')}`;

let mongoose;
let replicaSet;
let server;
let cleanupPromise;
let startupStage = 'Initialization';

// ==================================================
// 2. Cleanup
// ==================================================

function cleanup() {
  if (cleanupPromise) return cleanupPromise;

  cleanupPromise = (async () => {
    try {
      if (server?.listening) {
        await new Promise((resolve) => {
          server.close(resolve);
          server.closeAllConnections();
        });
      }
    } finally {
      try {
        if (mongoose) {
          await mongoose.disconnect();
        }
      } finally {
        if (replicaSet) {
          await replicaSet.stop();
        }
      }
    }
  })();

  return cleanupPromise;
}

// ==================================================
// 3. Database isolation safeguards
// ==================================================

function validateMemoryUri(uri) {
  const parsed = new URL(uri);

  if (
    parsed.protocol !== 'mongodb:' ||
    parsed.hostname !== '127.0.0.1' ||
    !parsed.port ||
    parsed.pathname !== `/${dbName}` ||
    parsed.username ||
    parsed.password
  ) {
    throw new Error('Unexpected database URI.');
  }
}

function assertIsolatedConnection() {
  const connection = mongoose.connection;

  if (
    connection.readyState !== 1 ||
    connection.name !== dbName ||
    connection.host !== '127.0.0.1'
  ) {
    throw new Error('Database isolation check failed.');
  }
}

function assertIsolatedModels(models) {
  assertIsolatedConnection();

  for (const model of models) {
    if (model.db !== mongoose.connection) {
      throw new Error('Model connection isolation failed.');
    }
  }
}

function blockAdditionalConnections() {
  const rejectConnection = () => {
    throw new Error(
      'Additional database connections are prohibited.'
    );
  };

  mongoose.connect = rejectConnection;
  mongoose.createConnection = rejectConnection;
  mongoose.Connection.prototype.openUri = rejectConnection;
  mongoose.Connection.prototype.useDb = rejectConnection;
}

// ==================================================
// 4. Initialize temporary database
// ==================================================

async function main() {
  startupStage = 'Dependency loading';

  mongoose = (await import('mongoose')).default;

  const { MongoMemoryReplSet } = await import(
    'mongodb-memory-server-core'
  );

  startupStage = 'Temporary replica set initialization';

  replicaSet = await MongoMemoryReplSet.create({
    binary: {
      version: '7.0.14',
    },
    replSet: {
      count: 1,
      ip: '127.0.0.1',
      storageEngine: 'wiredTiger',
      dbName,
    },
  });

  const uri = replicaSet.getUri(dbName);

  validateMemoryUri(uri);

  // Only the generated temporary URI is permitted.
  process.env.MONGODB_URI = uri;

  startupStage = 'Isolated database connection';

  await mongoose.connect(uri, {
    dbName,
    serverSelectionTimeoutMS: 5000,
  });

  assertIsolatedConnection();
  blockAdditionalConnections();

  // ==================================================
  // 5. Import application modules
  // ==================================================

  startupStage = 'Application module loading';

  const { default: User } = await import(
    '../src/models/User.js'
  );

  const { default: Service } = await import(
    '../src/models/Service.js'
  );

  const { default: Incident } = await import(
    '../src/models/Incident.js'
  );

  const { default: ActivityLog } = await import(
    '../src/models/ActivityLog.js'
  );

  const { hashPassword } = await import(
    '../src/utils/passwordUtils.js'
  );

  const {
    USER_ROLES,
    SERVICE_TYPES,
    INCIDENT_SEVERITIES,
    INCIDENT_STATUSES,
    ACTIVITY_LOG_TYPES,
  } = await import('../src/constants/enums.js');

  const { default: app } = await import('../src/app.js');

  const models = [User, Service, Incident, ActivityLog];

  assertIsolatedModels(models);

  startupStage = 'Collection and index initialization';

  await Promise.all(
    models.map((model) => model.init())
  );

  // ==================================================
  // 6. Create synthetic users
  // ==================================================

  startupStage = 'Synthetic user creation';

  const demoPassword = randomBytes(12).toString('hex');
  const passwordHash = await hashPassword(demoPassword);

  assertIsolatedModels(models);

  const admin = await User.create({
    name: 'Demo Administrator',
    email: 'admin@example.test',
    passwordHash,
    role: USER_ROLES.ADMIN,
    isActive: true,
  });

  const engineers = await User.create(
    [
      'Aarav Shah',
      'Neha Patel',
      'Rohan Mehta',
      'Priya Desai',
    ].map((name, index) => ({
      name,
      email: `engineer${index + 1}@example.test`,
      passwordHash,
      role: USER_ROLES.ENGINEER,
      isActive: true,
    }))
  );

  // ==================================================
  // 7. Create synthetic registered services
  // ==================================================

  startupStage = 'Synthetic service creation';

  assertIsolatedModels(models);

  const services = await Service.create(
    [
      'Payment Gateway',
      'Authentication',
      'Notification Service',
      'Analytics Engine',
      'API Gateway',
    ].map((name) => ({
      name,
      slug: name.toLowerCase().replaceAll(' ', '-'),
      description: `Synthetic ${name} for demonstration.`,
      serviceType: SERVICE_TYPES.REGISTERED,
      createdBy: admin._id,
      isActive: true,
    }))
  );

  // ==================================================
  // 8. Create synthetic incidents
  // ==================================================

  startupStage = 'Synthetic incident creation';

  const titles = [
    'Payment gateway timeout',
    'Authentication service latency',
    'Notification delivery failure',
    'Dashboard cache inconsistency',
    'API gateway returning 503 errors',
    'Checkout request failures',
    'Delayed analytics processing',
    'Session validation failure',
    'Duplicate notification delivery',
    'Intermittent API response delays',
    'Payment reconciliation mismatch',
    'Expired session handling issue',
    'Analytics dashboard unavailable',
    'Email delivery backlog',
    'Gateway routing inconsistency',
    'Transaction processing delays',
    'User authentication failures',
    'Notification queue saturation',
    'Reporting service degradation',
    'Unexpected API response format',
  ];

  const severities = [
    INCIDENT_SEVERITIES.SEV_1,
    INCIDENT_SEVERITIES.SEV_2,
    INCIDENT_SEVERITIES.SEV_3,
    INCIDENT_SEVERITIES.SEV_4,
  ];

  const statuses = [
    INCIDENT_STATUSES.OPEN,
    INCIDENT_STATUSES.ACKNOWLEDGED,
    INCIDENT_STATUSES.IN_PROGRESS,
    INCIDENT_STATUSES.RESOLVED,
    INCIDENT_STATUSES.CLOSED,
  ];

  const now = Date.now();

  for (let i = 0; i < titles.length; i++) {
    assertIsolatedModels(models);

    const status = statuses[i % statuses.length];
    const severity = severities[i % severities.length];

    const engineer = engineers[i % engineers.length];

    // Avoid correlating every service with one status.
    const service = services[
      (i + Math.floor(i / statuses.length)) % services.length
    ];

    const createdAt = new Date(
      now - (i + 1) * 86400000
    );

    const isResolved =
      status === INCIDENT_STATUSES.RESOLVED ||
      status === INCIDENT_STATUSES.CLOSED;

    const isClosed =
      status === INCIDENT_STATUSES.CLOSED;

    const resolvedAt = new Date(
      createdAt.getTime() + 7200000
    );

    const closedAt = new Date(
      createdAt.getTime() + 10800000
    );

    const updatedAt = isClosed
      ? closedAt
      : isResolved
        ? resolvedAt
        : createdAt;

    const isUnregistered = i % 7 === 6;

    const incident = await Incident.create({
      incidentId: randomUUID(),

      title: titles[i],

      description:
        `Synthetic incident created for UI demonstration. ` +
        `Investigate ${titles[i].toLowerCase()} ` +
        `and assess service impact.`,

      reportedBy: engineer._id,

      assignedTo:
        status === INCIDENT_STATUSES.OPEN
          ? null
          : engineer._id,

      serviceType: isUnregistered
        ? SERVICE_TYPES.UNREGISTERED
        : SERVICE_TYPES.REGISTERED,

      ...(isUnregistered
        ? {
            customServiceName: 'External Integration',
          }
        : {
            serviceId: service._id,
          }),

      severity,
      status,
      version: 1,

      createdAt,
      updatedAt,

      ...(isResolved && {
        rootCause: 'Synthetic service configuration issue.',
        resolutionSummary:
          'Configuration corrected and service verified.',
        resolvedAt,
      }),

      ...(isClosed && {
        closedAt,
      }),
    });

    // Only use the verified activity type and metadata.
    await ActivityLog.create({
      incidentId: incident._id,
      actorId: incident.reportedBy,
      type: ACTIVITY_LOG_TYPES.INCIDENT_CREATED,
      message: 'Synthetic incident reported.',
      metadata: {},
      createdAt,
    });
  }

  // ==================================================
  // 9. Verify dataset and database identity
  // ==================================================

  startupStage = 'Synthetic dataset verification';

  assertIsolatedModels(models);

  const counts = {
    users: await User.countDocuments(),
    services: await Service.countDocuments(),
    incidents: await Incident.countDocuments(),
    activities: await ActivityLog.countDocuments(),
  };

  if (
    counts.users !== 5 ||
    counts.services !== 5 ||
    counts.incidents !== 20 ||
    counts.activities !== 20
  ) {
    throw new Error('Unexpected synthetic dataset counts.');
  }

  // ==================================================
  // 10. Start localhost-only Express server
  // ==================================================

  startupStage = 'Local HTTP server startup';

  assertIsolatedModels(models);

  await new Promise((resolve, reject) => {
    server = app.listen(5000, '127.0.0.1', resolve);
    server.once('error', reject);
  });

  startupStage = 'Running';

  console.log('\n========================================');
  console.log('ISOLATED LOCAL DEMO');
  console.log('========================================');
  console.log('Backend: http://127.0.0.1:5000');
  console.log('Database:', dbName);
  console.log('Users:', counts.users);
  console.log('Services:', counts.services);
  console.log('Incidents:', counts.incidents);
  console.log('Activity logs:', counts.activities);
  console.log('----------------------------------------');
  console.log('Demo admin: admin@example.test');
  console.log('Temporary demo password:', demoPassword);
  console.log('----------------------------------------');
  console.log('Keep demo credentials local.');
  console.log('Press Ctrl+C to stop and clean up.');
  console.log('========================================\n');
}

// ==================================================
// 11. Shutdown and failure handling
// ==================================================

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.once(signal, async () => {
    console.log('\nStopping isolated demo...');

    try {
      await cleanup();
      console.log('Demo cleanup completed.');
      process.exit(0);
    } catch {
      console.error('Demo cleanup failed.');
      process.exit(1);
    }
  });
}

main().catch(async () => {
  // Report the failing stage without exposing raw errors,
  // connection strings or environment configuration.
  console.error(`Demo startup failed: ${startupStage}`);
  console.error('No fallback database will be used.');

  try {
    await cleanup();
  } catch {
    console.error('Demo cleanup failed.');
  } finally {
    process.exit(1);
  }
});