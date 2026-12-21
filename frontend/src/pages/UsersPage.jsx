import { useEffect, useState } from 'react';
import { Check, CircleUserRound, Plus, UserRoundX } from 'lucide-react';
import api, { apiErrorMessage } from '../api/client.js';
import { useToast } from '../components/useToast.js';
import ConfirmDialog from '../components/ConfirmDialog.jsx';
import { EmptyState, ErrorState, LoadingScreen, PageHeader } from '../components/ui.jsx';
import { formatDate } from '../utils/format.js';

const emptyForm = { name: '', email: '', password: '' };

export default function UsersPage() {
  const notify = useToast();
  const [users, setUsers] = useState([]);
  const [filter, setFilter] = useState('active');
  const [form, setForm] = useState(emptyForm);
  const [formOpen, setFormOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [deactivating, setDeactivating] = useState(null);
  const [busyUser, setBusyUser] = useState('');
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    api.get('/users', {
      params: filter === 'all' ? {} : { isActive: filter === 'active' },
      signal: controller.signal,
    })
      .then(({ data }) => { setUsers(data.users); setError(''); })
      .catch((requestError) => { if (!controller.signal.aborted) setError(apiErrorMessage(requestError, 'People could not be loaded.')); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [filter, reloadKey]);

  const createEngineer = async (event) => {
    event.preventDefault();
    setSubmitting(true);
    try {
      await api.post('/users', { ...form, name: form.name.trim(), email: form.email.trim() });
      notify('Engineer account created.', 'success');
      setForm(emptyForm);
      setFormOpen(false);
      setFilter('active');
      setReloadKey((value) => value + 1);
    } catch (requestError) {
      notify(apiErrorMessage(requestError, 'Engineer account could not be created.'), 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const deactivate = async () => {
    if (!deactivating) return;
    setBusyUser(deactivating.id);
    try {
      await api.patch(`/users/${deactivating.id}/deactivate`);
      notify(`${deactivating.name} was deactivated.`, 'success');
      setDeactivating(null);
      setReloadKey((value) => value + 1);
    } catch (requestError) {
      const incidentIds = requestError.response?.data?.error?.details?.incidentIds;
      if (incidentIds?.length) notify(`Reassign unresolved incidents first: ${incidentIds.join(', ')}`, 'error');
      else notify(apiErrorMessage(requestError, 'Account could not be deactivated.'), 'error');
    } finally {
      setBusyUser('');
    }
  };

  const activate = async (person) => {
    setBusyUser(person.id);
    try {
      await api.patch(`/users/${person.id}/activate`);
      notify(`${person.name} was activated.`, 'success');
      setReloadKey((value) => value + 1);
    } catch (requestError) {
      notify(apiErrorMessage(requestError, 'Account could not be activated.'), 'error');
    } finally {
      setBusyUser('');
    }
  };

  if (loading && !users.length && !error) return <LoadingScreen label="Loading team accounts" />;
  if (error && !users.length) return <ErrorState message={error} retry={() => setReloadKey((value) => value + 1)} />;

  return (
    <div>
      <PageHeader
        eyebrow="ADMINISTRATION / ACCESS"
        title="People"
        description="Manage engineer accounts and preserve historical ownership."
        actions={<button className="button button-primary" onClick={() => setFormOpen((value) => !value)}><Plus size={16} /> Add engineer</button>}
      />

      {formOpen && <form className="inline-form-panel user-create-form" onSubmit={createEngineer}>
        <div className="inline-form-heading"><div><p className="eyebrow">NEW ACCOUNT</p><h2>Create engineer</h2></div><button type="button" className="button button-secondary button-small" onClick={() => setFormOpen(false)}>Cancel</button></div>
        <div className="inline-form-fields">
          <label className="form-field"><span>Full name</span><input autoComplete="name" className="text-input" maxLength={120} required value={form.name} onChange={(event) => setForm((value) => ({ ...value, name: event.target.value }))} /></label>
          <label className="form-field"><span>Work email</span><input autoComplete="email" className="text-input" maxLength={254} required type="email" value={form.email} onChange={(event) => setForm((value) => ({ ...value, email: event.target.value }))} /></label>
          <label className="form-field"><span>Temporary password <em>12+ characters</em></span><input autoComplete="new-password" className="text-input" maxLength={72} minLength={12} required type="password" value={form.password} onChange={(event) => setForm((value) => ({ ...value, password: event.target.value }))} /></label>
          <button className="button button-primary align-end" disabled={submitting}>{submitting ? 'Creating…' : 'Create account'} <Check size={16} /></button>
        </div>
      </form>}

      <section className="table-panel">
        {error && <div className="inline-error" role="alert">{error}</div>}
        <div className="table-toolbar"><div className="table-caption"><span><strong>{users.length}</strong> {filter === 'active' ? 'active' : filter === 'inactive' ? 'inactive' : 'total'} accounts</span></div>
          <label className="compact-select"><span className="sr-only">Account filter</span><select value={filter} onChange={(event) => setFilter(event.target.value)}><option value="active">Active accounts</option><option value="inactive">Inactive accounts</option><option value="all">All accounts</option></select></label>
        </div>
        {loading && users.length === 0 ? <LoadingScreen label="Loading team accounts" /> : users.length ? <div className="table-scroll"><table className="data-table">
          <thead><tr><th>Engineer</th><th>Access</th><th>Status</th><th>Added</th><th><span className="sr-only">Actions</span></th></tr></thead>
          <tbody>{users.map((person) => <tr key={person.id}>
            <td><div className="person-cell"><span className="person-avatar">{person.name.slice(0, 1).toUpperCase()}</span><span><strong>{person.name}</strong><small>{person.email}</small></span></div></td>
            <td><span className="role-label">{person.role.toLowerCase()}</span></td>
            <td><span className={`account-state ${person.isActive ? 'account-active' : 'account-inactive'}`}><span />{person.isActive ? 'Active' : 'Inactive'}</span></td>
            <td>{formatDate(person.createdAt)}</td>
            <td className="table-action-cell">{person.role === 'ENGINEER' && (person.isActive
              ? <button className="button button-small button-danger-outline" disabled={busyUser === person.id} onClick={() => setDeactivating(person)}><UserRoundX size={14} /> Deactivate</button>
              : <button className="button button-small button-secondary" disabled={busyUser === person.id} onClick={() => activate(person)}><Check size={14} /> Activate</button>)}</td>
          </tr>)}</tbody>
        </table></div> : <EmptyState icon={CircleUserRound} title="No accounts in this view" detail="Create an engineer account or change the account filter." />}
      </section>

      {deactivating && <ConfirmDialog
        title={`Deactivate ${deactivating.name}?`}
        description="They will no longer be able to sign in. Existing incident ownership must be reassigned before this change can complete."
        confirmLabel="Deactivate account"
        busy={busyUser === deactivating.id}
        onClose={() => setDeactivating(null)}
        onConfirm={deactivate}
      />}
    </div>
  );
}