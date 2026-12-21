import * as serviceService from '../services/serviceService.js';

const respond = (operation) => async (req, res, next) => {
  try {
    const data = await operation(req);
    res.status(data.status || 200).json(data.body);
  } catch (error) {
    next(error);
  }
};

export const createServiceController = respond(async (req) => ({
  status: 201,
  body: { success: true, service: await serviceService.createService(req.body, req.user._id) },
}));

export const listServicesController = respond(async (req) => ({
  body: { success: true, services: await serviceService.listServices(req.query) },
}));

export const getServiceController = respond(async (req) => ({
  body: { success: true, service: await serviceService.getService(req.params.id) },
}));

export const updateServiceController = respond(async (req) => ({
  body: { success: true, service: await serviceService.updateService(req.params.id, req.body) },
}));

export const deactivateServiceController = respond(async (req) => ({
  body: { success: true, service: await serviceService.deactivateService(req.params.id) },
}));