import * as dashboardService from '../services/dashboardService.js';

const respond = (operation) => async (req, res, next) => {
  try {
    const data = await operation(req.query);
    res.status(200).json({ success: true, ...data });
  } catch (error) {
    next(error);
  }
};

export const dashboardSummaryController = respond(async (query) => ({
  summary: await dashboardService.getSummary(query),
}));

export const dashboardTrendsController = respond(async (query) => ({
  trends: await dashboardService.getTrends(query, query.interval),
}));

export const dashboardServicesController = respond(async (query) => ({
  services: await dashboardService.getServiceBreakdown(query),
}));