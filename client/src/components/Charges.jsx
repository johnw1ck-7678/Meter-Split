const show = (v) => (v === 0 || v == null ? '' : v);

function Amount({ label, value, onChange, prefix = '₹', suffix }) {
  return (
    <label className="field amount">
      <span>{label}</span>
      <div className="affix">
        {prefix && <i>{prefix}</i>}
        <input
          type="number"
          inputMode="decimal"
          min="0"
          step="any"
          placeholder="0"
          value={show(value)}
          onChange={onChange}
          className="mono"
        />
        {suffix && <i>{suffix}</i>}
      </div>
    </label>
  );
}

const HINTS = {
  equal: 'Everyone pays the same rate per day stayed.',
  submeter:
    "Each person pays for their own sub-meter units at the main meter's rate. Whatever is left (hallway, shared appliances) is split by days stayed.",
};

export default function Charges({ bill, edit }) {
  const field = (key) => (e) => edit((b) => ({ ...b, [key]: e.target.value }));
  const elec = (key) => (e) => edit((b) => ({ ...b, electricity: { ...b.electricity, [key]: e.target.value } }));
  const mode = bill.electricity.mode;
  const setMode = (m) => edit((b) => ({ ...b, electricity: { ...b.electricity, mode: m } }));

  return (
    <section className="panel">
      <h2>Charges</h2>
      <div className="grid3">
        <Amount label="Rent" value={bill.rent} onChange={field('rent')} />
        <Amount label="Gas" value={bill.gas} onChange={field('gas')} />
        <Amount label="Wi-Fi" value={bill.wifi} onChange={field('wifi')} />
      </div>

      <fieldset className="electric">
        <legend>Electricity</legend>
        <div className="segmented" role="radiogroup" aria-label="Electricity split method">
          <button type="button" role="radio" aria-checked={mode === 'equal'} className={mode === 'equal' ? 'on' : ''} onClick={() => setMode('equal')}>
            Equal split
          </button>
          <button type="button" role="radio" aria-checked={mode === 'submeter'} className={mode === 'submeter' ? 'on' : ''} onClick={() => setMode('submeter')}>
            Sub-meter readings
          </button>
        </div>
        <div className="grid3">
          <Amount label="Total bill" value={bill.electricity.total} onChange={elec('total')} />
          {mode === 'submeter' && (
            <Amount label="Main meter units" value={bill.electricity.mainUnits} onChange={elec('mainUnits')} prefix="" suffix="units" />
          )}
        </div>
        <p className="hint">{HINTS[mode]}</p>
      </fieldset>
    </section>
  );
}
