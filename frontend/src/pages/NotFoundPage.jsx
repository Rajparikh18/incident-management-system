import { Link } from 'react-router-dom';
import { ArrowLeft, CircleHelp } from 'lucide-react';

export default function NotFoundPage() {
  return (
    <main className="not-found-page">
      <CircleHelp size={32} aria-hidden="true" />
      <p className="eyebrow">404 / NOT FOUND</p>
      <h1>This page isn’t here.</h1>
      <Link className="button button-secondary" to="/"><ArrowLeft size={16} /> Back to overview</Link>
    </main>
  );
}