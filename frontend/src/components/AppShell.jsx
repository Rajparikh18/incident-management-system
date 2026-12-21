import { useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  Activity,
  AlertTriangle,
  Boxes,
  ChevronDown,
  ClipboardList,
  LayoutDashboard,
  LogOut,
  Menu,
  Plus,
  ShieldCheck,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '../auth/useAuth.js';
import { useToast } from './useToast.js';

const primaryNavigation = [
  { to: '/', label: 'Overview', icon: LayoutDashboard, end: true },
  { to: '/incidents', label: 'Incidents', icon: AlertTriangle },
  { to: '/incidents/new', label: 'Report incident', icon: Plus },
];

const adminNavigation = [
  { to: '/admin/users', label: 'People', icon: Users },
  { to: '/admin/services', label: 'Service catalog', icon: Boxes },
  { to: '/admin/trash', label: 'Incident trash', icon: ClipboardList },
];

const routeTitles = [
  [/^\/$/, 'Overview'],
  [/^\/incidents$/, 'Incidents'],
  [/^\/incidents\/new$/, 'Report incident'],
  [/^\/incidents\/[^/]+$/, 'Incident details'],
  [/^\/admin\/users$/, 'People'],
  [/^\/admin\/services$/, 'Service catalog'],
  [/^\/admin\/trash$/, 'Incident trash'],
];

function NavigationLink({ item, onNavigate }) {
  const Icon = item.icon;
  return (
    <NavLink
      className={({ isActive }) => `nav-link${isActive ? ' nav-link-active' : ''}`}
      to={item.to}
      end={item.end}
      onClick={onNavigate}
    >
      <Icon size={18} strokeWidth={1.8} aria-hidden="true" />
      <span>{item.label}</span>
    </NavLink>
  );
}

export default function AppShell() {
  const { user, signOut } = useAuth();
  const notify = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const title = routeTitles.find(([pattern]) => pattern.test(location.pathname))?.[1] || 'Incident operations';

  const handleSignOut = async () => {
    try {
      await signOut();
      navigate('/login', { replace: true });
    } catch (error) {
      notify(error.response?.data?.error?.message || 'Unable to sign out cleanly.', 'error');
    }
  };

  const closeSidebar = () => setSidebarOpen(false);

  return (
    <div className="app-frame">
      {sidebarOpen && <button className="sidebar-scrim" aria-label="Close navigation" onClick={closeSidebar} />}
      <aside className={`sidebar${sidebarOpen ? ' sidebar-open' : ''}`}>
        <div className="brand-lockup">
          <div className="brand-mark"><Activity size={21} strokeWidth={2.2} /></div>
          <div className="brand-copy">
            <strong>frigga</strong>
            <span>INCIDENT OPS</span>
          </div>
          <button className="icon-button sidebar-close" onClick={closeSidebar} aria-label="Close navigation">
            <X size={19} />
          </button>
        </div>

        <div className="workspace-switcher">
          <div className="workspace-avatar">F</div>
          <div className="workspace-copy"><strong>Engineering</strong><span>Operations workspace</span></div>
          <ChevronDown size={15} aria-hidden="true" />
        </div>

        <nav className="side-nav" aria-label="Main navigation">
          <p className="nav-caption">WORKSPACE</p>
          {primaryNavigation.map((item) => <NavigationLink key={item.to} item={item} onNavigate={closeSidebar} />)}

          {user?.role === 'ADMIN' && (
            <>
              <p className="nav-caption nav-caption-spaced">ADMINISTRATION</p>
              {adminNavigation.map((item) => <NavigationLink key={item.to} item={item} onNavigate={closeSidebar} />)}
            </>
          )}
        </nav>

        <div className="sidebar-bottom">
          <div className="security-note">
            <ShieldCheck size={16} aria-hidden="true" />
            <span>Access controlled by role</span>
          </div>
          <div className="profile-row">
            <div className="profile-avatar">{user?.name?.slice(0, 1).toUpperCase() || 'U'}</div>
            <div className="profile-copy"><strong>{user?.name}</strong><span>{user?.role?.toLowerCase()}</span></div>
            <button className="icon-button signout-button" onClick={handleSignOut} aria-label="Sign out" title="Sign out">
              <LogOut size={17} />
            </button>
          </div>
        </div>
      </aside>

      <div className="main-column">
        <header className="topbar">
          <button className="icon-button mobile-menu" onClick={() => setSidebarOpen(true)} aria-label="Open navigation">
            <Menu size={21} />
          </button>
          <div className="topbar-title">
            <span className="topbar-kicker">ENGINEERING / OPERATIONS</span>
            <strong>{title}</strong>
          </div>
          <div className="topbar-right">
            <span className="environment-indicator"><span /> Internal workspace</span>
            <Link className="topbar-user" to="/" aria-label="Go to overview">
              <span className="profile-avatar profile-avatar-small">{user?.name?.slice(0, 1).toUpperCase() || 'U'}</span>
            </Link>
          </div>
        </header>
        <main className="page-content"><Outlet /></main>
        <footer className="app-footer"><span>FRIGGA INCIDENT OPERATIONS</span><span>Internal use only</span></footer>
      </div>
    </div>
  );
}