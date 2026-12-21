import * as incidentService from '../services/incidentService.js';

const respond = (operation) => async (req, res, next) => {
  try {
    const data = await operation(req);
    res.status(data.status || 200).json(data.body);
  } catch (error) {
    next(error);
  }
};

export const createIncidentController = respond(async (req) => ({
  status: 201,
  body: { success: true, incident: await incidentService.createIncident(req.body, req.user) },
}));

export const listIncidentsController = respond(async (req) => ({
  body: { success: true, ...(await incidentService.listIncidents(req.query)) },
}));

export const listTrashController = respond(async (req) => ({
  body: { success: true, ...(await incidentService.listDeletedIncidents(req.query)) },
}));

export const getIncidentController = respond(async (req) => ({
  body: { success: true, incident: await incidentService.getIncidentById(req.params.id) },
}));

export const updateIncidentController = respond(async (req) => ({
  body: { success: true, incident: await incidentService.updateIncident(req.params.id, req.body, req.user) },
}));

export const claimIncidentController = respond(async (req) => ({
  body: { success: true, incident: await incidentService.claimIncident(req.params.id, req.body.version, req.user) },
}));

export const assignIncidentController = respond(async (req) => ({
  body: { success: true, incident: await incidentService.assignIncident(req.params.id, req.body, req.user) },
}));

export const statusIncidentController = respond(async (req) => ({
  body: { success: true, incident: await incidentService.changeIncidentStatus(req.params.id, req.body, req.user) },
}));

export const severityIncidentController = respond(async (req) => ({
  body: { success: true, incident: await incidentService.changeIncidentSeverity(req.params.id, req.body, req.user) },
}));

export const commentIncidentController = respond(async (req) => ({
  body: { success: true, incident: await incidentService.addIncidentComment(req.params.id, req.body, req.user) },
}));

export const deleteIncidentController = respond(async (req) => ({
  body: { success: true, incident: await incidentService.deleteIncident(req.params.id, req.body, req.user) },
}));

export const restoreIncidentController = respond(async (req) => ({
  body: { success: true, incident: await incidentService.restoreIncident(req.params.id, req.body.version, req.user) },
}));

export const activitiesIncidentController = respond(async (req) => ({
  body: { success: true, activities: await incidentService.getIncidentActivities(req.params.id) },
}));