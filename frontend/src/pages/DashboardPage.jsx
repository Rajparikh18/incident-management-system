import { useEffect, useState } from 'react';
import {
  Activity,
  AlarmClock,
  AlertOctagon,
  ArrowUpRight,
  CheckCircle2,
  CircleDot,
  Clock3,
  ShieldAlert,
  UsersRound,
} from 'lucide-react';
import api, { apiErrorMessage } from '../api/client.js';
import { EmptyState, ErrorState, LoadingScreen, PageHeader, SeverityBadge, StatusBadge } from '../components/ui.jsx';
import { dateRangeParams, formatDuration } from '../utils/format.js';

const statuses = ['OPEN', 'ACKNOWLEDGED', 'IN_PROGRESS', 'RESOLVED', 'CLOSED'];
const severities = ['SEV-1', 'SEV-2', 'SEV-3', 'SEV-4'];

const isoDay = (date) => {
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
  return local.toISOString().slice(0, 10);
};

const initialRange = () => {
  const now = new Date();
  return { from: isoDay(new Date(now.getFullYear(), now.getMonth(), 1)), to: isoDay(now) };
};

function Metric({ icon: Icon, label, value, tone = 'green', sublabel }) {
  return (
    <article className={`metric metric-${tone}`}>
      <div className="metric-top"><span>{label}</span><Icon size={18} aria-hidden="true" /></div>
      <strong>{value}</strong>
      {sublabel && <small>{sublabel}</small>}
    </article>
  );
}

function BreakdownRow({ label, count, maximum, kind, value }) {
  const width = maximum ? Math.max(count ? 3 : 0, (count / maximum) * 100) : 0;
  return (
    <div className="breakdown-row">
      <div className="breakdown-label">{kind === 'status' ? <StatusBadge value={value} /> : <SeverityBadge value={value} />}<strong>{count}</strong></div>
      <div className="bar-track" aria-label={`${label}: ${count}`}>
        <span className={`bar-fill bar-${kind}-${value.toLowerCase().replaceAll('_', '-')}`} style={{ width: `${width}%` }} />
      </div>
    </div>
  );
}

function TrendChart({ points }) {
  if (!points.length) {
    return <EmptyState icon={Activity} title="No incident activity in this range" detail="Choose a wider date range to see a trend." />;
  }
  const width = 720;
  const height = 220;
  const padding = { top: 18, right: 24, bottom: 34, left: 30 };
  const maximum = Math.max(1, ...points.map((point) => point.total));
  const plotWidth = width - padding.left - padding.right;
  const plotHeight = height - padding.top - padding.bottom;
  const coords = points.map((point, index) => ({
    x: padding.left + (points.length === 1 ? plotWidth / 2 : (index / (points.length - 1)) * plotWidth),
    y: padding.top + plotHeight - (point.total / maximum) * plotHeight,
    point,
  }));
  const path = coords.map(({ x, y }, index) => `${index ? 'L' : 'M'} ${x} ${y}`).join(' ');
  const areaPath = `${path} L ${coords.at(-1).x} ${height - padding.bottom} L ${coords[0].x} ${height - padding.bottom} Z`;

  return (
    <div className="trend-chart-wrap">
      <svg className="trend-chart" viewBox={`0 0 ${width} ${height}`} role="img" aria-label="Incident creation trend">
        {[0, 0.5, 1].map((fraction) => {
          const y = padding.top + plotHeight * fraction;
          return <line key={fraction} x1={padding.left} x2={width - padding.right} y1={y} y2={y} className="chart-gridline" />;
        })}
        <path d={areaPath} className="chart-area" />
        <path d={path} className="chart-line" />
        {coords.map(({ x, y, point }) => <circle key={point.date} cx={x} cy={y} r="4" className="chart-point"><title>{`${new Date(point.date).toLocaleDateString()}: ${point.total}`}</title></circle>)}
        {coords.filter((_, index) => index === 0 || index === coords.length - 1 || index % Math.ceil(coords.length / 5) === 0).map(({ x, point }) => (
          <text key={`label-${point.date}`} x={x} y={height - 10} textAnchor="middle" className="chart-axis-label">
            {new Date(point.date).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}
          </text>
        ))}
      </svg>
      <div className="chart-summary"><span className="chart-key" /> Incidents reported <strong>{points.reduce((sum, point) => sum + point.total, 0)}</strong></div>
    </div>
  );
}

export default function DashboardPage() {
  const [range, setRange] = useState(initialRange);
  const [interval, setInterval] = useState('day');
  const [dashboard, setDashboard] = useState(null);
  const [statusCounts, setStatusCounts] = useState({});
  const [severityCounts, setSeverityCounts] = useState({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    const params = dateRangeParams(range);
    const incidentParams = { ...params, limit: 1 };

    const requests = [
      api.get('/dashboard/summary', { params, signal: controller.signal }),
      api.get('/dashboard/trends', { params: { ...params, interval }, signal: controller.signal }),
      api.get('/dashboard/services', { params, signal: controller.signal }),
      ...statuses.map((status) => api.get('/incidents', { params: { ...incidentParams, status }, signal: controller.signal })),
      ...severities.map((severity) => api.get('/incidents', { params: { ...incidentParams, severity }, signal: controller.signal })),
    ];

    setLoading(true);
    setError('');
    Promise.all(requests)
      .then((responses) => {
        setDashboard({
          summary: responses[0].data.summary,
          trends: responses[1].data.trends,
          services: responses[2].data.services,
        });
        setStatusCounts(Object.fromEntries(statuses.map((status, index) => [status, responses[index + 3].data.pagination.total])));
        setSeverityCounts(Object.fromEntries(severities.map((severity, index) => [severity, responses[index + 3 + statuses.length].data.pagination.total])));
      })
      .catch((requestError) => {
        if (!controller.signal.aborted) setError(apiErrorMessage(requestError, 'Dashboard data could not be loaded.'));
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    return () => controller.abort();
  }, [range, interval]);

  const updateRange = (field, value) => setRange((current) => ({ ...current, [field]: value }));

  if (loading && !dashboard) return <LoadingScreen label="Loading operational overview" />;
  if (error && !dashboard) return <ErrorState message={error} retry={() => setRange((current) => ({ ...current }))} />;

  const summary = dashboard?.summary || {};
  const serviceMaximum = Math.max(1, ...(dashboard?.services || []).map((service) => service.incidentCount));

  return (
    <div className="dashboard-page">
      <PageHeader
        eyebrow="OPERATIONS / LIVE WORKLOAD"
        title="Overview"
        description="A clear view of incident volume, ownership, and resolution."
        actions={
          <div className="date-filter-group">
            <label><span>From</span><input aria-label="Start date" type="date" value={range.from} max={range.to} onChange={(event) => updateRange('from', event.target.value)} /></label>
            <label><span>To</span><input aria-label="End date" type="date" value={range.to} min={range.from} max={isoDay(new Date())} onChange={(event) => updateRange('to', event.target.value)} /></label>
          </div>
        }
      />

      {error && <div className="inline-error" role="alert">{error}</div>}

      <section className="metrics-grid" aria-label="Incident summary">
        <Metric icon={Activity} label="All incidents" value={summary.totalIncidents ?? '—'} tone="ink" sublabel="In selected period" />
        <Metric icon={CheckCircle2} label="Resolved / closed" value={summary.resolvedOrClosed ?? '—'} tone="green" sublabel="Lifecycle complete" />
        <Metric icon={UsersRound} label="Active · assigned" value={summary.activeAssigned ?? '—'} tone="aqua" sublabel="Owner set" />
        <Metric icon={CircleDot} label="Active · unassigned" value={summary.activeUnassigned ?? '—'} tone="amber" sublabel="Needs an owner" />
        <Metric icon={ShieldAlert} label="Active critical" value={summary.activeCritical ?? '—'} tone="coral" sublabel="SEV-1 workload" />
        <Metric icon={Clock3} label="Mean time to resolve" value={formatDuration(summary.meanTimeToResolutionMs)} tone="blue" sublabel="Created to resolved" />
      </section>

      <section className="dashboard-main-grid">
        <article className="panel trend-panel">
          <div className="panel-heading">
            <div><p className="eyebrow">VOLUME</p><h2>Incident trend</h2></div>
            <label className="select-with-label"><span>Interval</span>
              <select value={interval} onChange={(event) => setInterval(event.target.value)}>
                <option value="day">Daily</option><option value="week">Weekly</option><option value="month">Monthly</option>
              </select>
            </label>
          </div>
          {loading && dashboard ? <div className="panel-refreshing">Updating date range…</div> : <TrendChart points={dashboard?.trends || []} />}
        </article>

        <article className="panel distribution-panel">
          <div className="panel-heading"><div><p className="eyebrow">LIFECYCLE</p><h2>Status distribution</h2></div><ArrowUpRight size={18} /></div>
          <div className="breakdown-list">
            {statuses.map((status) => <BreakdownRow key={status} kind="status" value={status} label={status} count={statusCounts[status] || 0} maximum={Math.max(1, ...Object.values(statusCounts))} />)}
          </div>
        </article>
      </section>

      <section className="dashboard-bottom-grid">
        <article className="panel severity-panel">
          <div className="panel-heading"><div><p className="eyebrow">PRIORITY</p><h2>Severity mix</h2></div><AlertOctagon size={18} /></div>
          <div className="breakdown-list">
            {severities.map((severity) => <BreakdownRow key={severity} kind="severity" value={severity} label={severity} count={severityCounts[severity] || 0} maximum={Math.max(1, ...Object.values(severityCounts))} />)}
          </div>
        </article>

        <article className="panel service-panel">
          <div className="panel-heading"><div><p className="eyebrow">CATALOG</p><h2>Incidents by service</h2></div><Activity size={18} /></div>
          {dashboard?.services?.length ? (
            <div className="service-bars">
              {dashboard.services.map((service) => (
                <div className="service-bar-row" key={`${service.serviceType}-${service.serviceId || service.serviceName}`}>
                  <div><span title={service.serviceName}>{service.serviceName}</span><strong>{service.incidentCount}</strong></div>
                  <div className="bar-track"><span className="bar-fill bar-service" style={{ width: `${Math.max(3, (service.incidentCount / serviceMaximum) * 100)}%` }} /></div>
                </div>
              ))}
            </div>
          ) : <EmptyState icon={AlarmClock} title="No service incidents" detail="Service counts will appear when incidents are reported." />}
        </article>
      </section>
    </div>
  );
}