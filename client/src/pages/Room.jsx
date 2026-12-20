import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api } from '../api.js';
import { copyText, currentMonth, nextMonth, remember, shortMonth } from '../format.js';
import Charges from '../components/Charges.jsx';
import Roster from '../components/Roster.jsx';
import Statement from '../components/Statement.jsx';

const SAVE_TEXT = {
  idle: '',
  dirty: 'Unsaved changes…',
  saving: 'Saving…',
  saved: 'All changes saved',
  error: 'Could not save',
};

export default function Room() {
  const { code } = useParams();
  const [room, setRoom] = useState(null);
  const [bills, setBills] = useState([]);
  const [activeId, setActiveId] = useState(null);
  const [bill, setBill] = useState(null);
  const [computed, setComputed] = useState(null);
  const [save, setSave] = useState('idle');
  const [loadError, setLoadError] = useState('');
  const [notice, setNotice] = useState('');
  const [copied, setCopied] = useState(false);

  const [adding, setAdding] = useState(false);
  const [newMonthValue, setNewMonthValue] = useState(currentMonth());
  const [addError, setAddError] = useState('');

  const dirty = useRef(false); // local edits not yet sent
  const inflight = useRef(false); // a save request is running
  const seq = useRef(0); // ignore out-of-order save responses

  // Load the room and its list of bills
  useEffect(() => {
    let off = false;
    setRoom(null);
    setLoadError('');
    api
      .getRoom(code)
      .then((d) => {
        if (off) return;
        setRoom(d.room);
        setBills(d.bills);
        setActiveId(d.bills[0]?._id ?? null);
        remember(d.room.roomCode, d.room.name);
      })
      .catch((e) => !off && setLoadError(e.message));
    return () => {
      off = true;
    };
  }, [code]);

  // Load the selected bill
  useEffect(() => {
    if (!activeId) return;
    let off = false;
    dirty.current = false;
    setBill(null);
    setSave('idle');
    api
      .getBill(code, activeId)
      .then((d) => {
        if (off) return;
        setBill(d.bill);
        setComputed(d.computed);
      })
      .catch((e) => !off && setNotice(e.message));
    return () => {
      off = true;
    };
  }, [code, activeId]);

  // Debounced autosave. The server returns the calculated split.
  useEffect(() => {
    if (!dirty.current || !bill) return;
    const timer = setTimeout(async () => {
      const mine = ++seq.current;
      dirty.current = false;
      inflight.current = true;
      setSave('saving');
      try {
        const d = await api.saveBill(code, bill._id, bill);
        if (mine === seq.current) {
          setComputed(d.computed);
          setSave(dirty.current ? 'dirty' : 'saved');
        }
      } catch (err) {
        dirty.current = true;
        setSave('error');
        setNotice(err.message);
      } finally {
        inflight.current = false;
      }
    }, 600);
    return () => clearTimeout(timer);
  }, [bill, code]);

  // Pick up other roommates' changes (e.g. someone marking paid) every few seconds,
  // but never while this user is editing.
  useEffect(() => {
    if (!activeId) return;
    const timer = setInterval(async () => {
      if (dirty.current || inflight.current || document.hidden) return;
      if (document.activeElement?.closest?.('.workbench')) return;
      try {
        const d = await api.getBill(code, activeId);
        if (dirty.current || inflight.current) return;
        setBill(d.bill);
        setComputed(d.computed);
      } catch {
        /* next tick will try again */
      }
    }, 8000);
    return () => clearInterval(timer);
  }, [code, activeId]);

  useEffect(() => {
    if (!notice) return;
    const t = setTimeout(() => setNotice(''), 5000);
    return () => clearTimeout(t);
  }, [notice]);

  const edit = useCallback((fn) => {
    dirty.current = true;
    setSave('dirty');
    setBill((b) => fn(b));
  }, []);

  const retrySave = () => setBill((b) => ({ ...b }));

  async function setPayment(rid, status, upiRef = '') {
    const patch = (r) => (r._id === rid ? { ...r, status, upiRef } : r);
    setBill((b) => ({ ...b, roommates: b.roommates.map(patch) })); // optimistic
    try {
      const d = await api.setPayment(code, bill._id, rid, { status, upiRef });
      setComputed(d.computed);
      setBill((b) => ({
        ...b,
        roommates: b.roommates.map((r) => {
          const s = d.bill.roommates.find((x) => x._id === r._id);
          return s ? { ...r, status: s.status, upiRef: s.upiRef, paidAt: s.paidAt } : r;
        }),
      }));
    } catch (err) {
      setNotice(err.message);
      const d = await api.getBill(code, bill._id).catch(() => null);
      if (d) setBill(d.bill);
    }
  }

  function openAdd() {
    setNewMonthValue(bills[0] ? nextMonth(bills[0].month) : currentMonth());
    setAddError('');
    setAdding(true);
  }

  async function addBill(e) {
    e.preventDefault();
    try {
      const d = await api.addBill(code, { month: newMonthValue });
      setBills((list) =>
        [{ _id: d.bill._id, month: d.bill.month }, ...list].sort((a, b) => b.month.localeCompare(a.month))
      );
      setActiveId(d.bill._id);
      setAdding(false);
    } catch (err) {
      setAddError(err.message);
    }
  }

  async function copyLink() {
    if (await copyText(window.location.href)) {
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } else {
      setNotice('Copy failed. Copy the address from the browser bar instead.');
    }
  }

  if (loadError) {
    return (
      <div className="empty">
        <h1>Couldn't open that room</h1>
        <p>{loadError}</p>
        <Link to="/">Back to start</Link>
      </div>
    );
  }
  if (!room) return <p className="muted">Loading room…</p>;

  return (
    <div className="room">
      <section className="room-head">
        <div>
          <p className="eyebrow">Bill room</p>
          <h1>{room.name}</h1>
        </div>
        <div className="share">
          <span className="code mono" title="Room code">{room.roomCode}</span>
          <button className="btn" onClick={copyLink}>{copied ? 'Link copied' : 'Copy link'}</button>
        </div>
      </section>

      <nav className="months" aria-label="Billing months">
        <ul>
          {bills.map((b) => (
            <li key={b._id}>
              <button
                className={b._id === activeId ? 'tab on' : 'tab'}
                aria-current={b._id === activeId ? 'true' : undefined}
                onClick={() => setActiveId(b._id)}
              >
                {shortMonth(b.month)}
              </button>
            </li>
          ))}
          <li>
            {adding ? (
              <form className="add-month" onSubmit={addBill}>
                <input type="month" value={newMonthValue} onChange={(e) => setNewMonthValue(e.target.value)} required aria-label="New month" />
                <button className="btn small primary">Add</button>
                <button type="button" className="btn small quiet" onClick={() => setAdding(false)}>Cancel</button>
                {addError && <span className="error">{addError}</span>}
              </form>
            ) : (
              <button className="tab add" onClick={openAdd}>+ New month</button>
            )}
          </li>
        </ul>
        <span className={`save-state ${save}`} aria-live="polite">
          {SAVE_TEXT[save]}
          {save === 'error' && <button className="link" onClick={retrySave}>Retry</button>}
        </span>
      </nav>

      {notice && <p className="notice" role="status">{notice}</p>}

      {!bill ? (
        <p className="muted">Loading bill…</p>
      ) : (
        <div className="layout">
          <div className="workbench">
            <Charges bill={bill} edit={edit} />
            <Roster bill={bill} edit={edit} totalDays={computed.totalDays} />
          </div>
          <Statement room={room} bill={bill} computed={computed} onPay={setPayment} />
        </div>
      )}
    </div>
  );
}
