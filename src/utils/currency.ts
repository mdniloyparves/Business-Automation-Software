import type { CurrencyCode } from '../types';

export interface CurrencyConfig {
  code: CurrencyCode;
  name: string;
  symbol: string;
  /** Exchange rate relative to 1 USD base unit */
  rateFromUsd: number;
  label: string;
}

export const CURRENCY_OPTIONS: CurrencyConfig[] = [
  {
    code: 'USD',
    name: 'US Dollar',
    symbol: '$',
    rateFromUsd: 1,
    label: 'USD ($) — US Dollar',
  },
  {
    code: 'EUR',
    name: 'Euro',
    symbol: '€',
    rateFromUsd: 0.92,
    label: 'EUR (€) — Euro',
  },
  {
    code: 'GBP',
    name: 'British Pound',
    symbol: '£',
    rateFromUsd: 0.79,
    label: 'GBP (£) — British Pound',
  },
  {
    code: 'CAD',
    name: 'Canadian Dollar',
    symbol: 'CA$',
    rateFromUsd: 1.36,
    label: 'CAD (CA$) — Canadian Dollar',
  },
];

export const CURRENCY_MAP: Record<CurrencyCode, CurrencyConfig> = {
  USD: CURRENCY_OPTIONS[0],
  EUR: CURRENCY_OPTIONS[1],
  GBP: CURRENCY_OPTIONS[2],
  CAD: CURRENCY_OPTIONS[3],
};

export const DEFAULT_CURRENCY: CurrencyCode = 'USD';

let activeCurrency: CurrencyCode = DEFAULT_CURRENCY;

export function isSupportedCurrency(value: unknown): value is CurrencyCode {
  return value === 'USD' || value === 'EUR' || value === 'GBP' || value === 'CAD';
}

export function getActiveCurrency(): CurrencyCode {
  return activeCurrency;
}

export function setActiveCurrency(code: CurrencyCode): void {
  activeCurrency = isSupportedCurrency(code) ? code : DEFAULT_CURRENCY;
}

export function getCurrencyConfig(code: CurrencyCode = activeCurrency): CurrencyConfig {
  return CURRENCY_MAP[code] ?? CURRENCY_MAP[DEFAULT_CURRENCY];
}

/** Convert a stored USD base amount into the selected currency. */
export function convertFromUsd(usdAmount: number, code: CurrencyCode = activeCurrency): number {
  const num = Number.isFinite(usdAmount) ? usdAmount : 0;
  const cfg = getCurrencyConfig(code);
  return num * cfg.rateFromUsd;
}

/** Convert a user-entered amount from the selected currency back to USD base storage. */
export function convertToUsd(localAmount: number, code: CurrencyCode = activeCurrency): number {
  const num = Number.isFinite(localAmount) ? localAmount : 0;
  const cfg = getCurrencyConfig(code);
  return num / cfg.rateFromUsd;
}

/** Round converted amount cleanly for editable numeric inputs. */
export function roundCurrencyInput(value: number, decimals = 2): number {
  if (!Number.isFinite(value)) return 0;
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
}

/**
 * Format a stored USD base amount dynamically into the active (or specified) currency.
 */
export function formatCurrency(usdAmount: number, code: CurrencyCode = activeCurrency): string {
  const converted = convertFromUsd(usdAmount, code);
  const cfg = getCurrencyConfig(code);
  const hasDecimals = Math.abs(converted % 1) > 0.004;
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: cfg.code,
    minimumFractionDigits: hasDecimals ? 2 : 0,
    maximumFractionDigits: hasDecimals ? 2 : 0,
  }).format(converted);
}

/** Format a compact axis tick label from a USD base amount (e.g. $5k, €4.6k, CA$6.8k). */
export function formatCompactCurrency(
  usdAmount: number,
  code: CurrencyCode = activeCurrency
): string {
  const converted = convertFromUsd(usdAmount, code);
  const cfg = getCurrencyConfig(code);
  const abs = Math.abs(converted);
  const sign = converted < 0 ? '-' : '';
  if (abs >= 1000) {
    const k = Math.round(abs / 100) / 10;
    const label = Number.isInteger(k) ? String(k) : k.toFixed(1);
    return `${sign}${cfg.symbol}${label}k`;
  }
  return `${sign}${cfg.symbol}${Math.round(abs)}`;
}
