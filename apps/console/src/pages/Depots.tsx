import { useEffect, useState } from 'react';
import type { DepotDto } from '@epod/shared';
import { api } from '../api';

export function Depots() {
  const [depots, setDepots] = useState<DepotDto[]>();
  const [error, setError] = useState<string>();
  useEffect(() => {
    api.depots().then(setDepots).catch((e) => setError(e.message));
  }, []);
  if (error) return <p className="error">{error}</p>;
  if (!depots) return <p>Loading…</p>;
  return (
    <section>
      <h2>Depots</h2>
      <table>
        <thead>
          <tr>
            <th>Name</th>
            <th>Address</th>
            <th>Location</th>
          </tr>
        </thead>
        <tbody>
          {depots.map((d) => (
            <tr key={d.id}>
              <td>{d.name}</td>
              <td>{d.address}</td>
              <td className="muted">{d.location ? `${d.location.lat.toFixed(4)}, ${d.location.lng.toFixed(4)}` : '—'}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}
