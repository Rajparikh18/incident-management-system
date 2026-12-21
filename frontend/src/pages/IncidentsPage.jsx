import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowDown, ArrowUp, ArrowUpRight, Search, SlidersHorizontal, TriangleAlert } from 'lucide-react';
import api, { apiErrorMessage } from '../api/client.js';
import { useAuth } from '../auth/useAuth.js';
import { EmptyState, ErrorState, LoadingScreen, PageHeader, SeverityBadge, StatusBadge } from '../components/ui.jsx';
import { dateRangeParams, formatDateTime, personLabel, serviceLabel } from '../utils/format.js';
import { useToast } from '../components/useToast.js';

const statusOptions = ['', 'OPEN', 'ACKNOWLEDGED', 'IN_PROGRESS', 'RESOLVED', 'CLOSED'];
const severityOptions = ['', 'SEV-1', 'SEV-2', 'SEV-3', 'SEV-4'];

export default function IncidentsPage() {
  const { user } = useAuth();
  const notify = useToast();
  const [searchText, setSearchText] = useState('');
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [severity, setSeverity] = useState('');
  const [serviceId, setServiceId] = useState('');
  const [customServiceName, setCustomServiceName] = useState('');
  const [assignedTo, setAssignedTo] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [sortBy, setSortBy] = useState('createdAt');
  const [sortOrder, setSortOrder] = useState('desc');
  const [page, setPage] = useState(1);
  const [data, setData] = useState(null);
  const [services, setServices] = useState([]);
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setSearch(searchText.trim());
      setPage(1);
    }, 280);
    return () => window.clearTimeout(timer);
  }, [searchText]);

  useEffect(() => {
    let active = true;
    api.get('/services', { params: { isActive: true } })
      .then(({ data: response }) => { if (active) setServices(response.services); })
      .catch((requestError) => notify(apiErrorMessage(requestError, 'Service catalog could not be loaded.'), 'error'));
    if (user.role === 'ADMIN') {
      api.get('/users').then(({ data: response }) => { if (active) setUsers(response.users); })
        .catch((requestError) => notify(apiErrorMessage(requestError, 'User list could not be loaded.'), 'error'));
    }
    return () => { active = false; };
  }, [user.role, notify]);

  useEffect(() => {
    const controller = new AbortController();
    const dateParams = dateRangeParams({ from, to });
    setLoading(true);
    setError('');
    api.get('/incidents', {
      params: { search: search || undefined, status: status || undefined, severity: severity || undefined,
        serviceId: serviceId || undefined, customServiceName: customServiceName || undefined,
        assignedTo: assignedTo || undefined, ...dateParams,
        sortBy, sortOrder, page, limit: 20 },
      signal: controller.signal,
    })
      .then(({ data: response }) => setData(response))
      .catch((requestError) => {
        if (!controller.signal.aborted) setError(apiErrorMessage(requestError, 'Incidents could not be loaded.'));
      })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [search, status, severity, serviceId, customServiceName, assignedTo, from, to, sortBy, sortOrder, page, reloadKey]);

  const clearFilters = () => {
    setSearchText(''); setSearch(''); setStatus(''); setSeverity(''); setServiceId(''); setCustomServiceName(''); setAssignedTo(''); setFrom(''); setTo(''); setPage(1);
  };

  const claim = async (incident) => {
    try {
      await api.patch(`/incidents/${incident._id}/claim`, { version: incident.version });
      notify(`${incident.incidentId} is now assigned to you.`, 'success');
      setReloadKey((value) => value + 1);
    } catch (requestError) {
      if (requestError.response?.status === 409) {
        notify('This incident changed while you were acting. Refreshing the list.', 'info');
      } else notify(apiErrorMessage(requestError, 'Unable to claim this incident.'), 'error');
      setReloadKey((value) => value + 1);
    }
  };

  const pagination = data?.pagination;

  return (
    <div>
      <PageHeader
        eyebrow="WORK QUEUE"
        title="Incidents"
        description="Find the right record, understand its priority, and take ownership."
        actions={<Link className="button button-primary" to="/incidents/new"><TriangleAlert size={16} /> Report incident</Link>}
      />

      <section className="filter-toolbar" aria-label="Incident filters">
        <label className="search-field"><Search size={17} aria-hidden="true" /><span className="sr-only">Search incidents</span>
          <input value={searchText} onChange={(event) => setSearchText(event.target.value)} placeholder="Search title or incident ID" />
        </label>
        <label><span className="sr-only">Filter by status</span><select value={status} onChange={(event) => { setStatus(event.target.value); setPage(1); }}>
          <option value="">All statuses</option>{statusOptions.slice(1).map((value) => <option key={value} value={value}>{value.replaceAll('_', ' ')}</option>)}
        </select></label>
        <label><span className="sr-only">Filter by severity</span><select value={severity} onChange={(event) => { setSeverity(event.target.value); setPage(1); }}>
          <option value="">All severities</option>{severityOptions.slice(1).map((value) => <option key={value} value={value}>{value}</option>)}
        </select></label>
        <label><span className="sr-only">Filter by service</span><select value={serviceId} onChange={(event) => { setServiceId(event.target.value); setPage(1); }}>
          <option value="">All services</option>{services.map((service) => <option key={service._id} value={service._id}>{service.name}</option>)}
        </select></label>
        <label className="custom-service-filter"><span className="sr-only">Filter by unregistered service name</span><input value={customServiceName} onChange={(event) => { setCustomServiceName(event.target.value); setPage(1); }} placeholder="Unlisted service" maxLength={200} /></label>
        {user.role === 'ADMIN' && <label><span className="sr-only">Filter by assignee</span><select value={assignedTo} onChange={(event) => { setAssignedTo(event.target.value); setPage(1); }}>
          <option value="">All assignees</option>{users.filter((item) => item.isActive).map((item) => <option key={item._id || item.id} value={item._id || item.id}>{item.name}</option>)}
        </select></label>}
        <label className="date-filter"><span className="sr-only">From date</span><input aria-label="From date" type="date" value={from} max={to || undefined} onChange={(event) => { setFrom(event.target.value); setPage(1); }} /></label>
        <label className="date-filter"><span className="sr-only">To date</span><input aria-label="To date" type="date" value={to} min={from || undefined} onChange={(event) => { setTo(event.target.value); setPage(1); }} /></label>
        <label className="sort-select"><SlidersHorizontal size={15} /><span className="sr-only">Sort incidents</span><select value={sortBy} onChange={(event) => { setSortBy(event.target.value); setPage(1); }}>
          <option value="createdAt">Created date</option><option value="severity">Severity</option>
        </select></label>
        <button className="icon-button sort-direction" onClick={() => setSortOrder((current) => current === 'desc' ? 'asc' : 'desc')} aria-label={`Sort ${sortOrder === 'desc' ? 'ascending' : 'descending'}`} title={`Sort ${sortOrder === 'desc' ? 'ascending' : 'descending'}`}>
          {sortOrder === 'desc' ? <ArrowDown size={16} /> : <ArrowUp size={16} />}
        </button>
      </section>

      {loading && !data ? <LoadingScreen label="Loading incident queue" /> : error && !data ? <ErrorState message={error} retry={() => setReloadKey((value) => value + 1)} /> : (
        <section className="table-panel">
          {error && <div className="inline-error" role="alert">{error}</div>}
          <div className="table-caption"><span><strong>{pagination?.total ?? 0}</strong> incidents</span><span>Updated from the incident service</span></div>
          {data?.items?.length ? (
            <div className="table-scroll">
              <table className="data-table incident-table">
                <thead><tr><th>Incident</th><th>Service</th><th>Severity</th><th>Status</th><th>Assignee</th><th>Reported</th><th><span className="sr-only">Actions</span></th></tr></thead>
                <tbody>
                  {data.items.map((incident) => (
                    <tr key={incident._id}>
                      <td><Link className="incident-link" to={`/incidents/${incident._id}`}><strong>{incident.incidentId}</strong><span>{incident.title}</span></Link></td>
                      <td><span className="table-secondary">{serviceLabel(incident, services)}</span></td>
                      <td><SeverityBadge value={incident.severity} /></td>
                      <td><StatusBadge value={incident.status} /></td>
                      <td><span className={incident.assignedTo ? 'table-secondary' : 'unassigned-text'}>{personLabel(incident.assignedTo, users)}</span></td>
                      <td><span className="table-secondary">{formatDateTime(incident.createdAt)}</span></td>
                      <td className="table-action-cell">
                        {!incident.assignedTo && <button className="button button-small button-soft" onClick={() => claim(incident)}>Claim</button>}
                        <Link className="icon-button row-open" to={`/incidents/${incident._id}`} aria-label={`Open ${incident.incidentId}`}><ArrowUpRight size={17} /></Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : <EmptyState icon={Search} title="No incidents match these filters" detail="Adjust the search or clear one or more filters." action={<button className="button button-secondary" onClick={clearFilters}>Clear filters</button>} />}
          <div className="pagination-bar">
            <span>Page {pagination?.page || 1} of {pagination?.totalPages || 1}</span>
            <div><button className="button button-secondary button-small" disabled={page <= 1} onClick={() => setPage((current) => current - 1)}>Previous</button>
              <button className="button button-secondary button-small" disabled={page >= (pagination?.totalPages || 1)} onClick={() => setPage((current) => current + 1)}>Next</button></div>
          </div>
        </section>
      )}
    </div>
  );
}