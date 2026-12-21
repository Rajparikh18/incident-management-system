import mongoose from 'mongoose';
import Service from '../models/Service.js';
import AppError from '../utils/appError.js';

const validateId = (id) => {
  if (!mongoose.isValidObjectId(id)) {
    throw new AppError('Invalid service identifier.', 400, 'INVALID_ID');
  }
};

const getExisting = async (id) => {
  validateId(id);
  const service = await Service.findById(id);
  if (!service) throw new AppError('Service not found.', 404, 'NOT_FOUND');
  return service;
};

export const createService = async (data, createdBy) => Service.create({
  name: data.name.trim(),
  slug: data.slug.trim().toLowerCase(),
  serviceType: data.serviceType.trim(),
  description: data.description?.trim() || undefined,
  createdBy,
});

export const listServices = async ({ isActive }) => {
  const filter = {};
  if (isActive !== undefined) filter.isActive = isActive;
  return Service.find(filter).sort({ name: 1 });
};

export const getService = async (id) => getExisting(id);

export const updateService = async (id, changes) => {
  const current = await getExisting(id);
  const allowed = ['name', 'slug', 'serviceType', 'description'];
  const update = Object.fromEntries(allowed.filter((key) => changes[key] !== undefined)
    .map((key) => [key, key === 'slug' ? changes[key].trim().toLowerCase() : changes[key].trim()]));
  if (!Object.keys(update).length) {
    throw new AppError('At least one editable service field is required.', 400, 'VALIDATION_ERROR');
  }
  Object.assign(current, update);
  return current.save();
};

export const deactivateService = async (id) => {
  validateId(id);
  const service = await Service.findOneAndUpdate(
    { _id: id, isActive: true },
    { $set: { isActive: false } },
    { returnDocument: 'after', runValidators: true }
  );
  if (!service) {
    const existing = await Service.exists({ _id: id });
    if (!existing) throw new AppError('Service not found.', 404, 'NOT_FOUND');
    throw new AppError('Service is already inactive.', 409, 'SERVICE_INACTIVE');
  }
  return service;
};