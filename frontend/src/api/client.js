import axios from 'axios';

const api = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000/api/v1',
  withCredentials: true,
  headers: { 'Content-Type': 'application/json' },
});

let csrfToken = '';
let csrfRequest = null;
let refreshRequest = null;

const unsafeMethods = new Set(['post', 'put', 'patch', 'delete']);
const authPaths = ['/auth/login', '/auth/refresh', '/auth/csrf', '/auth/logout'];
const isAuthPath = (url = '') => authPaths.some((path) => url.includes(path));

export const clearCsrfToken = () => {
  csrfToken = '';
};

export const getCsrfToken = async ({ force = false } = {}) => {
  if (force) csrfToken = '';
  if (csrfToken) return csrfToken;
  if (!csrfRequest) {
    csrfRequest = api.get('/auth/csrf')
      .then(({ data }) => {
        csrfToken = data.csrfToken;
        return csrfToken;
      })
      .finally(() => {
        csrfRequest = null;
      });
  }
  return csrfRequest;
};

api.interceptors.request.use(async (config) => {
  if (unsafeMethods.has(config.method?.toLowerCase())) {
    const token = await getCsrfToken();
    config.headers.set('X-CSRF-Token', token);
  }
  return config;
});

const refreshSession = async () => {
  await getCsrfToken({ force: true });
  const { data } = await api.post('/auth/refresh', {});
  await getCsrfToken({ force: true });
  window.dispatchEvent(new CustomEvent('auth:refreshed', { detail: data.user }));
  return data.user;
};

api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const original = error.config;
    if (
      error.response?.status !== 401 ||
      !original ||
      original._retried ||
      isAuthPath(original.url)
    ) {
      return Promise.reject(error);
    }

    original._retried = true;
    try {
      if (!refreshRequest) {
        refreshRequest = refreshSession().finally(() => {
          refreshRequest = null;
        });
      }
      await refreshRequest;
      return api(original);
    } catch (refreshError) {
      clearCsrfToken();
      window.dispatchEvent(new Event('auth:expired'));
      return Promise.reject(refreshError);
    }
  }
);

export const apiErrorMessage = (error, fallback = 'Something went wrong.') =>
  error?.response?.data?.error?.message || error?.message || fallback;

export default api;