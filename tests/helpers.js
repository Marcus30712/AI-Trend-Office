import { readFileSync } from 'node:fs';

export const config = JSON.parse(readFileSync(new URL('../config/office.json', import.meta.url), 'utf8'));
export const TOPICS = ['models', 'research', 'tools', 'business', 'policy'];

export function item(overrides = {}) {
  return {
    id: '2026-12-02-models-01',
    title: '예시 회사, 새 모델 공개',
    summary: '예시 회사가 새 모델을 내놓았다. 앞선 모델보다 값이 낮다.',
    source: 'Example News',
    url: 'https://example.com/a',
    published: '2026-12-01',
    bot: 'models',
    industries: ['models'],
    collected: '2026-12-02',
    ...overrides,
  };
}

export function briefing(overrides = {}) {
  return {
    id: '2026-12-02-briefing',
    type: 'briefing',
    date: '2026-12-02',
    createdAt: '2026-12-02T08:30:00+09:00',
    headline: '한 줄',
    pmNote: '사장님, 좋은 아침이에요! 오늘 소식을 정리해 드릴게요.',
    itemIds: [],
    trends: [],
    ideas: [{ title: '아이디어', description: '설명', itemIds: [] }],
    industrySummary: {},
    ...overrides,
  };
}

export function weekly(overrides = {}) {
  return briefing({
    id: '2026-12-05-weekly',
    type: 'weekly',
    date: '2026-12-05',
    createdAt: '2026-12-05T09:16:00+09:00',
    trends: [{ tag: 'AI-소형화', title: '흐름', body: '설명', itemIds: [] }],
    ideas: [
      { title: '아이디어 A', description: '설명', itemIds: [] },
      { title: '아이디어 B', description: '설명', itemIds: [] },
    ],
    industrySummary: { models: '요약' },
    ...overrides,
  });
}

// 다섯 분야를 돌아가며 n건 (15건까지는 분야마다 3건 이하)
export function itemsMap(n) {
  const list = Array.from({ length: n }, (_, i) => {
    const bot = TOPICS[i % TOPICS.length];
    return item({ id: `2026-12-02-${bot}-${String(i + 1).padStart(2, '0')}`, bot, industries: [bot], url: `https://example.com/${i}` });
  });
  return { ids: list.map((x) => x.id), map: new Map(list.map((x) => [x.id, x])) };
}

// 시험용 영어: 한글 문장을 값이 같은 숫자를 지킨 영어 자리글로 바꾼다 (2억 → 200 million)
export function fakeEnglish(text) {
  const values = text.replace(/(\d[\d,.]*)억/g, (_, n) => `${Number(n.replace(/,/g, '')) * 100} million `);
  return `English ${(values.match(/\d[\d,.]*(?: million)?/g) ?? []).join(' ')}`.trim();
}
