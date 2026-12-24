// ?data= 는 같은 사이트 안의 상대 경로만 받는다 (다른 사이트 데이터를 끌어와 화면에 넣지 못하게).
export function dataBase(search) {
  const raw = new URLSearchParams(search).get('data');
  if (!raw) return 'data';
  const path = raw.replace(/\/+$/, '');
  if (!/^[A-Za-z0-9_-]+(\/[A-Za-z0-9_-]+)*$/.test(path)) return 'data';
  return path;
}
