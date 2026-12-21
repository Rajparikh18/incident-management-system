
import 'dotenv/config';
import mongoose from 'mongoose';
import { USER_ROLES } from '../src/constants/enums.js';
import User from '../src/models/User.js';
import { hashPassword } from '../src/utils/passwordUtils.js';

const closeDatabase = async () => {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }
};

const seedAdmin = async () => {
  const {
    MONGODB_URI,
    INITIAL_ADMIN_NAME,
    INITIAL_ADMIN_EMAIL,
    INITIAL_ADMIN_PASSWORD,
  } = process.env;

  if (!MONGODB_URI) {
    throw new Error('MONGODB_URI is not set.');
  }

  if (
    !INITIAL_ADMIN_NAME?.trim() ||
    !INITIAL_ADMIN_EMAIL?.trim() ||
    !INITIAL_ADMIN_PASSWORD
  ) {
    throw new Error(
      'INITIAL_ADMIN_NAME, INITIAL_ADMIN_EMAIL, and INITIAL_ADMIN_PASSWORD must be set.'
    );
  }

  await mongoose.connect(MONGODB_URI);

  const email = INITIAL_ADMIN_EMAIL.trim().toLowerCase();

  const existingUser = await User.findOne({ email });

  if (existingUser) {
    if (
      existingUser.role !== USER_ROLES.ADMIN ||
      !existingUser.isActive
    ) {
      throw new Error(
        'Email belongs to a non-admin or inactive account.'
      );
    }

    console.log(
      `Admin account already exists for ${email}; no changes made.`
    );
    return;
  }

  const passwordHash = await hashPassword(INITIAL_ADMIN_PASSWORD);

  await User.create({
    name: INITIAL_ADMIN_NAME.trim(),
    email,
    passwordHash,
    role: USER_ROLES.ADMIN,
    isActive: true,
  });

  console.log(`Initial admin account created for ${email}.`);
};

try {
  await seedAdmin();
} catch (error) {
  console.error(`Admin seed failed: ${error.message}`);
  process.exitCode = 1;
} finally {
  await closeDatabase();
}
