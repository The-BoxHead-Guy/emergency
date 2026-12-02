/** `"7.00"` becomes `$7`; `"0.07"` becomes `$0.07`. */
export function formatPriceLabel(value: string): string {
  const trimmed = value.trim();

  if (trimmed === '') {
    return '';
  }

  const numeric = Number(trimmed);

  return Number.isFinite(numeric) ? `$${numeric}` : `$${trimmed}`;
}

/** Formats a BFF VES amount with the locale's grouping and decimals. */
export function formatVesAmount(value: string, locale = 'es'): string {
  const trimmed = value.trim();

  if (trimmed === '') {
    return '';
  }

  const numeric = Number(trimmed);

  if (!Number.isFinite(numeric)) {
    return trimmed;
  }

  const formatLocale = locale === 'es' ? 'es-VE' : locale;
  const formatted = new Intl.NumberFormat(formatLocale, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(numeric);

  return `Bs. ${formatted}`;
}

/** Formats the BFF exchange rate without converting it. */
export function formatRateLabel(value: string, locale = 'es'): string {
  const trimmed = value.trim();

  if (trimmed === '') {
    return '';
  }

  const numeric = Number(trimmed);

  if (!Number.isFinite(numeric)) {
    return trimmed;
  }

  return new Intl.NumberFormat(locale, {
    minimumFractionDigits: 0,
    maximumFractionDigits: 4,
  }).format(numeric);
}

const SPANISH_MONTHS = [
  'Enero',
  'Febrero',
  'Marzo',
  'Abril',
  'Mayo',
  'Junio',
  'Julio',
  'Agosto',
  'Septiembre',
  'Octubre',
  'Noviembre',
  'Diciembre',
] as const;

/** Formats the BFF quote timestamp in Venezuela local time. */
export function formatQuotedAt(value: string | null): string {
  if (value === null) {
    return '';
  }

  const parsed = Date.parse(value);

  if (Number.isNaN(parsed)) {
    return '';
  }

  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'America/Caracas',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(new Date(parsed));
  const part = (type: Intl.DateTimeFormatPartTypes): string =>
    parts.find((entry) => entry.type === type)?.value ?? '';
  const month = SPANISH_MONTHS[Number(part('month')) - 1] ?? part('month');
  const hour24 = Number(part('hour'));
  const period = hour24 >= 12 ? 'PM' : 'AM';
  const hour12 = hour24 % 12 === 0 ? 12 : hour24 % 12;

  return `${month} ${part('day')}, ${part('year')} ${String(hour12).padStart(
    2,
    '0',
  )}:${part('minute')}${period}`;
}
