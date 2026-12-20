import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api } from '../api.js';
import { currentMonth, getRecent } from '../format.js';

export default function Home() {
  const navigate = useNavigate();
  const [name, setName] = useState('');
  const [month, setMonth] = useState(currentMonth());
  const [people, setPeople] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [code, setCode] = useState('');
  const recent = getRecent();

  async function create(e) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const roommates = people.split(',').map((s) => s.trim()).filter(Boolean);
      const { roomCode } = await api.createRoom({ name, month, roommates });
      navigate(`/room/${roomCode}`);
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  }

  function join(e) {
    e.preventDefault();
    const c = code.trim().toUpperCase();
    if (c) navigate(`/room/${c}`);
  }

  return (
    <div className="home">
      <section className="intro">
        <h1>Split the flat's bills by who was actually there.</h1>
        <p className="lede">
          Open a room, add the month's rent and utilities, and share the link. Everyone sees their own share and marks it paid.
        </p>
        <ol className="steps">
          <li>
            <b>Days stayed</b> sets each share, so a mid-month move-in pays for the days they were there.
          </li>
          <li>
            <b>Sub-meters</b> (optional) charge each person for their own units. The rest of the bill is split by days.
          </li>
          <li>
            <b>Paid or pending</b> is tracked per person, with an optional UPI reference.
          </li>
        </ol>
      </section>

      <section className="start">
        <form className="panel" onSubmit={create}>
          <h2>New bill room</h2>
          <label className="field">
            <span>Room name</span>
            <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Flat 402" maxLength={60} required />
          </label>
          <label className="field">
            <span>Month</span>
            <input type="month" value={month} onChange={(e) => setMonth(e.target.value)} required />
          </label>
          <label className="field">
            <span>
              Roommates <em>optional, comma separated</em>
            </span>
            <input value={people} onChange={(e) => setPeople(e.target.value)} placeholder="Aarav, Meera, Kabir" />
          </label>
          {error && <p className="error" role="alert">{error}</p>}
          <button className="btn primary" disabled={busy}>{busy ? 'Creating…' : 'Create room'}</button>
        </form>

        <form className="join" onSubmit={join}>
          <label className="field">
            <span>Have a code?</span>
            <div className="inline">
              <input
                value={code}
                onChange={(e) => setCode(e.target.value)}
                placeholder="ABC123"
                maxLength={12}
                className="mono"
                aria-label="Room code"
              />
              <button className="btn">Open</button>
            </div>
          </label>
        </form>

        {recent.length > 0 && (
          <div className="recent">
            <h3>On this device</h3>
            <ul>
              {recent.map((r) => (
                <li key={r.code}>
                  <Link to={`/room/${r.code}`}>{r.name}</Link>
                  <span className="mono muted">{r.code}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>
    </div>
  );
}
