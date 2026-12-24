// 화면 언어 고르기: 주소의 ?lang= → 저장한 선택 → 휴대폰 언어 (ko로 시작하면 한국어, 아니면 영어)
export const LANGS = ['ko', 'en'];
const ok = (v) => (LANGS.includes(v) ? v : null);

export function langParam(search) {
  return ok(new URLSearchParams(search ?? '').get('lang'));
}

export function pickLang({ param = null, saved = null, navLang = '' } = {}) {
  return ok(param) ?? ok(saved) ?? (/^ko\b/i.test(String(navLang ?? '')) ? 'ko' : 'en');
}
