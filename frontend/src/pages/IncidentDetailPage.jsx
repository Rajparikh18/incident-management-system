import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Check,
  Clock3,
  MessageSquareText,
  Pencil,
  RotateCcw,
  Send,
  ShieldAlert,
  Trash2,
  UserRoundCheck,
} from 'lucide-react';
import api, { apiErrorMessage } from '../api/client.js';
import { useAuth } from '../auth/useAuth.js';
import { useToast } from '../components/useToast.js';
import ConfirmDialog from '../components/ConfirmDialog.jsx';
import { EmptyState, ErrorState, LoadingScreen, PageHeader, SeverityBadge, StatusBadge } from '../components/ui.jsx';
import { formatDateTime, personLabel, serviceLabel } from '../utils/format.js';

export default function IncidentDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const notify = useToast();
  const [incident, setIncident] = useState(null);
  const [activities, setActivities] = useState([]);
  const [services, setServices] = useState([]);
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [reloadKey, setReloadKey] = useState(0);
  const [comment, setComment] = useState('');
  const [rootCause, setRootCause] = useState('');
  const [resolutionSummary, setResolutionSummary] = useState('');
  const [assigneeId, setAssigneeId] = useState('');
  const [assignmentReason, setAssignmentReason] = useState('');
  const [editOpen, setEditOpen] = useState(false);
  const [editTitle, setEditTitle] = useState('');
  const [editDescription, setEditDescription] = useState('');
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleteReason, setDeleteReason] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError('');
    const requests = [
      api.get(`/incidents/${id}`, { signal: controller.signal }),
      api.get(`/incidents/${id}/activities`, { signal: controller.signal }),
      api.get('/services', { signal: controller.signal }),
    ];
    if (user.role === 'ADMIN') requests.push(api.get('/users', { signal: controller.signal }));

    Promise.all(requests)
      .then((responses) => {
        const current = responses[0].data.incident;
        setIncident(current);
        setActivities(responses[1].data.activities);
        setServices(responses[2].data.services);
        if (user.role === 'ADMIN') setUsers(responses[3].data.users);
        setEditTitle(current.title);
        setEditDescription(current.description);
        setAssigneeId(current.assignedTo || '');
        setAssignmentReason('');
      })
      .catch((requestError) => {
        if (!controller.signal.aborted) setError(apiErrorMessage(requestError, 'Incident details could not be loaded.'));
      })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [id, reloadKey, user.role]);

  const refresh = () => setReloadKey((value) => value + 1);

  const perform = async (request, successMessage) => {
    setBusy(true);
    try {
      await request();
      if (successMessage) notify(successMessage, 'success');
      refresh();
      return true;
    } catch (requestError) {
      if (requestError.response?.status === 409 && requestError.response?.data?.error?.code === 'VERSION_CONFLICT') {
        notify('This incident changed elsewhere. The latest version has been loaded.', 'info');
        refresh();
      } else {
        notify(apiErrorMessage(requestError, 'The incident could not be updated.'), 'error');
      }
      return false;
    } finally {
      setBusy(false);
    }
  };

  if (loading && !incident) return <LoadingScreen label="Loading incident details" />;
  if (error && !incident) return <ErrorState message={error} retry={refresh} />;
  if (!incident) return null;

  const isAdmin = user.role === 'ADMIN';
  const isAssigned = incident.assignedTo === user.id;
  const canWork = isAssigned;
  const serviceName = serviceLabel(incident, services);

  const submitComment = async (event) => {
    event.preventDefault();
    if (!comment.trim()) return;
    const text = comment.trim();
    if (await perform(() => api.post(`/incidents/${id}/comments`, { version: incident.version, comment: text }), 'Comment added to the activity timeline.')) setComment('');
  };

  const changeSeverity = (value) => {
    if (!value || value === incident.severity) return;
    perform(() => api.patch(`/incidents/${id}/severity`, { version: incident.version, severity: value }), 'Severity updated.');
  };

  const changeStatus = (status, details = {}) =>
    perform(() => api.patch(`/incidents/${id}/status`, { version: incident.version, status, ...details }), `Status changed to ${status.replaceAll('_', ' ').toLowerCase()}.`);

  const submitResolution = (event) => {
    event.preventDefault();
    changeStatus('RESOLVED', { rootCause: rootCause.trim(), resolutionSummary: resolutionSummary.trim() });
  };

  const submitAssignment = (event) => {
    event.preventDefault();
    if (!assigneeId) return;
    perform(() => api.patch(`/incidents/${id}/assign`, {
      version: incident.version,
      assigneeId,
      ...(incident.assignedTo && incident.assignedTo !== assigneeId ? { reason: assignmentReason.trim() } : {}),
    }), incident.assignedTo ? 'Incident reassigned.' : 'Incident assigned.');
  };

  const saveDetails = async (event) => {
    event.preventDefault();
    const saved = await perform(() => api.patch(`/incidents/${id}`, {
      version: incident.version,
      title: editTitle.trim(),
      description: editDescription.trim(),
    }), 'Incident details saved.');
    if (saved) setEditOpen(false);
  };

  const deleteIncident = async () => {
    if (!deleteReason.trim()) return;
    setBusy(true);
    try {
      await api.delete(`/incidents/${id}`, {
        data: { version: incident.version, reason: deleteReason.trim() },
      });
      notify('Incident moved to trash.', 'success');
      setDeleteOpen(false);
      navigate('/incidents');
    } catch (requestError) {
      if (requestError.response?.status === 409 && requestError.response?.data?.error?.code === 'VERSION_CONFLICT') {
        notify('This incident changed elsewhere. The latest version has been loaded.', 'info');
        refresh();
      } else notify(apiErrorMessage(requestError, 'Incident could not be moved to trash.'), 'error');
    } finally {
      setBusy(false);
    }
  };

  const nextStatus = {
    OPEN: ['ACKNOWLEDGED', 'Acknowledge'],
    ACKNOWLEDGED: ['IN_PROGRESS', 'Start investigation'],
  }[incident.status];

  return (
    <div className="detail-page">
      <div className="detail-back-row"><Link to="/incidents" className="back-link"><ArrowLeft size={16} /> Incident queue</Link><span>Record version {incident.version}</span></div>
      <PageHeader
        eyebrow={incident.incidentId}
        title={incident.title}
        description={`Reported ${formatDateTime(incident.createdAt)} · ${serviceName}`}
        actions={<div className="detail-header-actions">
          <StatusBadge value={incident.status} />
          <SeverityBadge value={incident.severity} />
          {isAdmin && <button className="icon-button danger-icon" title="Move to trash" aria-label="Move incident to trash" onClick={() => setDeleteOpen(true)}><Trash2 size={18} /></button>}
        </div>}
      />

      {error && <div className="inline-error" role="alert">{error}</div>}

      <div className="incident-detail-grid">
        <div className="detail-main-column">
          <section className="detail-section incident-summary-section">
            <div className="section-title-row"><div><p className="eyebrow">INCIDENT SUMMARY</p><h2>Impact and context</h2></div>
              {isAdmin && <button className="button button-secondary button-small" onClick={() => setEditOpen((value) => !value)}><Pencil size={14} /> {editOpen ? 'Cancel edit' : 'Edit details'}</button>}
            </div>
            {editOpen ? (
              <form className="detail-edit-form" onSubmit={saveDetails}>
                <label className="form-field"><span>Title</span><input className="text-input" maxLength={200} required value={editTitle} onChange={(event) => setEditTitle(event.target.value)} /></label>
                <label className="form-field"><span>Description</span><textarea className="text-input textarea" rows={5} maxLength={10000} required value={editDescription} onChange={(event) => setEditDescription(event.target.value)} /></label>
                <button className="button button-primary button-small" disabled={busy}><Check size={15} /> Save changes</button>
              </form>
            ) : <p className="incident-description">{incident.description}</p>}

            <div className="metadata-grid">
              <div><span>Reported by</span><strong>{personLabel(incident.reportedBy, users)}</strong></div>
              <div><span>Service</span><strong>{serviceName}</strong></div>
              <div><span>Assignee</span><strong>{personLabel(incident.assignedTo, users)}</strong></div>
              <div><span>Last updated</span><strong>{formatDateTime(incident.updatedAt)}</strong></div>
              {incident.resolvedAt && <div><span>Resolved</span><strong>{formatDateTime(incident.resolvedAt)}</strong></div>}
              {incident.closedAt && <div><span>Closed</span><strong>{formatDateTime(incident.closedAt)}</strong></div>}
            </div>
          </section>

          <section className="detail-section activity-section">
            <div className="section-title-row"><div><p className="eyebrow">AUDIT TRAIL</p><h2>Activity</h2></div><span className="activity-count">{activities.length}</span></div>
            {activities.length ? (
              <ol className="activity-timeline">
                {activities.map((activity) => (
                  <li key={activity._id} className="activity-item">
                    <span className={`activity-marker activity-${activity.type.toLowerCase().replaceAll('_', '-')}`}><Clock3 size={14} /></span>
                    <div className="activity-body"><div className="activity-meta"><strong>{personLabel(activity.actorId, users)}</strong><time>{formatDateTime(activity.createdAt)}</time></div>
                      <p>{activity.message}</p>
                      {activity.metadata?.reason && <small className="activity-detail">Reason: {activity.metadata.reason}</small>}
                      {activity.metadata?.previousResolution && <div className="previous-resolution"><strong>Previous resolution</strong><span>{activity.metadata.previousResolution.rootCause}</span><span>{activity.metadata.previousResolution.resolutionSummary}</span></div>}
                      {activity.metadata?.comment && activity.type !== 'COMMENT_ADDED' && <small className="activity-detail">{activity.metadata.comment}</small>}
                    </div>
                  </li>
                ))}
              </ol>
            ) : <EmptyState icon={Clock3} title="No activity recorded" detail="Changes and comments will appear here." />}
            <form className="comment-form" onSubmit={submitComment}>
              <label className="sr-only" htmlFor="incident-comment">Add a comment</label>
              <textarea id="incident-comment" className="text-input textarea" maxLength={5000} onChange={(event) => setComment(event.target.value)} placeholder="Add context to the incident thread…" rows={3} value={comment} />
              <div className="comment-footer"><span><MessageSquareText size={14} /> Comments are appended to the audit trail</span><button className="button button-primary button-small" disabled={busy || !comment.trim()}><Send size={14} /> Add comment</button></div>
            </form>
          </section>
        </div>

        <aside className="detail-side-column">
          <section className="detail-section response-section">
            <div className="section-title-row"><div><p className="eyebrow">RESPONSE</p><h2>Take action</h2></div><ShieldAlert size={18} /></div>
            {!incident.assignedTo && <button className="button button-primary full-button" disabled={busy} onClick={() => perform(() => api.patch(`/incidents/${id}/claim`, { version: incident.version }), 'Incident claimed.') }><UserRoundCheck size={16} /> Claim incident</button>}
            {isAdmin && (
              <form className="assignment-form" onSubmit={submitAssignment}>
                <label className="form-field"><span>{incident.assignedTo ? 'Reassign to' : 'Assign to'}</span>
                  <select className="text-input" onChange={(event) => setAssigneeId(event.target.value)} required value={assigneeId}>
                    <option value="">Choose an active user</option>{users.filter((item) => item.isActive).map((item) => <option key={item._id || item.id} value={item._id || item.id}>{item.name} · {item.role.toLowerCase()}</option>)}
                  </select>
                </label>
                {incident.assignedTo && incident.assignedTo !== assigneeId && <label className="form-field"><span>Reassignment reason <em>Required</em></span><textarea className="text-input textarea" maxLength={1000} rows={2} onChange={(event) => setAssignmentReason(event.target.value)} required value={assignmentReason} /></label>}
                <button className="button button-secondary full-button button-small" disabled={busy || !assigneeId}>{incident.assignedTo ? 'Save reassignment' : 'Assign incident'}</button>
              </form>
            )}

            {canWork && nextStatus && <button className="button button-secondary full-button" disabled={busy} onClick={() => changeStatus(nextStatus[0])}>{nextStatus[1]}</button>}
            {canWork && incident.status === 'IN_PROGRESS' && (
              <form className="resolution-form" onSubmit={submitResolution}>
                <div className="form-field"><span>Resolve incident</span><small>Root cause and resolution are required.</small></div>
                <label className="form-field"><span>Root cause</span><textarea className="text-input textarea" required maxLength={5000} rows={2} value={rootCause} onChange={(event) => setRootCause(event.target.value)} /></label>
                <label className="form-field"><span>Resolution summary</span><textarea className="text-input textarea" required maxLength={5000} rows={2} value={resolutionSummary} onChange={(event) => setResolutionSummary(event.target.value)} /></label>
                <button className="button button-primary full-button" disabled={busy}><Check size={16} /> Resolve incident</button>
              </form>
            )}
            {isAdmin && incident.status === 'RESOLVED' && <button className="button button-primary full-button" disabled={busy} onClick={() => changeStatus('CLOSED')}><Check size={16} /> Close incident</button>}
            {isAdmin && incident.status === 'RESOLVED' && <button className="button button-secondary full-button" disabled={busy} onClick={() => changeStatus('IN_PROGRESS')}><RotateCcw size={16} /> Reopen to investigation</button>}
            {isAdmin && incident.status === 'CLOSED' && <button className="button button-secondary full-button" disabled={busy} onClick={() => changeStatus('OPEN')}><RotateCcw size={16} /> Reopen incident</button>}

            {(isAdmin || isAssigned) && <label className="form-field severity-control"><span>Severity</span>
              <select className="text-input" disabled={busy} onChange={(event) => changeSeverity(event.target.value)} value={incident.severity}>
                <option value="SEV-1">SEV-1 · Critical</option><option value="SEV-2">SEV-2 · High</option><option value="SEV-3">SEV-3 · Medium</option><option value="SEV-4">SEV-4 · Low</option>
              </select>
            </label>}
            {!canWork && incident.assignedTo && <p className="permission-note">Only the assigned user can progress this incident.</p>}
          </section>
          <div className="detail-info-note"><ShieldAlert size={16} /><p>Every successful change is recorded in the immutable activity history.</p></div>
        </aside>
      </div>

      {deleteOpen && <ConfirmDialog
        title="Move incident to trash?"
        description="This incident will disappear from normal queues and analytics. Its activity history will be retained."
        confirmLabel="Move to trash"
        busy={busy}
        onClose={() => setDeleteOpen(false)}
        onConfirm={deleteIncident}
      >
        <label className="form-field dialog-reason"><span>Reason <em>Required</em></span><textarea autoFocus className="text-input textarea" maxLength={1000} required rows={3} onChange={(event) => setDeleteReason(event.target.value)} value={deleteReason} /></label>
      </ConfirmDialog>}
    </div>
  );
}