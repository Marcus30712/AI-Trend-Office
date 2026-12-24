// 영어 덧씌우기(overlay). 영어 파일은 원본과 같은 모양의 JSON이고, 원본에서 한글이 든 문자열 자리만 영어로 채운다.
// 숫자·링크·꼬리표 같은 나머지 값은 언제나 원본을 쓴다.
const HANGUL = /[ㄱ-ㆎ가-힣]/;

export function hasHangul(s) {
  return typeof s === 'string' && HANGUL.test(s);
}

const isObj = (v) => v !== null && typeof v === 'object';
const join = (path, key) => (typeof key === 'number' ? `${path}[${key}]` : path ? `${path}.${key}` : key);

// 목록 짝짓기: 양쪽 칸에 id가 있으면 id로, 아니면 같은 길이일 때만 순서대로 (길이가 다르면 원본이 바뀐 것이라 쓰지 않음)
const hasId = (x) => isObj(x) && !Array.isArray(x) && typeof x.id === 'string';
function pair(source, en) {
  if (!Array.isArray(en)) return source.map(() => undefined);
  if (en.some(hasId) && source.some(hasId)) {
    const byId = new Map(en.filter(hasId).map((e) => [e.id, e]));
    return source.map((s) => (hasId(s) ? byId.get(s.id) : undefined));
  }
  return en.length === source.length ? en : source.map(() => undefined);
}
const child = (en, k) => (isObj(en) && !Array.isArray(en) ? en[k] : undefined);

export function overlay(source, en) {
  // 숫자가 어긋나거나 한글이 남은 영어는 믿지 않고 원본을 보인다 (원본이 바뀐 뒤의 묵은 번역 대비)
  if (typeof source === 'string') return hasHangul(source) && typeof en === 'string' && !hasHangul(en) && sameNumbers(source, en) ? en : source;
  if (Array.isArray(source)) { const p = pair(source, en); return source.map((v, i) => overlay(v, p[i])); }
  if (isObj(source)) {
    const out = {};
    for (const [k, v] of Object.entries(source)) out[k] = overlay(v, child(en, k));
    return out;
  }
  return source;
}

// 원본에서 한글 문자열인데 영어가 없는 자리
export function missingPaths(source, en, path = '', out = []) {
  if (typeof source === 'string') {
    if (hasHangul(source) && typeof en !== 'string') out.push(path);
  } else if (Array.isArray(source)) {
    const p = pair(source, en);
    source.forEach((v, i) => missingPaths(v, p[i], join(path, i), out));
  } else if (isObj(source)) {
    for (const [k, v] of Object.entries(source)) missingPaths(v, child(en, k), join(path, k), out);
  }
  return out;
}

// ---- 숫자 맞춰 보기 ----
// 원문(한국어)의 숫자 하나하나가 영어에도 같은 값으로 있어야 한다. 만·억·천·조는 값으로 바꿔 비교하고,
// 1억 6,700만처럼 이어진 단위는 합친다. 날짜의 달은 영어 달 이름도 인정한다.
const KO_UNIT = { 천: 1e3, 만: 1e4, 억: 1e8, 조: 1e12, 백만: 1e6, 천만: 1e7, 십억: 1e9, 백억: 1e10, 천억: 1e11 };
const KU = '천억|백억|십억|천만|백만|조|억|만|천';
const EN_UNIT = { thousand: 1e3, k: 1e3, million: 1e6, m: 1e6, mn: 1e6, billion: 1e9, bn: 1e9, b: 1e9, trillion: 1e12, tn: 1e12 };
const MONTH_RE = /\b(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\b/gi;
const MONTH_KEYS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const NUM = String.raw`\d[\d,]*(?:\.\d+)?`;
const num = (s) => Number(s.replace(/,/g, ''));
const close = (a, b) => Math.abs(a - b) <= Math.max(1e-9, Math.abs(a) * 1e-9);

function koNumbers(s) {
  const out = [];
  let rest = String(s).replace(/(\d{4})-(\d{1,2})-(\d{1,2})/g, (_, y, m, d) => {
    out.push({ n: num(y) }, { n: num(m), month: true }, { n: num(d) });
    return ' ';
  });
  // 제50조: 법 조항 번호 (조 = 兆가 아님)
  rest = rest.replace(/제\s*(\d+)\s*조/g, (_, n) => { out.push({ n: num(n) }); return ' '; });
  // 4~6월: 범위 앞쪽 수도 달
  rest = rest.replace(/(\d{1,2})\s*[~-]\s*(\d{1,2})\s*월/g, (_, a, b) => {
    out.push({ n: num(a), month: true }, { n: num(b), month: true });
    return ' ';
  });
  rest = rest.replace(new RegExp(String.raw`(${NUM})\s*(${KU})(?:\s*(${NUM})\s*(${KU}))?(?:\s*(${NUM})\s*(${KU}))?(?:\s*(\d{1,3}(?:,\d{3})+|\d{4}|(?<=[만억천조])\d{1,3})(?![\d,.]|\s*(?:${KU})))?`, 'g'), (_, a, u, b, v, c, w, d) => {
    // 81만 9,902처럼 단위 뒤에 붙은 맨숫자(네 자리 이상)도 더한다
    out.push({ n: num(a) * KO_UNIT[u] + (b ? num(b) * KO_UNIT[v] : 0) + (c ? num(c) * KO_UNIT[w] : 0) + (d ? num(d) : 0) });
    return ' ';
  });
  for (const [, n, m] of rest.matchAll(new RegExp(String.raw`(${NUM})\s*(월)?`, 'g'))) out.push({ n: num(n), month: Boolean(m) });
  return out;
}

function enValues(s) {
  const text = String(s);
  const ms = [...text.matchAll(new RegExp(String.raw`(${NUM})(?:\s*(thousand|million|billion|trillion|bn|mn|tn|k|m|b)\b)?`, 'gi'))];
  return ms.flatMap((m, i) => {
    // B2B, Q4처럼 글자에 붙은 수 뒤의 글자는 단위가 아니다
    const glued = /[A-Za-z]/.test(text[m.index - 1] ?? '') && m[2] && m[2].length <= 2 && !/\s/.test(m[0]);
    const unit = glued ? undefined : m[2];
    // 1.85-2.14 million 처럼 범위 앞쪽 수는 뒤쪽 단위를 함께 쓴다
    const next = ms[i + 1];
    // (범위 앞쪽 수는 맨숫자로도 남긴다: "in 2025 to $7.3 billion"처럼 범위가 아닐 수도 있어서)
    if (!unit && next?.[2] && /^\s*(?:-|–|~|to)\s*\$?$/i.test(text.slice(m.index + m[0].length, next.index))) return [num(m[1]), num(m[1]) * EN_UNIT[next[2].toLowerCase()]];
    return [num(m[1]) * (unit ? EN_UNIT[unit.toLowerCase()] : 1)];
  });
}

export function sameNumbers(ko, en) {
  const vals = enValues(en);
  const months = new Set([...String(en).matchAll(MONTH_RE)].map((m) => MONTH_KEYS.indexOf(m[1].slice(0, 3).toLowerCase()) + 1));
  return koNumbers(ko).every(({ n, month }) => vals.some((v) => close(v, n)) || (month && months.has(n)));
}

export function checkOverlay(source, en, { hash } = {}) {
  const errors = [];
  const walk = (s, e, path) => {
    if (typeof e === 'string') {
      if (!hasHangul(s)) errors.push(`${path}: 원본 자리에 번역할 한글 문장이 없습니다`);
      else {
        if (hasHangul(e)) errors.push(`${path}: 영어에 한글이 남아 있습니다`);
        if (!sameNumbers(s, e)) errors.push(`${path}: 숫자가 원본과 다릅니다`);
      }
    } else if (Array.isArray(e)) {
      const src = Array.isArray(s) ? s : [];
      if (e.some(hasId) && src.some(hasId)) {
        for (const x of e) {
          if (!hasId(x)) continue;
          const i = src.findIndex((y) => hasId(y) && y.id === x.id);
          if (i < 0) errors.push(`${path}[id=${x.id}]: 원본에 없는 id입니다`);
          else walk(src[i], x, join(path, i));
        }
      } else {
        if (e.length !== src.length) errors.push(`${path}: 목록 길이가 원본과 다릅니다 (${e.length} / ${src.length})`);
        e.forEach((v, i) => walk(src[i], v, join(path, i)));
      }
    } else if (isObj(e)) {
      for (const [k, v] of Object.entries(e)) {
        if (!path && k === '_source') continue;
        if (k === 'id' && isObj(s) && s.id === v) continue; // 짝을 짓는 id는 원본과 같으면 그대로 둔다
        walk(child(s, k), v, join(path, k));
      }
    }
  };
  walk(source, en, '');
  return { errors, stale: (en?._source ?? '') !== hash, missing: missingPaths(source, en) };
}

// 영어 글(링크드인 초안 등)에 쓴 숫자가 모두 원문에 있는 값인지 (만·억 바꿈 인정)
// 숫자처럼 보여도 값이 아닌 것은 뺀다: 글자에 붙은 수(Q4, B2B, GPT-4), 24/7, 1:1, 서수(1st), 2000~2099년
export function numbersFoundIn(en, ko) {
  const kv = koNumbers(ko).map((x) => x.n);
  const text = String(en)
    .replace(/\b24\/7\b|\b\d+:\d+\b/g, ' ')
    .replace(/\b\d+(?:st|nd|rd|th)\b/gi, ' ')
    .replace(/[A-Za-z]+-?\d+[A-Za-z0-9]*|\d+[A-Za-z]+\d*[A-Za-z]*(?<!(?:k|m|b|bn|mn|tn|x))\b/gi, (m) => (/^\d+(?:k|m|b|bn|mn|tn|x)$/i.test(m) ? m : ' '))
    .replace(/\b20\d\d\b/g, ' ');
  return enValues(text).every((v) => kv.some((k) => close(k, v)));
}
