import { useState, type FormEvent } from 'react';
import type { LoginResponse, TenantChoice } from '@epod/shared';
import { api, tokenStore } from './api';

export function Login({ onSignedIn }: { onSignedIn: () => void }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [choice, setChoice] = useState<{ token: string; tenants: TenantChoice[] }>();
  const [error, setError] = useState<string>();

  const finish = (res: LoginResponse) => {
    if (res.status === 'choose_tenant') return setChoice({ token: res.selectionToken, tenants: res.tenants });
    tokenStore.set(res.accessToken);
    onSignedIn();
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError(undefined);
    try {
      finish(await api.login(email, password));
    } catch (err) {
      setError((err as Error).message);
    }
  };

  return (
    <div className="center">
      <form className="card login" onSubmit={submit}>
        <h1>Epod Console</h1>
        {choice ? (
          <>
            <p className="muted">Choose a workspace</p>
            {choice.tenants.map((t) => (
              <button type="button" key={t.tenantId} onClick={() => api.selectTenant(choice.token, t.tenantId).then(finish)}>
                {t.tenantName} ({t.role})
              </button>
            ))}
          </>
        ) : (
          <>
            <label>
              Email
              <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required autoFocus />
            </label>
            <label>
              Password
              <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} required />
            </label>
            <button type="submit">Sign in</button>
          </>
        )}
        {error && <p className="error">{error}</p>}
      </form>
    </div>
  );
}
