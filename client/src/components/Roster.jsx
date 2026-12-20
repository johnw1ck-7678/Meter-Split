import { useState } from 'react';
import { newId } from '../format.js';

export default function Roster({ bill, edit, totalDays }) {
  const [name, setName] = useState('');
  const submeter = bill.electricity.mode === 'submeter';

  const clampDays = (v) => (v === '' ? '' : Math.min(totalDays, Math.max(0, Math.round(Number(v) || 0))));
  const update = (id, patch) =>
    edit((b) => ({ ...b, roommates: b.roommates.map((r) => (r._id === id ? { ...r, ...patch } : r)) }));

  function add(e) {
    e.preventDefault();
    const n = name.trim();
    if (!n) return;
    edit((b) => ({
      ...b,
      roommates: [
        ...b.roommates,
        { _id: newId(), name: n, daysStayed: totalDays, meterPrev: 0, meterCurr: 0, status: 'Pending', upiRef: '', paidAt: null },
      ],
    }));
    setName('');
  }

  function remove(r) {
    if (r.status === 'Paid' && !window.confirm(`${r.name} is marked as paid. Remove anyway?`)) return;
    edit((b) => ({ ...b, roommates: b.roommates.filter((x) => x._id !== r._id) }));
  }

  return (
    <section className="panel">
      <h2>Roommates</h2>
      <p className="hint">
        Days stayed out of {totalDays} this month. Moved in on the 12th? Enter {totalDays - 11}.
      </p>

      {bill.roommates.length === 0 && <p className="muted">No one yet. Add the first roommate below.</p>}

      <ul className="roster">
        {bill.roommates.map((r) => {
          const units = Math.max(0, (Number(r.meterCurr) || 0) - (Number(r.meterPrev) || 0));
          const backwards = (Number(r.meterCurr) || 0) < (Number(r.meterPrev) || 0);
          return (
            <li key={r._id} className="person">
              <input
                className="name"
                aria-label="Roommate name"
                value={r.name}
                maxLength={40}
                onChange={(e) => update(r._id, { name: e.target.value })}
              />

              <div className="days">
                <label>
                  <span className="sr">Days stayed</span>
                  <input
                    type="number"
                    min="0"
                    max={totalDays}
                    className="mono"
                    value={r.daysStayed}
                    onChange={(e) => update(r._id, { daysStayed: clampDays(e.target.value) })}
                  />
                </label>
                <span className="of">of {totalDays} days</span>
                <input
                  type="range"
                  min="0"
                  max={totalDays}
                  value={Number(r.daysStayed) || 0}
                  aria-label={`Days stayed by ${r.name}`}
                  onChange={(e) => update(r._id, { daysStayed: Number(e.target.value) })}
                />
              </div>

              {submeter && (
                <div className="meter">
                  <label>
                    <span>Previous</span>
                    <input type="number" min="0" step="any" className="mono" value={r.meterPrev === 0 ? '' : r.meterPrev} placeholder="0" onChange={(e) => update(r._id, { meterPrev: e.target.value })} />
                  </label>
                  <label>
                    <span>Current</span>
                    <input type="number" min="0" step="any" className="mono" value={r.meterCurr === 0 ? '' : r.meterCurr} placeholder="0" onChange={(e) => update(r._id, { meterCurr: e.target.value })} />
                  </label>
                  <span className={backwards ? 'units bad' : 'units'}>
                    {backwards ? 'Check readings' : `${+units.toFixed(2)} units`}
                  </span>
                </div>
              )}

              <button type="button" className="icon-btn" aria-label={`Remove ${r.name}`} title="Remove" onClick={() => remove(r)}>
                ×
              </button>
            </li>
          );
        })}
      </ul>

      <form className="add-person" onSubmit={add}>
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Add a roommate" maxLength={40} aria-label="New roommate name" />
        <button className="btn">Add</button>
      </form>
    </section>
  );
}
