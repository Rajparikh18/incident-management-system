import mongoose from 'mongoose';
import { INCIDENT_STATUSES, USER_ROLES } from '../constants/enums.js';
import Incident from '../models/Incident.js';
import User from '../models/User.js';
import AppError from '../utils/appError.js';
import { hashPassword } from '../utils/passwordUtils.js';

const PUBLIC_FIELDS = 'name email role isActive deactivatedAt createdAt updatedAt';
const UNRESOLVED_STATUSES = [
  INCIDENT_STATUSES.OPEN,
  INCIDENT_STATUSES.ACKNOWLEDGED,
  INCIDENT_STATUSES.IN_PROGRESS,
];

const toPublicUser = (user) => ({
  id: user._id.toString(),
  name: user.name,
  email: user.email,
  role: user.role,
  isActive: user.isActive,
  deactivatedAt: user.deactivatedAt,
  createdAt: user.createdAt,
  updatedAt: user.updatedAt,
});

const validateId = (id) => {
  if (!mongoose.isValidObjectId(id)) {
    throw new AppError('Invalid user identifier.', 400, 'INVALID_ID');
  }
};

const findEngineer = async (id, session) => {
  validateId(id);
  let query = User.findById(id);
  if (session) query = query.session(session);
  const user = await query.select(PUBLIC_FIELDS);
  if (!user) throw new AppError('User not found.', 404, 'NOT_FOUND');
  if (user.role !== USER_ROLES.ENGINEER) {
    throw new AppError('Only engineer accounts can be managed here.', 400, 'INVALID_USER_ROLE');
  }
  return user;
};

export const createEngineer = async ({ name, email, password }) => {
  const passwordHash = await hashPassword(password);
  const [user] = await User.create([{
    name: name.trim(),
    email: email.trim().toLowerCase(),
    passwordHash,
    role: USER_ROLES.ENGINEER,
  }]);
  return toPublicUser(user);
};

export const listUsers = async ({ role, isActive }) => {
  const filter = {};
  if (role) filter.role = role;
  if (isActive !== undefined) filter.isActive = isActive;
  const users = await User.find(filter).select(PUBLIC_FIELDS).sort({ createdAt: -1 });
  return users.map(toPublicUser);
};

export const getUser = async (id) => {
  validateId(id);
  const user = await User.findById(id).select(PUBLIC_FIELDS);
  if (!user) throw new AppError('User not found.', 404, 'NOT_FOUND');
  return toPublicUser(user);
};

export const deactivateUser = async (id) => {
  const session = await mongoose.startSession();
  let result;
  try {
    await session.withTransaction(async () => {
      const user = await findEngineer(id, session);
      if (!user.isActive) throw new AppError('User is already inactive.', 409, 'USER_INACTIVE');

      const incidents = await Incident.find({
        assignedTo: user._id,
        status: { $in: UNRESOLVED_STATUSES },
      }).select('incidentId').session(session);

      if (incidents.length) {
        throw new AppError(
          'Reassign unresolved incidents before deactivating this user.',
          409,
          'UNRESOLVED_INCIDENTS',
          { incidentIds: incidents.map((incident) => incident.incidentId) }
        );
      }

      const updated = await User.findOneAndUpdate(
        { _id: user._id, role: USER_ROLES.ENGINEER, isActive: true },
        {
          $set: { isActive: false, deactivatedAt: new Date(), refreshTokenHash: null },
          $inc: { __v: 1, authVersion: 1 },
        },
        { returnDocument: 'after', runValidators: true, session }
      ).select(PUBLIC_FIELDS);

      if (!updated) throw new AppError('User state changed; retry the request.', 409, 'USER_CONFLICT');
      result = toPublicUser(updated);
    });
  } finally {
    await session.endSession();
  }
  return result;
};

export const activateUser = async (id) => {
  const user = await findEngineer(id, null);
  if (user.isActive) throw new AppError('User is already active.', 409, 'USER_ACTIVE');
  const updated = await User.findOneAndUpdate(
    { _id: user._id, role: USER_ROLES.ENGINEER, isActive: false },
    { $set: { isActive: true, deactivatedAt: null, refreshTokenHash: null }, $inc: { __v: 1 } },
    { returnDocument: 'after', runValidators: true }
  ).select(PUBLIC_FIELDS);
  if (!updated) throw new AppError('User state changed; retry the request.', 409, 'USER_CONFLICT');
  return toPublicUser(updated);
};