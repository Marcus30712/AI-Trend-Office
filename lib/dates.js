const fmt = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit',
});

export function seoulDate(date) {
  return fmt.format(date);
}

function toUtc(d) {
  const [y, m, day] = d.split('-').map(Number);
  return Date.UTC(y, m - 1, day);
}

export function daysBetween(a, b) {
  return Math.round((toUtc(b) - toUtc(a)) / 86400000);
}

export function addDays(d, n) {
  return new Date(toUtc(d) + n * 86400000).toISOString().slice(0, 10);
}

export const MONTHS_EN = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

// '2026-12-09' → '12월 9일' / 'Dec 9'
export function shortDate(date, lang = 'ko') {
  const [, m, d] = String(date).split('-').map(Number);
  return lang === 'en' ? `${MONTHS_EN[m - 1].slice(0, 3)} ${d}` : `${m}월 ${d}일`;
}
