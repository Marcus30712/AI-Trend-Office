// 보고서를 문서(노션·워드 등)에 붙여 넣을 마크다운 글로 바꾼다. PM 한마디는 사장님께 하는 말이라 넣지 않는다.
import { reportKind, industryName } from './views.js';
import { DETAIL } from './copy.js';
import { groupByTopic, reportRefs } from '../lib/today.js';

const oneLine = (s) => String(s ?? '').replace(/\s*\n\s*/g, ' ').trim();
const linkText = (s) => oneLine(s).replace(/([\\[\]])/g, '\\$1');
const URL_ESC = { '(': '%28', ')': '%29', '<': '%3C', '>': '%3E', ' ': '%20' };
const linkUrl = (u) => String(u ?? '').replace(/\s/g, ' ').replace(/[()<> ]/g, (c) => URL_ESC[c]);

function list(title, entries) {
  return entries.length ? [`## ${title}`, '', ...entries, ''] : [];
}

export function reportMarkdown(report, itemsById, config) {
  const out = [`# ${reportKind(report)} — ${oneLine(report.headline)}`, '', DETAIL.md.date(report.date), ''];

  if (report.type === 'weekly' && report.trends.length) {
    out.push(`## ${DETAIL.trends}`, '', ...report.trends.map((t) => `### ${oneLine(t.title)}${t.tag ? ` (${t.tag})` : ''}\n\n${oneLine(t.body)}\n`));
  }
  const groups = groupByTopic(report.itemIds, itemsById, config).filter((g) => g.items.length);
  out.push(...list(DETAIL.items, groups.flatMap((g) => [
    `### ${oneLine(g.topic.name)}`, '', ...g.items.map((it) => `- **${oneLine(it.title)}** — ${oneLine(it.summary)}`), '',
  ])));
  out.push(...list(DETAIL.ideas, (report.ideas ?? []).map((i) => `- **${oneLine(i.title)}** — ${oneLine(i.description)}`)));
  out.push(...list(DETAIL.industrySummary, Object.entries(report.industrySummary ?? {})
    .map(([id, text]) => `- ${industryName(config, id)}: ${oneLine(text)}`)));

  const sources = reportRefs(report).map((id) => itemsById.get(id)).filter(Boolean)
    .map((it) => `- [${linkText(it.title)}](${linkUrl(it.url)}) — ${oneLine(it.source)}, ${it.published}`);
  out.push(...list(DETAIL.md.sources, sources));
  return `${out.join('\n').replace(/\n{3,}/g, '\n\n').trim()}\n`;
}
