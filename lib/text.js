// 긴 글을 읽기 좋게 나눈다: 문장 끝(. ! ? …) 뒤 빈칸에서 문장을 자르고, per개씩 한 문단으로 묶는다.
// "4.5점"처럼 빈칸 없이 이어지는 점은 문장 끝으로 보지 않는다.
export function paragraphs(text, per = 2) {
  const s = String(text ?? '').trim();
  if (!s) return [];
  const sentences = s.split(/(?<=[.!?…])\s+/);
  const out = [];
  for (let i = 0; i < sentences.length; i += per) out.push(sentences.slice(i, i + per).join(' '));
  return out;
}
