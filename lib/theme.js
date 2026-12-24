// 사용자가 고른 테마('system'|'light'|'dark')와 기기 설정으로 실제 테마를 정한다.
export function resolveTheme(pref, systemDark) {
  if (pref === 'light' || pref === 'dark') return pref;
  return systemDark ? 'dark' : 'light';
}
