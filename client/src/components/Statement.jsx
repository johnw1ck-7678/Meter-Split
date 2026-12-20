import { useState } from 'react';
import { copyText, money, monthLabel } from '../format.js';

function Parts({ s }) {
  const parts = [
    ['Rent', s.rent],
    ['Electricity', s.electricity],
    ['Gas', s.gas],
    ['Wi-Fi', s.wifi],
  ].filter(([, v]) => v > 0);
  if (!parts.length) return null;
  return (
    <p className="parts">
      {parts.map(([label, v], i) => (
        <span key={label}>
          {i > 0 && ' · '}
          {label} {money(v)}
          {label === 'Electricity' && s.electricityOwn > 0 && ` (own ${+s.units.toFixed(2)} units ${money(s.electricityOwn)})`}
        </span>
      ))}
    </p>
  );
}

export default function Statement({ room, bill, computed, onPay }) {
  const [copied, setCopied] = useState(false);
  const roommate = (id) => bill.roommates.find((r) => r._id === id);
  const paidOf = (id) => roommate(id)?.status === 'Paid';

  const { shares, totals, warnings } = computed;
  const collected = shares.filter((s) => paidOf(s.roommateId)).reduce((a, s) => a + s.total, 0);
  const pct = totals.grand > 0 ? Math.min(100, (collected / totals.grand) * 100) : 0;

  async function copySummary() {
    const lines = [
      `${room.name}, ${monthLabel(bill.month)}`,
      ...shares.map((s) => `${s.name}: ${money(s.total)} (${paidOf(s.roommateId) ? 'paid' : 'pending'})`),
      `Total: ${money(totals.grand)}`,
      '',
      window.location.href,
    ];
    if (await copyText(lines.join('\n'))) {
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    }
  }

  return (
    <aside className="statement" aria-label="Statement">
      <header>
        <p className="eyebrow">Statement</p>
        <h2>{monthLabel(bill.month)}</h2>
      </header>

      {warnings.length > 0 && (
        <ul className="warnings">
          {warnings.map((w) => (
            <li key={w}>{w}</li>
          ))}
        </ul>
      )}

      <div className="progress" role="img" aria-label={`${money(collected)} of ${money(totals.grand)} collected`}>
        <div className="bar"><i style={{ width: `${pct}%` }} /></div>
        <p>
          <b className="mono">{money(collected)}</b> of <span className="mono">{money(totals.grand)}</span> collected
        </p>
      </div>

      <ul className="shares">
        {shares.map((s) => {
          const r = roommate(s.roommateId);
          const paid = r?.status === 'Paid';
          return (
            <li key={s.roommateId} className={paid ? 'share paid' : 'share'}>
              <div className="share-top">
                <div>
                  <strong>{s.name}</strong>
                  <span className="muted"> {s.days} of {computed.totalDays} days</span>
                </div>
                <div className="amount mono">{money(s.total)}</div>
              </div>
              <Parts s={s} />
              <div className="pay">
                <div className="segmented small" role="radiogroup" aria-label={`Payment status for ${s.name}`}>
                  <button type="button" role="radio" aria-checked={!paid} className={!paid ? 'on' : ''} onClick={() => paid && onPay(s.roommateId, 'Pending')}>
                    Pending
                  </button>
                  <button type="button" role="radio" aria-checked={paid} className={paid ? 'on paid' : ''} onClick={() => !paid && onPay(s.roommateId, 'Paid', r?.upiRef || '')}>
                    Paid
                  </button>
                </div>
                {paid && (
                  <input
                    key={`${s.roommateId}-${r.upiRef}`}
                    className="upi mono"
                    defaultValue={r.upiRef}
                    placeholder="UPI ref (optional)"
                    maxLength={40}
                    aria-label={`UPI reference for ${s.name}`}
                    onBlur={(e) => e.target.value.trim() !== r.upiRef && onPay(s.roommateId, 'Paid', e.target.value.trim())}
                    onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
                  />
                )}
              </div>
            </li>
          );
        })}
      </ul>

      {shares.length === 0 && <p className="muted">Add roommates to see the split.</p>}

      <dl className="totals">
        <div><dt>Rent</dt><dd className="mono">{money(totals.rent)}</dd></div>
        <div><dt>Electricity</dt><dd className="mono">{money(totals.electricity)}</dd></div>
        <div><dt>Gas</dt><dd className="mono">{money(totals.gas)}</dd></div>
        <div><dt>Wi-Fi</dt><dd className="mono">{money(totals.wifi)}</dd></div>
        <div className="grand"><dt>Total</dt><dd className="mono">{money(totals.grand)}</dd></div>
      </dl>

      <button className="btn full" onClick={copySummary} disabled={!shares.length}>
        {copied ? 'Copied' : 'Copy summary for the group chat'}
      </button>
    </aside>
  );
}
