// 설정의 "업데이트 확인": 새 화면 파일이 있는지 묻고, 있으면 받는다 (받으면 main.js가 한 번 새로고침한다)
export async function checkForUpdate(reg, online) {
  if (!reg) return 'none';
  if (!online) return 'offline';
  try {
    await reg.update();
  } catch {
    return 'offline';
  }
  return reg.installing || reg.waiting ? 'updating' : 'latest';
}

// 화면 저장본 이름(aito-<해시>)에서 보여 줄 짧은 버전
export function shortVersion(cacheKey) {
  return cacheKey ? String(cacheKey).replace(/^aito-/, '') : '';
}

// 앱을 다시 띄울 때 조용히 확인하는 간격
export const AUTO_CHECK_MS = 30 * 60 * 1000;
export function shouldAutoCheck(lastAt, now) {
  return now - lastAt >= AUTO_CHECK_MS;
}
