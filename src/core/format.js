/** Shared German number and date texts. Pure functions without DOM access. */
export const number = (value, digits = 1) => Number(value).toLocaleString('de-DE', { maximumFractionDigits:digits });
export const signed = (value, digits = 2) => `${value > 0 ? '+' : value < 0 ? '−' : '±'}${number(Math.abs(value), digits)}`;
export const date = value => `${value.slice(8,10)}.${value.slice(5,7)}.${value.slice(0,4)}`;
export const shortDate = value => `${value.slice(8,10)}.${value.slice(5,7)}.`;
export const count = (value, one, many) => `${number(value)} ${value === 1 ? one : many}`;
