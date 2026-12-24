// 설정 파일의 로봇·분야·자문단 이름을 언어에 맞게 바꾼 사본. 영어는 각 항목의 en 칸에서 가져온다.
const LISTS = ['bots', 'industries', 'advisors'];

export function localizeConfig(config, lang) {
  if (lang !== 'en' || !config) return config;
  const out = { ...config };
  for (const k of LISTS) out[k] = (config[k] ?? []).map(({ en, ...x }) => ({ ...x, ...(en ?? {}) }));
  return out;
}
