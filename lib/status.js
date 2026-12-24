// 설계는 24시간. 예약 실행이 몇 분 늦어도 경고가 잘못 뜨지 않게 2시간 여유를 둔다.
export const STALE_HOURS = 26;

export function isStale(lastCollectedAt, now) {
  if (!lastCollectedAt) return false;
  return now.getTime() - Date.parse(lastCollectedAt) > STALE_HOURS * 3600000;
}

export function botHasNew(botStatus, lastSeen) {
  if (!botStatus || !botStatus.lastRun || botStatus.newCount <= 0) return false;
  return !lastSeen || Date.parse(botStatus.lastRun) > Date.parse(lastSeen);
}

export function seenStamp(botStatus, now) {
  const run = botStatus?.lastRun ? Date.parse(botStatus.lastRun) : 0;
  return new Date(Math.max(run, now.getTime())).toISOString();
}
