export function filterReports(reports, industryId) {
  if (industryId === 'all') return reports;
  return reports.filter((r) => (r.industries ?? []).includes(industryId));
}

const newestFirst = (a, b) =>
  b.collected.localeCompare(a.collected) || b.published.localeCompare(a.published);

export function itemsForIndustry(items, industryId) {
  return items.filter((it) => it.industries.includes(industryId)).sort(newestFirst);
}

export function itemsForBot(items, botId, limit = 20) {
  return items.filter((it) => it.bot === botId).sort(newestFirst).slice(0, limit);
}

export function allIdeas(reports) {
  return [...reports]
    .sort((a, b) => b.date.localeCompare(a.date))
    .flatMap((r) => (r.ideas ?? []).map((idea) => ({ idea, reportId: r.id, date: r.date })));
}
