import { useState } from 'react';
import { Activity, ArrowRight, Eye, EyeOff, LockKeyhole } from 'lucide-react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../auth/useAuth.js';
import { useToast } from '../components/useToast.js';
import { apiErrorMessage } from '../api/client.js';
import { LoadingScreen } from '../components/ui.jsx';

export default function LoginPage() {
  const { user, loading, signIn } = useAuth();
  const notify = useToast();
  const location = useLocation();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  if (loading) return <LoadingScreen label="Checking your session" />;
  if (user) return <Navigate to={location.state?.from?.pathname || '/'} replace />;

  const submit = async (event) => {
    event.preventDefault();
    setSubmitting(true);
    try {
      await signIn({ email: email.trim(), password });
      navigate(location.state?.from?.pathname || '/', { replace: true });
    } catch (error) {
      notify(apiErrorMessage(error, 'Unable to sign in.'), 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="login-page">
      <section className="login-visual" aria-label="Incident operations">
        <div className="login-brand">
          <span className="login-brand-mark"><Activity size={22} /></span>
          <span>frigga</span>
          <small>INCIDENT OPS</small>
        </div>
        <div className="visual-grid" aria-hidden="true" />
        <div className="visual-copy">
          <span className="visual-overline">ENGINEERING OPERATIONS</span>
          <h1>When it matters,<br />move with clarity.</h1>
          <p>One place to coordinate incident response, ownership, and resolution.</p>
        </div>
        <div className="visual-status">
          <span className="visual-status-icon"><LockKeyhole size={17} /></span>
          <span><strong>Private workspace</strong><small>Authorized team members only</small></span>
          <span className="visual-status-dot" />
        </div>
        <div className="visual-footer"><span>FRIGGA CLOUD</span><span>SECURE OPERATIONS</span></div>
      </section>

      <section className="login-panel">
        <div className="login-form-wrap">
          <span className="login-eyebrow">WELCOME BACK</span>
          <h2>Sign in to your workspace</h2>
          <p className="login-intro">Use your team account to continue.</p>
          <form onSubmit={submit} className="login-form">
            <label className="field-label" htmlFor="login-email">Work email</label>
            <input
              autoComplete="username"
              className="text-input"
              id="login-email"
              maxLength={254}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="name@company.com"
              required
              type="email"
              value={email}
            />
            <div className="password-label-row">
              <label className="field-label" htmlFor="login-password">Password</label>
            </div>
            <div className="password-input-wrap">
              <input
                autoComplete="current-password"
                className="text-input"
                id="login-password"
                maxLength={72}
                onChange={(event) => setPassword(event.target.value)}
                required
                type={showPassword ? 'text' : 'password'}
                value={password}
              />
              <button
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                className="password-toggle"
                onClick={() => setShowPassword((value) => !value)}
                type="button"
              >
                {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
              </button>
            </div>
            <button className="button button-primary login-submit" disabled={submitting} type="submit">
              <span>{submitting ? 'Signing in…' : 'Sign in'}</span>
              {!submitting && <ArrowRight size={17} />}
            </button>
          </form>
          <div className="login-security"><LockKeyhole size={14} /> Secure session with HttpOnly cookies</div>
        </div>
        <div className="login-panel-footer">Need access? Contact your system administrator.</div>
      </section>
    </main>
  );
}