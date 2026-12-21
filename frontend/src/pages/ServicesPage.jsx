import { useEffect, useState } from 'react';
import { Boxes, Check, Pencil, Plus, RadioTower, ToggleLeft } from 'lucide-react';
import api, { apiErrorMessage } from '../api/client.js';
import { useToast } from '../components/useToast.js';
import ConfirmDialog from '../components/ConfirmDialog.jsx';
import { EmptyState, ErrorState, LoadingScreen, PageHeader } from '../components/ui.jsx';
import { formatDate } from '../utils/format.js';

const emptyForm = { name: '', slug: '', serviceType: '', description: '' };
const slugify = (value) => value.toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

export default function ServicesPage() {
  const notify = useToast();
  const [services, setServices] = useState([]);
  const [form, setForm] = useState(emptyForm);
  const [editing, setEditing] = useState(null);
  const [formOpen, setFormOpen] = useState(false);
  const [deactivating, setDeactivating] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    api.get('/services', { signal: controller.signal })
      .then(({ data }) => { setServices(data.services); setError(''); })
      .catch((requestError) => { if (!controller.signal.aborted) setError(apiErrorMessage(requestError, 'Service catalog could not be loaded.')); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [reloadKey]);

  const startCreate = () => {
    setEditing(null);
    setForm(emptyForm);
    setFormOpen(true);
  };

  const startEdit = (service) => {
    setEditing(service);
    setForm({ name: service.name, slug: service.slug, serviceType: service.serviceType, description: service.description || '' });
    setFormOpen(true);
  };

  const submit = async (event) => {
    event.preventDefault();
    setBusy(true);
    try {
      if (editing) {
        await api.patch(`/services/${editing._id}`, {
          name: form.name.trim(), slug: form.slug.trim(), serviceType: form.serviceType.trim(), description: form.description.trim(),
        });
        notify('Service details saved.', 'success');
      } else {
        await api.post('/services', {
          name: form.name.trim(), slug: form.slug.trim(), serviceType: form.serviceType.trim(), description: form.description.trim(),
        });
        notify('Service added to the catalog.', 'success');
      }
      setFormOpen(false);
      setEditing(null);
      setReloadKey((value) => value + 1);
    } catch (requestError) {
      notify(apiErrorMessage(requestError, 'Service could not be saved.'), 'error');
    } finally {
      setBusy(false);
    }
  };

  const deactivate = async () => {
    if (!deactivating) return;
    setBusy(true);
    try {
      await api.patch(`/services/${deactivating._id}/deactivate`);
      notify(`${deactivating.name} was deactivated.`, 'success');
      setDeactivating(null);
      setReloadKey((value) => value + 1);
    } catch (requestError) {
      notify(apiErrorMessage(requestError, 'Service could not be deactivated.'), 'error');
    } finally {
      setBusy(false);
    }
  };

  if (loading && !services.length && !error) return <LoadingScreen label="Loading service catalog" />;
  if (error && !services.length) return <ErrorState message={error} retry={() => setReloadKey((value) => value + 1)} />;

  return (
    <div>
      <PageHeader eyebrow="ADMINISTRATION / CATALOG" title="Service catalog" description="Maintain the systems engineers can select when reporting incidents."
        actions={<button className="button button-primary" onClick={startCreate}><Plus size={16} /> Add service</button>} />

      {formOpen && <form className="inline-form-panel" onSubmit={submit}>
        <div className="inline-form-heading"><div><p className="eyebrow">{editing ? 'CATALOG ENTRY' : 'NEW ENTRY'}</p><h2>{editing ? 'Edit service' : 'Add service'}</h2></div><button type="button" className="button button-secondary button-small" onClick={() => setFormOpen(false)}>Cancel</button></div>
        <div className="inline-form-fields service-form-grid">
          <label className="form-field"><span>Service name</span><input autoFocus className="text-input" maxLength={120} required value={form.name} onChange={(event) => setForm((current) => ({ ...current, name: event.target.value, slug: editing ? current.slug : slugify(event.target.value) }))} /></label>
          <label className="form-field"><span>Slug</span><input className="text-input" maxLength={120} pattern="[a-zA-Z0-9]+(?:-[a-zA-Z0-9]+)*" required value={form.slug} onChange={(event) => setForm((current) => ({ ...current, slug: event.target.value }))} /></label>
          <label className="form-field"><span>Service type</span><input className="text-input" maxLength={80} required placeholder="e.g. API, Database, Worker" value={form.serviceType} onChange={(event) => setForm((current) => ({ ...current, serviceType: event.target.value }))} /></label>
          <label className="form-field"><span>Description <small>Optional</small></span><input className="text-input" maxLength={1000} value={form.description} onChange={(event) => setForm((current) => ({ ...current, description: event.target.value }))} /></label>
          <button className="button button-primary align-end" disabled={busy}>{busy ? 'Saving…' : editing ? 'Save changes' : 'Create service'} <Check size={16} /></button>
        </div>
      </form>}

      <section className="table-panel">
        {error && <div className="inline-error" role="alert">{error}</div>}
        <div className="table-caption"><span><strong>{services.length}</strong> catalog entries</span><span>Incident totals are calculated from incident records</span></div>
        {loading && !services.length ? <LoadingScreen label="Loading service catalog" /> : services.length ? <div className="table-scroll"><table className="data-table">
          <thead><tr><th>Service</th><th>Type</th><th>Slug</th><th>Status</th><th>Added</th><th><span className="sr-only">Actions</span></th></tr></thead>
          <tbody>{services.map((service) => <tr key={service._id}>
            <td><div className="service-name-cell"><span className="service-icon"><RadioTower size={16} /></span><span><strong>{service.name}</strong><small>{service.description || 'No description'}</small></span></div></td>
            <td>{service.serviceType}</td><td><code className="slug-code">{service.slug}</code></td>
            <td><span className={`account-state ${service.isActive ? 'account-active' : 'account-inactive'}`}><span />{service.isActive ? 'Active' : 'Inactive'}</span></td>
            <td>{formatDate(service.createdAt)}</td>
            <td className="table-action-cell"><button className="icon-button row-open" title="Edit service" aria-label={`Edit ${service.name}`} onClick={() => startEdit(service)}><Pencil size={15} /></button>
              {service.isActive && <button className="icon-button danger-icon" title="Deactivate service" aria-label={`Deactivate ${service.name}`} onClick={() => setDeactivating(service)}><ToggleLeft size={17} /></button>}</td>
          </tr>)}</tbody>
        </table></div> : <EmptyState icon={Boxes} title="Service catalog is empty" detail="Add the systems your team supports." action={<button className="button button-primary" onClick={startCreate}><Plus size={16} /> Add service</button>} />}
      </section>

      {deactivating && <ConfirmDialog title={`Deactivate ${deactivating.name}?`} description="This service will no longer be available for new incidents. Existing incident records are unchanged." confirmLabel="Deactivate service" busy={busy} onClose={() => setDeactivating(null)} onConfirm={deactivate} />}
    </div>
  );
}