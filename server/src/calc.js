// All money is handled in paise (integers) so shares always add up to the bill.

const sum = (a) => a.reduce((x, y) => x + y, 0);
const toPaise = (n) => Math.round((Number(n) || 0) * 100);

export function daysInMonth(month) {
  const [y, m] = month.split('-').map(Number);
  return new Date(Date.UTC(y, m, 0)).getUTCDate();
}

// Split `total` paise in proportion to `weights`. The leftover paise go to the
// largest fractional remainders, so the parts always add up to `total` exactly.
export function distribute(total, weights) {
  const W = sum(weights);
  if (W <= 0 || total <= 0) return weights.map(() => 0);
  const raw = weights.map((w) => (total * w) / W);
  const parts = raw.map(Math.floor);
  let left = total - sum(parts);
  const order = raw
    .map((r, i) => ({ i, frac: r - Math.floor(r) }))
    .sort((a, b) => b.frac - a.frac || a.i - b.i);
  for (let k = 0; left > 0 && k < order.length; k++, left--) parts[order[k].i] += 1;
  return parts;
}

export function computeBill(bill) {
  const people = bill.roommates || [];
  const warnings = [];
  const totalDays = daysInMonth(bill.month);
  const days = people.map((p) => Number(p.daysStayed) || 0);
  const personDays = sum(days);

  if (!people.length) warnings.push('Add at least one roommate to see the split.');
  else if (personDays === 0) warnings.push('Nobody has any days stayed yet, so nothing can be split.');

  // Rent, gas and Wi-Fi: split by days stayed (person-days).
  const rent = distribute(toPaise(bill.rent), days);
  const gas = distribute(toPaise(bill.gas), days);
  const wifi = distribute(toPaise(bill.wifi), days);

  // Electricity
  const e = bill.electricity || {};
  const elecTotal = toPaise(e.total);
  let units = people.map(() => 0);
  let personal = people.map(() => 0);
  let ratePerUnit = null;

  if (e.mode === 'submeter') {
    people.forEach((p, i) => {
      const u = (Number(p.meterCurr) || 0) - (Number(p.meterPrev) || 0);
      if (u < 0) warnings.push(`${p.name}: current reading is lower than the previous one.`);
      units[i] = Math.max(0, u);
    });
    const used = sum(units);
    let basis = Number(e.mainUnits) || 0;
    if (used > basis) {
      if (basis > 0) warnings.push('Sub-meter units add up to more than the main meter, so the main meter figure was ignored.');
      else if (used > 0) warnings.push('Enter the main meter units so common-area usage can be shared.');
      basis = used;
    }
    if (basis > 0 && elecTotal > 0) {
      const rate = elecTotal / basis; // paise per unit
      ratePerUnit = rate / 100;
      personal = units.map((u) => Math.floor(u * rate + 1e-9));
    }
  }

  const common = Math.max(0, elecTotal - sum(personal));
  const commonShare = distribute(common, days);

  if (personDays === 0 && people.length && (elecTotal || toPaise(bill.rent) || toPaise(bill.gas) || toPaise(bill.wifi))) {
    // already warned above; amounts stay unallocated
  }

  const shares = people.map((p, i) => {
    const electricity = personal[i] + commonShare[i];
    const total = rent[i] + electricity + gas[i] + wifi[i];
    return {
      roommateId: String(p._id),
      name: p.name,
      days: days[i],
      units: units[i],
      rent: rent[i] / 100,
      electricity: electricity / 100,
      electricityOwn: personal[i] / 100,
      electricityCommon: commonShare[i] / 100,
      gas: gas[i] / 100,
      wifi: wifi[i] / 100,
      total: total / 100,
    };
  });

  const t = (key) => Math.round(sum(shares.map((s) => s[key] * 100))) / 100;
  return {
    totalDays,
    personDays,
    ratePerUnit,
    shares,
    totals: { rent: t('rent'), electricity: t('electricity'), gas: t('gas'), wifi: t('wifi'), grand: t('total') },
    warnings,
  };
}
