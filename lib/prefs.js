export const DEFAULT_CALL = '사장님';

// PM 로봇이 부를 호칭. 비면 "사장님", 끝에 "님"이 없으면 붙인다 (조사가 어색해지지 않게).
export const DEFAULT_CALL_EN = 'Boss';

export function normalizeName(raw, lang = 'ko') {
  if (lang === 'en') {
    const n = String(raw ?? '').trim().replace(/님$/, '').trim().slice(0, 20);
    return n || DEFAULT_CALL_EN;
  }
  const name = String(raw ?? '').trim().slice(0, 9);
  if (!name || name === '님') return DEFAULT_CALL;
  return name.endsWith('님') ? name : `${name}님`;
}

// PM 문장 속 "사장님"(뒤에 "들"이 오지 않는 것)만 호칭으로 바꾼다.
export function applyName(text, callName, lang = 'ko') {
  if (lang === 'en') {
    if (!callName || callName === DEFAULT_CALL_EN || callName === DEFAULT_CALL) return String(text ?? '');
    return String(text ?? '').replace(/\bBoss\b/g, () => callName);
  }
  if (!callName || callName === DEFAULT_CALL) return String(text ?? '');
  return String(text ?? '').replace(/사장님(?!들)/g, () => callName); // 함수로 넘겨 $& 같은 기호를 글자 그대로
}
