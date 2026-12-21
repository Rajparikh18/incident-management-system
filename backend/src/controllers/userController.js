import * as userService from '../services/userService.js';

const respond = (operation) => async (req, res, next) => {
  try {
    const data = await operation(req);
    res.status(data.status || 200).json(data.body);
  } catch (error) {
    next(error);
  }
};

export const createUserController = respond(async (req) => ({
  status: 201,
  body: { success: true, user: await userService.createEngineer(req.body) },
}));

export const listUsersController = respond(async (req) => ({
  body: { success: true, users: await userService.listUsers(req.query) },
}));

export const getUserController = respond(async (req) => ({
  body: { success: true, user: await userService.getUser(req.params.id) },
}));

export const deactivateUserController = respond(async (req) => ({
  body: { success: true, user: await userService.deactivateUser(req.params.id) },
}));

export const activateUserController = respond(async (req) => ({
  body: { success: true, user: await userService.activateUser(req.params.id) },
}));