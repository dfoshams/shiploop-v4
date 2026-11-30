const inr = new Intl.NumberFormat('en-IN');

/** Rupees as ₹ Cr (≥ ₹1 crore) or ₹ lakh. */
export function money(rupees: number) {
  const a = Math.abs(rupees);
  const sign = rupees < 0 ? '−' : '';
  if (a >= 1e7) return `${sign}₹${(a / 1e7).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} Cr`;
  return `${sign}₹${(a / 1e5).toLocaleString('en-IN', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} lakh`;
}
export function moneySigned(rupees: number) {
  if (Math.abs(rupees) < 1) return '₹0';
  return `${rupees > 0 ? '+' : '−'}${money(Math.abs(rupees))}`;
}
export const n0 = (v: number) => inr.format(Math.round(v));
export const signed = (v: number, unit = '') => `${v > 0 ? '+' : v < 0 ? '−' : '±'}${inr.format(Math.round(Math.abs(v)))}${unit}`;
export const days1 = (v: number) => `${v.toFixed(1)} d`;
