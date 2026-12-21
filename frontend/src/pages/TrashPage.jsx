import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArchiveRestore, ArrowUpRight, Trash2 } from 'lucide-react';
import api, { apiErrorMessage } from '../api/client.js';
import { useToast } from '../components/useToast.js';
import { EmptyState, ErrorState, LoadingScreen, PageHeader, SeverityBadge, StatusBadge } from '../components/ui.jsx';
import { formatDateTime, serviceLabel } from '../utils/format.js';

export default function TrashPage() {
  const notify = useToast();
  const [page, setPage] = useState(1);
  const [data, setData] = useState(null);
  const [services, setServices] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [restoring, setRestoring] = useState('');
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    Promise.all([
      api.get('/incidents/trash', { params: { page, limit: 20 }, signal: controller.signal }),
      api.get('/services', { signal: controller.signal }),
    ])
      .then(([trashResponse, serviceResponse]) => {
        setData(trashResponse.data);
        setServices(serviceResponse.data.services);
        setError('');
      })
      .catch((requestError) => { if (!controller.signal.aborted) setError(apiErrorMessage(requestError, 'Trash could not be loaded.')); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [page, reloadKey]);

  const restore = async (incident) => {
    setRestoring(incident._id);
    try {
      await api.patch(`/incidents/${incident._id}/restore`, { version: incident.version });
      notify(`${incident.incidentId} was restored.`, 'success');
      setReloadKey((value) => value + 1);
    } catch (requestError) {
      if (requestError.response?.status === 409 && requestError.response?.data?.error?.code === 'VERSION_CONFLICT') {
        notify('This incident changed elsewhere. Refreshing the trash.', 'info');
        setReloadKey((value) => value + 1);
      } else notify(apiErrorMessage(requestError, 'Incident could not be restored.'), 'error');
    } finally {
      setRestoring('');
    }
  };

  if (loading && !data) return <LoadingScreen label="Loading incident trash" />;
  if (error && !data) return <ErrorState message={error} retry={() => setReloadKey((value) => value + 1)} />;

  return (
    <div>
      <PageHeader eyebrow="ADMINISTRATION / RETENTION" title="Incident trash" description="Review soft-deleted incidents and restore records when needed." />
      <section className="table-panel">
        {error && <div className="inline-error" role="alert">{error}</div>}
        <div className="table-caption"><span><strong>{data?.pagination?.total || 0}</strong> deleted incidents</span><span>History is retained when records are restored</span></div>
        {data?.items?.length ? <div className="table-scroll"><table className="data-table">
          <thead><tr><th>Incident</th><th>Service</th><th>Severity</th><th>Status</th><th>Deleted</th><th>Reason</th><th /></tr></thead>
          <tbody>{data.items.map((incident) => <tr key={incident._id}>
            <td><Link className="incident-link" to={`/incidents/${incident._id}`}><strong>{incident.incidentId}</strong><span>{incident.title}</span></Link></td>
            <td>{serviceLabel(incident, services)}</td><td><SeverityBadge value={incident.severity} /></td><td><StatusBadge value={incident.status} /></td>
            <td>{formatDateTime(incident.deletedAt)}</td><td className="table-secondary">{incident.deletionReason}</td>
            <td><button className="button button-small button-secondary" disabled={restoring === incident._id} onClick={() => restore(incident)}><ArchiveRestore size={14} /> {restoring === incident._id ? 'Restoring…' : 'Restore'}</button></td>
          </tr>)}</tbody>
        </table></div> : <EmptyState icon={Trash2} title="Trash is empty" detail="Deleted incidents will be available here for restoration." />}
        <div className="pagination-bar"><span>Page {data?.pagination?.page || 1} of {data?.pagination?.totalPages || 1}</span><div>
          <button className="button button-secondary button-small" disabled={page <= 1} onClick={() => setPage((value) => value - 1)}>Previous</button>
          <button className="button button-secondary button-small" disabled={page >= (data?.pagination?.totalPages || 1)} onClick={() => setPage((value) => value + 1)}>Next</button>
        </div></div>
      </section>
    </div>
  );
}