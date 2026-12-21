import { LoaderCircle } from 'lucide-react';

export function LoadingScreen({ label = 'Loading' }) {
  return (
    <div className="loading-screen" role="status" aria-live="polite">
      <LoaderCircle className="spinner" size={24} aria-hidden="true" />
      <span>{label}</span>
    </div>
  );
}

export function PageHeader({ eyebrow, title, description, actions }) {
  return (
    <div className="page-header">
      <div>
        {eyebrow && <p className="eyebrow">{eyebrow}</p>}
        <h1>{title}</h1>
        {description && <p className="page-description">{description}</p>}
      </div>
      {actions && <div className="page-actions">{actions}</div>}
    </div>
  );
}

export function EmptyState({ icon: Icon, title, detail, action }) {
  return (
    <div className="empty-state">
      {Icon && <Icon size={26} aria-hidden="true" />}
      <h2>{title}</h2>
      {detail && <p>{detail}</p>}
      {action}
    </div>
  );
}

export function ErrorState({ message, retry }) {
  return (
    <div className="error-state" role="alert">
      <p>{message}</p>
      {retry && <button className="button button-secondary" onClick={retry}>Try again</button>}
    </div>
  );
}

export function StatusBadge({ value }) {
  const label = String(value || 'unknown').replaceAll('_', ' ').toLowerCase();
  return <span className={`status-badge status-${String(value || '').toLowerCase().replaceAll('_', '-')}`}>{label}</span>;
}

export function SeverityBadge({ value }) {
  const labels = { 'SEV-1': 'Critical', 'SEV-2': 'High', 'SEV-3': 'Medium', 'SEV-4': 'Low' };
  return (
    <span className={`severity-badge severity-${String(value || '').toLowerCase().replace('-', '-')}`}>
      <span className="severity-dot" aria-hidden="true" />
      {value} <span className="severity-name">{labels[value] || value}</span>
    </span>
  );
}