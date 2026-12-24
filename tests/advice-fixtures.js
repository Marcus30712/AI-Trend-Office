// Example advice and interview drafts shared by the advice tests.
import { ROLES } from '../lib/advice.js';
import { PLACEHOLDER } from '../lib/posts.js';

export const tip = (text = '이번 주 상담 보조 AI 도입 상황을 팀장들과 공유하세요.') => ({ text, itemIds: ['2026-12-02-models-01'] });
const plot = ['상황: 우리 센터의 처리 시간 문제', `행동: ${PLACEHOLDER}`, '결과: 숫자로 말하기'];
export function advice(over = {}) {
  return {
    id: '2026-12-05-advice', date: '2026-12-05', createdAt: '2026-12-05T09:45:00+09:00', weeklyId: '2026-12-05-weekly',
    headline: 'AI 보조가 퍼지는 주, 사람의 일을 다시 나눌 때',
    big: { view: '상담 보조 AI가 퍼지면서 처리 시간보다 어려운 콜의 비중을 봐야 합니다.', roles: { manager: [tip()], submanager: [tip()], teamlead: [tip(), tip()] } },
    act: {
      now: [tip()], watch: [tip()],
      interview: Object.fromEntries(ROLES.map((r) => [r, { question: 'AI 도입 뒤 인력 계획은 어떻게 바꾸나요?', plot, itemIds: [] }])),
    },
    risk: { risks: [{ risk: '어려운 콜만 남아 이탈이 늘 수 있습니다.', prepare: '회복 시간을 정해 두세요.', itemIds: ['2026-12-02-policy-02'] }, { risk: '보안', prepare: '권한 점검', itemIds: ['2026-12-02-models-01'] }] },
    ...over,
  };
}

export function draft(over = {}) {
  const q = (by) => ({ by, question: '우리 센터의 AI 도입을 어떻게 이끌겠습니까?', plot: ['상황', PLACEHOLDER, '결과'], itemIds: ['2026-12-02-models-01'] });
  return {
    company: '예시회사', role: 'manager', roleLabel: '고객센터 운영 매니저', interviewDate: '2026-12-20',
    intro: ['해외 BPO 운영 경력 한 줄', PLACEHOLDER, '이 회사에서 하고 싶은 일'],
    questions: [q('big'), q('big'), q('act'), q('act'), q('risk')],
    askThem: ['상담 채널 비중은 어떻게 되나요?', '첫 90일에 기대하는 성과는 무엇인가요?'],
    traps: [{ trap: '숫자 없이 말하기', instead: '센터 규모와 지표로 말하기' }, { trap: '전 직장 험담', instead: '배운 점으로 바꾸기' }],
    basis: '2026년 11~12월 보고서',
    ...over,
  };
}

