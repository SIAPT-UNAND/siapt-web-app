const dateFormat = new Intl.DateTimeFormat('id-ID', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  timeZone: 'Asia/Jakarta',
});
const shortDateFormat = new Intl.DateTimeFormat('id-ID', {
  day: 'numeric',
  month: 'short',
  timeZone: 'Asia/Jakarta',
});
const timeFormat = new Intl.DateTimeFormat('id-ID', {
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
  timeZone: 'Asia/Jakarta',
});

function readDate(value) {
  if (typeof value !== 'string') return new Date(value);
  const text = value.trim();
  const legacyDate = text.match(/^(\d{2})-(\d{2})-(\d{4})$/);
  return new Date(legacyDate ? `${legacyDate[3]}-${legacyDate[2]}-${legacyDate[1]}` : text);
}

export function displayDate(value) {
  if (!value || value === '-') return '—';
  const date = readDate(value);
  return Number.isNaN(date.getTime()) ? String(value) : dateFormat.format(date);
}

export function displayDateTime(value) {
  const date = readDate(value);
  if (!value || Number.isNaN(date.getTime())) return displayDate(value);
  return `${dateFormat.format(date)}, ${timeFormat.format(date)}`;
}

export function displayDateRange(start, end) {
  const first = readDate(start);
  const last = readDate(end);
  if (Number.isNaN(first.getTime()) || Number.isNaN(last.getTime())) {
    return `${displayDate(start)}–${displayDate(end)}`;
  }
  const year = (date) => dateFormat.formatToParts(date).find((part) => part.type === 'year').value;
  const firstLabel = year(first) === year(last) ? shortDateFormat.format(first) : dateFormat.format(first);
  return `${firstLabel}–${dateFormat.format(last)}`;
}

export function displayStatus(status) {
  const text = String(status ?? '').trim().replace(/_/g, ' ').toLocaleLowerCase('id-ID');
  return text ? text[0].toLocaleUpperCase('id-ID') + text.slice(1) : '—';
}
