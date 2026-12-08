import { useEffect, useState } from 'react';
import type { TripDetailDto, TripDto } from '@epod/shared';
import { api } from '../api';

export function Trips() {
  const [trips, setTrips] = useState<TripDto[]>();
  const [selected, setSelected] = useState<TripDetailDto>();
  const [error, setError] = useState<string>();

  useEffect(() => {
    api.trips().then(setTrips).catch((e) => setError(e.message));
  }, []);

  if (error) return <p className="error">{error}</p>;
  if (!trips) return <p>Loading…</p>;

  return (
    <div className="split">
      <section>
        <h2>Trips</h2>
        <table>
          <thead>
            <tr>
              <th>Code</th>
              <th>Date</th>
              <th>Status</th>
              <th>Stops</th>
            </tr>
          </thead>
          <tbody>
            {trips.map((t) => (
              <tr key={t.id} onClick={() => api.trip(t.id).then(setSelected)} className={selected?.id === t.id ? 'selected' : ''}>
                <td>{t.code}</td>
                <td>{t.date}</td>
                <td>{t.status}</td>
                <td>{t.stopCount}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
      {selected && (
        <section>
          <h2>{selected.code}</h2>
          <ol>
            {selected.stops.map((s) => (
              <li key={s.id}>
                <strong>{s.customerName ?? s.address}</strong> <span className="muted">· {s.status}</span>
                <div className="muted">{s.address}</div>
              </li>
            ))}
          </ol>
        </section>
      )}
    </div>
  );
}
