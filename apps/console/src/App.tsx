import { useEffect, useState } from 'react';
import type { MeResponse } from '@epod/shared';
import { api, tokenStore } from './api';
import { Login } from './Login';
import { Depots } from './pages/Depots';
import { Placeholder } from './pages/Placeholder';
import { Trips } from './pages/Trips';

/** Console sections from the spec. Only Trips and Depots are wired up in phase 0. */
const SECTIONS = [
  { key: 'dashboard', label: 'Dashboard' },
  { key: 'live-map', label: 'Live map' },
  { key: 'trips', label: 'Trips' },
  { key: 'pod', label: 'POD viewer' },
  { key: 'alerts', label: 'Alerts' },
  { key: 'depots', label: 'Depots' },
  { key: 'users', label: 'Users & invites' },
  { key: 'escalation', label: 'Escalation rules' },
  { key: 'billing', label: 'Billing' },
  { key: 'settings', label: 'Settings' },
] as const;
type Section = (typeof SECTIONS)[number]['key'];

export function App() {
  const [me, setMe] = useState<MeResponse | null>(null);
  const [section, setSection] = useState<Section>('trips');
  const [loading, setLoading] = useState(!!tokenStore.get());

  const loadMe = () =>
    api
      .me()
      .then(setMe)
      .catch(() => tokenStore.clear())
      .finally(() => setLoading(false));

  useEffect(() => {
    if (tokenStore.get()) loadMe();
  }, []);

  if (loading) return <p className="center">Loading…</p>;
  if (!me) return <Login onSignedIn={loadMe} />;

  const signOut = () => {
    tokenStore.clear();
    setMe(null);
  };

  return (
    <div className="shell">
      <aside>
        <div className="brand">Epod</div>
        <div className="tenant">
          {me.tenant.name}
          <span className="muted">
            {me.tenant.country} · {me.tenant.plan ?? 'no plan'} · {me.role}
          </span>
        </div>
        <nav>
          {SECTIONS.map((s) => (
            <button key={s.key} className={s.key === section ? 'active' : ''} onClick={() => setSection(s.key)}>
              {s.label}
            </button>
          ))}
        </nav>
        <button className="link" onClick={signOut}>
          Sign out {me.name}
        </button>
      </aside>
      <main>
        {section === 'trips' ? (
          <Trips />
        ) : section === 'depots' ? (
          <Depots />
        ) : (
          <Placeholder title={SECTIONS.find((s) => s.key === section)!.label} />
        )}
      </main>
    </div>
  );
}
