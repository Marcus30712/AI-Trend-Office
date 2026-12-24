// 브리핑의 소식을 분야별로 묶고, 화면이 받아야 할 날짜를 고른다. DOM 없음.

// 목차에서 가장 최근 브리핑 (같은 날 주간 보고가 있어도 브리핑)
export function latestBriefing(index) {
  return (index?.reports ?? []).find((r) => r.type === 'briefing') ?? null;
}

// 다섯 분야를 늘 설정 순서로. 소식은 첫 번째 꼬리표의 분야에만 들어간다.
// missing: 이 분야 소식인데 파일을 못 받아 빠진 건수 (id 가운데 칸이 분야 이름이라 파일이 없어도 알 수 있다)
export function groupByTopic(itemIds, itemsById, config) {
  const ids = itemIds ?? [];
  const items = ids.map((id) => itemsById.get(id)).filter(Boolean);
  const lost = ids.filter((id) => !itemsById.has(id)).map((id) => /^\d{4}-\d{2}-\d{2}-(\w+)-\d+$/.exec(String(id))?.[1]);
  return config.industries.map((topic) => ({
    topic,
    items: items.filter((it) => it.industries?.[0] === topic.id),
    missing: lost.filter((t) => t === topic.id).length,
  }));
}

// 소식 id 앞의 날짜들, 새것부터 겹치지 않게
export function datesOf(ids) {
  const dates = (ids ?? []).map((id) => /^(\d{4}-\d{2}-\d{2})-/.exec(String(id))?.[1]).filter(Boolean);
  return [...new Set(dates)].sort().reverse();
}

// 보고서가 가리키는 소식 전부 (실은 소식 + 흐름과 아이디어의 근거)
export function reportRefs(report) {
  const of = (list) => (list ?? []).flatMap((x) => x?.itemIds ?? []);
  return [...new Set([...(report?.itemIds ?? []), ...of(report?.trends), ...of(report?.ideas)])];
}

// 자문이 가리키는 소식 전부. 잠긴 면접 자문(questions)도 같은 함수로 본다.
export function adviceRefs(advice) {
  const out = [];
  const walk = (v) => {
    if (Array.isArray(v)) v.forEach(walk);
    else if (v && typeof v === 'object') {
      for (const [k, x] of Object.entries(v)) {
        if (k === 'itemIds' && Array.isArray(x)) out.push(...x);
        else walk(x);
      }
    }
  };
  walk(advice);
  return [...new Set(out)];
}
