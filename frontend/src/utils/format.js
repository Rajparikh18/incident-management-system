export const formatDate = (value, options = {}) => {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: 'medium',
    ...options,
  }).format(date);
};

export const formatDateTime = (value) => {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(date);
};

export const formatDuration = (milliseconds) => {
  if (milliseconds == null || !Number.isFinite(Number(milliseconds))) return '—';
  const totalHours = Math.max(0, Math.round(Number(milliseconds) / 3600000));
  const days = Math.floor(totalHours / 24);
  const hours = totalHours % 24;
  if (days) return `${days}d ${hours}h`;
  if (hours) return `${hours}h`;
  return `${Math.max(1, Math.round(Number(milliseconds) / 60000))}m`;
};

const localDayBound = (value, endOfDay) => {
  if (!value) return undefined;
  const [year, month, day] = value.split('-').map(Number);
  const date = endOfDay
    ? new Date(year, month - 1, day, 23, 59, 59, 999)
    : new Date(year, month - 1, day, 0, 0, 0, 0);
  return date.toISOString();
};

export const dateRangeParams = ({ from, to }) => ({
  ...(from ? { from: localDayBound(from, false) } : {}),
  ...(to ? { to: localDayBound(to, true) } : {}),
});

export const shortId = (value) => value ? String(value).slice(-7).toUpperCase() : '—';

export const serviceLabel = (incident, services = []) => {
  if (incident.serviceType === 'UNREGISTERED') return incident.customServiceName || 'Unregistered service';
  return services.find((service) => service._id === incident.serviceId)?.name || 'Registered service';
};

export const personLabel = (personId, users = []) =>
  users.find((user) => user._id === personId || user.id === personId)?.name ||
  (personId ? `User ${shortId(personId)}` : 'Unassigned');