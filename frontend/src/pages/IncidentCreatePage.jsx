import { useEffect, useState } from 'react';
import { ArrowLeft, ArrowRight, RadioTower } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import api, { apiErrorMessage } from '../api/client.js';
import { useToast } from '../components/useToast.js';
import { PageHeader } from '../components/ui.jsx';

export default function IncidentCreatePage() {
  const navigate = useNavigate();
  const notify = useToast();
  const [services, setServices] = useState([]);
  const [serviceType, setServiceType] = useState('REGISTERED');
  const [form, setForm] = useState({ title: '', description: '', serviceId: '', customServiceName: '', severity: 'SEV-3' });
  const [loadingServices, setLoadingServices] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [fieldError, setFieldError] = useState('');

  useEffect(() => {
    api.get('/services', { params: { isActive: true } })
      .then(({ data }) => setServices(data.services))
      .catch((error) => notify(apiErrorMessage(error, 'Could not load the service catalog.'), 'error'))
      .finally(() => setLoadingServices(false));
  }, [notify]);

  const update = (field, value) => setForm((current) => ({ ...current, [field]: value }));

  const submit = async (event) => {
    event.preventDefault();
    setFieldError('');
    if (serviceType === 'REGISTERED' && !form.serviceId) {
      setFieldError('Choose a registered service or report an unregistered service.');
      return;
    }
    if (serviceType === 'UNREGISTERED' && !form.customServiceName.trim()) {
      setFieldError('Enter the service name.');
      return;
    }
    setSubmitting(true);
    const payload = {
      title: form.title.trim(),
      description: form.description.trim(),
      serviceType,
      serviceId: serviceType === 'REGISTERED' ? form.serviceId : null,
      customServiceName: serviceType === 'UNREGISTERED' ? form.customServiceName.trim() : null,
      severity: form.severity,
    };
    try {
      const { data } = await api.post('/incidents', payload);
      notify(`${data.incident.incidentId} was reported.`, 'success');
      navigate(`/incidents/${data.incident._id}`);
    } catch (error) {
      setFieldError(apiErrorMessage(error, 'Incident could not be created.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="form-page">
      <PageHeader eyebrow="NEW RECORD / INCIDENT INTAKE" title="Report an incident" description="Capture what is affected and route the issue into the response queue." />
      <form className="form-panel" onSubmit={submit}>
        <div className="form-section-heading"><span className="form-step">01</span><div><h2>Incident details</h2><p>Use a concise title and include the impact you are seeing.</p></div></div>
        <div className="field-grid">
          <label className="form-field field-span-full"><span>Title <em>Required</em></span><input className="text-input" maxLength={200} onChange={(event) => update('title', event.target.value)} placeholder="e.g. Checkout requests timing out" required value={form.title} /></label>
          <label className="form-field field-span-full"><span>Description <em>Required</em></span><textarea className="text-input textarea" maxLength={10000} onChange={(event) => update('description', event.target.value)} placeholder="What is failing, who is affected, and when did it begin?" required rows={5} value={form.description} /></label>
        </div>

        <div className="form-divider" />
        <div className="form-section-heading"><span className="form-step">02</span><div><h2>Service and severity</h2><p>Service selection can be updated later through incident details.</p></div></div>
        <div className="service-type-control" role="group" aria-label="Service type">
          <button type="button" className={serviceType === 'REGISTERED' ? 'segment active' : 'segment'} onClick={() => setServiceType('REGISTERED')}><RadioTower size={16} /> Catalog service</button>
          <button type="button" className={serviceType === 'UNREGISTERED' ? 'segment active' : 'segment'} onClick={() => setServiceType('UNREGISTERED')}>Unlisted service</button>
        </div>
        <div className="field-grid">
          {serviceType === 'REGISTERED' ? (
            <label className="form-field"><span>Service <em>Required</em></span>
              <select className="text-input" disabled={loadingServices || services.length === 0} onChange={(event) => update('serviceId', event.target.value)} required value={form.serviceId}>
                <option value="">{loadingServices ? 'Loading services…' : services.length ? 'Select a service' : 'No active services in catalog'}</option>
                {services.map((service) => <option key={service._id} value={service._id}>{service.name} · {service.serviceType}</option>)}
              </select>
              {!loadingServices && services.length === 0 && <span className="field-hint">Switch to unlisted service to continue without a catalog entry.</span>}
            </label>
          ) : (
            <label className="form-field"><span>Service name <em>Required</em></span><input className="text-input" maxLength={200} onChange={(event) => update('customServiceName', event.target.value)} placeholder="e.g. Internal build agent" required value={form.customServiceName} /></label>
          )}
          <label className="form-field"><span>Severity <em>Required</em></span>
            <select className="text-input" onChange={(event) => update('severity', event.target.value)} value={form.severity}>
              <option value="SEV-1">SEV-1 · Critical</option><option value="SEV-2">SEV-2 · High</option><option value="SEV-3">SEV-3 · Medium</option><option value="SEV-4">SEV-4 · Low</option>
            </select>
          </label>
        </div>

        {fieldError && <p className="form-error" role="alert">{fieldError}</p>}
        <div className="form-actions">
          <Link className="button button-secondary" to="/incidents"><ArrowLeft size={16} /> Cancel</Link>
          <button className="button button-primary" disabled={submitting || loadingServices} type="submit">{submitting ? 'Submitting…' : 'Create incident'} {!submitting && <ArrowRight size={16} />}</button>
        </div>
      </form>
    </div>
  );
}