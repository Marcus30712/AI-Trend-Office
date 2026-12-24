// 주소(#/...) 읽기. DOM 없음.
function decode(part) {
  try { return decodeURIComponent(part ?? ''); } catch { return ''; }
}

export function parseHash(hash) {
  const [, section = '', key, sub] = (String(hash ?? '').replace(/^#/, '') || '/').split('/');
  return { section, key: decode(key), sub: decode(sub) };
}

// 사용자가 글을 쓰고 있을 수 있는 화면: 설정과 카드 만들기
export function isEditing({ section, key, sub }) {
  return section === 'settings' || (section === 'ideas' && key === 'card' && Boolean(sub));
}
