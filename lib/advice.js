// 자문실: 세 자문 로봇의 주간 자문(공개)과 잠긴 면접 자문을 검사하고 연다. DOM 없음.
import { PLACEHOLDER, EXPERIENCE_RE } from './posts.js';
import { openJson } from './seal.js';
import { stampError } from './schema.js';

export const ROLES = ['manager', 'submanager', 'teamlead'];
export const ADVISORS = ['big', 'act', 'risk'];

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const text = (v) => typeof v === 'string' && v.trim() !== '';

// 글 한 칸: 비었는지, 너무 긴지. exp면 사장님 경험을 지어냈는지도 본다
// (경험이 들어갈 자리인 면접 답의 뼈대와 자기소개에만. 일반 자문의 "도입했던 센터" 같은 말은 걸지 않는다)
function checkText(errors, at, v, max, exp = false) {
  if (!text(v)) { errors.push(`${at}: 비어 있습니다`); return; }
  if (v.length > max) errors.push(`${at}: ${max}자를 넘습니다 (${v.length}자)`);
  if (exp && EXPERIENCE_RE.test(v) && !v.includes(PLACEHOLDER)) errors.push(`${at}: 사장님 경험처럼 보이는 말은 지어내지 말고 ${PLACEHOLDER} 빈칸으로 두세요`);
}
function checkCount(errors, at, list, min, max) {
  if (!Array.isArray(list)) { errors.push(`${at}: 목록이 아닙니다`); return false; }
  if (list.length < min || list.length > max) errors.push(`${at}: ${min}~${max}개여야 합니다 (${list.length}개)`);
  return true;
}
function checkIds(errors, at, ids, itemsById, { required = false } = {}) {
  if (!Array.isArray(ids)) { errors.push(`${at}.itemIds: 목록이 아닙니다`); return; }
  if (required && ids.length === 0) errors.push(`${at}.itemIds: 근거 소식이 하나 이상 있어야 합니다`);
  for (const id of ids) if (!itemsById.has(id)) errors.push(`${at}.itemIds: 없는 소식 ${id}`);
}
const tips = (errors, at, list, min, max, itemsById, required) => {
  if (!checkCount(errors, at, list, min, max)) return;
  list.forEach((t, i) => { checkText(errors, `${at}[${i}].text`, t?.text, 120); checkIds(errors, `${at}[${i}]`, t?.itemIds, itemsById, { required }); });
};
const plotOf = (errors, at, plot, max = 120) => {
  if (!checkCount(errors, at, plot, 3, 4)) return;
  plot.forEach((s, i) => checkText(errors, `${at}[${i}]`, s, max, true));
};

// 주간 자문 한 편. ctx: { itemsById, reportIds, name(파일 이름) }
export function validateAdvice(a, { itemsById, reportIds, name }) {
  const errors = [];
  const at = `advice/${name}`;
  if (!DATE.test(a?.date ?? '')) return [`${at}: date가 YYYY-MM-DD가 아닙니다`];
  if (name !== `${a.date}.json`) errors.push(`${at}: 파일 이름과 date가 다릅니다`);
  if (a.id !== `${a.date}-advice`) errors.push(`${at}: id는 ${a.date}-advice여야 합니다`);
  const stamp = stampError(a.createdAt, a.date);
  if (stamp) errors.push(`${at}: createdAt은 ${stamp}`);
  if (a.weeklyId !== `${a.date}-weekly`) errors.push(`${at}: weeklyId는 같은 날 주간 보고 ${a.date}-weekly여야 합니다`);
  else if (!reportIds.has(a.weeklyId)) errors.push(`${at}: 읽은 주간 보고 ${a.weeklyId}가 없습니다`);
  checkText(errors, `${at} headline`, a.headline, 60);

  checkText(errors, `${at} big.view`, a.big?.view, 400);
  for (const r of ROLES) tips(errors, `${at} big.roles.${r}`, a.big?.roles?.[r], 1, 2, itemsById, false);

  tips(errors, `${at} act.now`, a.act?.now, 1, 3, itemsById, true);
  tips(errors, `${at} act.watch`, a.act?.watch, 1, 3, itemsById, true);
  for (const r of ROLES) {
    const q = a.act?.interview?.[r];
    const qa = `${at} act.interview.${r}`;
    if (!q) { errors.push(`${qa}: 없습니다`); continue; }
    checkText(errors, `${qa}.question`, q.question, 100);
    plotOf(errors, `${qa}.plot`, q.plot);
    checkIds(errors, qa, q.itemIds, itemsById);
  }

  if (checkCount(errors, `${at} risk.risks`, a.risk?.risks, 2, 3)) {
    a.risk.risks.forEach((x, i) => {
      checkText(errors, `${at} risk.risks[${i}].risk`, x?.risk, 120);
      checkText(errors, `${at} risk.risks[${i}].prepare`, x?.prepare, 120);
      checkIds(errors, `${at} risk.risks[${i}]`, x?.itemIds, itemsById, { required: true });
    });
  }
  return errors;
}

// 잠그기 전 면접 자문 초안. 오류 메시지에는 회사 이름을 넣지 않는다(커밋·기록에 남지 않게).
export function checkInterview(d, itemsById) {
  const errors = [];
  if (!text(d?.company)) errors.push('company: 비어 있습니다');
  else if (d.company.length > 60) errors.push('company: 60자를 넘습니다');
  if (!ROLES.includes(d?.role)) errors.push(`role: ${ROLES.join(', ')} 가운데 하나여야 합니다`);
  checkText(errors, 'roleLabel', d?.roleLabel, 60);
  if (d?.interviewDate !== '' && !DATE.test(d?.interviewDate ?? '')) errors.push('interviewDate: YYYY-MM-DD 또는 빈칸이어야 합니다');
  if (checkCount(errors, 'intro', d?.intro, 3, 4)) d.intro.forEach((s, i) => checkText(errors, `intro[${i}]`, s, 150, true));
  if (checkCount(errors, 'questions', d?.questions, 5, 8)) {
    d.questions.forEach((q, i) => {
      if (!ADVISORS.includes(q?.by)) errors.push(`questions[${i}].by: ${ADVISORS.join(', ')} 가운데 하나여야 합니다`);
      checkText(errors, `questions[${i}].question`, q?.question, 120);
      plotOf(errors, `questions[${i}].plot`, q?.plot, 150);
      checkIds(errors, `questions[${i}]`, q?.itemIds, itemsById);
    });
    const who = new Set(d.questions.map((q) => q?.by));
    if (!ADVISORS.every((a) => who.has(a))) errors.push('questions: 세 로봇이 모두 질문을 하나 이상 내야 합니다');
  }
  if (checkCount(errors, 'askThem', d?.askThem, 2, 3)) d.askThem.forEach((s, i) => checkText(errors, `askThem[${i}]`, s, 150));
  if (checkCount(errors, 'traps', d?.traps, 2, 3)) {
    d.traps.forEach((t, i) => { checkText(errors, `traps[${i}].trap`, t?.trap, 150); checkText(errors, `traps[${i}].instead`, t?.instead, 150); });
  }
  checkText(errors, 'basis', d?.basis, 100);
  return errors;
}

// 잠긴 파일들을 연다. 안 열리는 파일은 건너뛰고, 하나도 못 열었을 때만 열쇠가 틀린 것으로 본다.
export async function openSealedFiles(files, privateKey) {
  const opened = [];
  let failed = 0;
  for (const f of files) {
    if (!f?.sealed) continue;
    try {
      const { sealed, ...meta } = f;
      opened.push({ ...meta, content: await openJson(sealed, privateKey) });
    } catch {
      failed += 1;
    }
  }
  return { opened, failed, wrongKey: failed > 0 && opened.length === 0 };
}
