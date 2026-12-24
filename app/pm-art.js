// PM 로봇 장면 그림 (assets/pm/*.svg, 코드로 직접 그린 그림)
export const PM_POSES = ['face', 'brief', 'weekly', 'waiting', 'alert', 'ideas'];

export function pmArt(pose) {
  return `assets/pm/${pose}.svg`;
}
