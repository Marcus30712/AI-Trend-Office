// 오프라인 저장본 정리: 데이터가 있는 최근 30개 날짜만 남긴다 (오늘부터 센 30일이 아님).
// 저장 이름은 모두 aito- 로 시작한다. 같은 주소(marcus30712.github.io)를 쓰는 다른 사이트와 섞이지 않게.
export const KEEP_DATES = 30;

export function dataKeepList(index) {
  const keep = ['data/index.json'];
  if (!index) return keep;
  const itemDates = (index.itemFiles ?? []).map((f) => f.replace(/\.json$/, ''));
  const reportDates = (index.reports ?? []).map((r) => r.date);
  const recent = new Set([...new Set([...itemDates, ...reportDates])].sort().reverse().slice(0, KEEP_DATES));
  for (const d of itemDates) if (recent.has(d)) keep.push(`data/items/${d}.json`);
  for (const r of index.reports ?? []) if (recent.has(r.date)) keep.push(`data/reports/${r.id}.json`);
  // 잠긴 면접 자문은 주인만 열 수 있어 모든 방문자 휴대폰에 미리 받아 두지 않는다 (주인 휴대폰이 받은 것은 아래에서 지우지 않는다)
  for (const f of index.adviceFiles ?? []) keep.push(`data/advice/${f}`);
  // 남기는 원본의 영어 덧씌우기도 함께 (data/en/<같은 경로>)
  const en = new Set(index.en ?? []);
  return [...keep, ...keep.map((p) => p.slice('data/'.length)).filter((p) => en.has(p)).map((p) => `data/en/${p}`)];
}

// 저장본에서 지울 것인지: 사이트의 data/ 아래 파일이면서 남길 목록에 없을 때만 (화면 파일·확인용 데이터는 건드리지 않음)
export function shouldPrune(url, keep) {
  const path = new URL(url, 'https://x/').pathname;
  if (path.includes('/tests/')) return false;
  const at = path.lastIndexOf('/data/');
  if (at < 0 || path.startsWith('/data/interview/', at)) return false;
  return !keep.has(path.slice(at + 1));
}

// 화면 파일 저장본 이름 (데이터 저장본 aito-data 는 제외)
export function precacheKey(keys) {
  return keys.find((k) => k.startsWith('aito-') && k !== 'aito-data') ?? null;
}
