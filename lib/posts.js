// X에 옮겨 쓰기: 글자 수 세기와 글쓰기 주소. 자문과 면접의 "내 경험" 빈칸 규칙도 여기에 있다.
export const PLACEHOLDER = '[내 경험 한 줄]';
export const X_LIMIT = 280; // 무료 계정
export const POST_TAGS = '#AI';

// 링크: http 주소(영문·숫자·기호까지만, X는 한글을 주소로 보지 않는다)와 X가 링크로 바꾸는 도메인 이름
const URL_RE = /https?:\/\/[\x21-\x7e]+|\b(?:[a-z0-9-]+\.)+(?:com|net|org|io|co|kr|ai|me|ly|app|dev|so|tv|gov|edu|info|biz|us|uk|jp|cn)\b(?:\/[\x21-\x7e]*)?/gi;
const URL_WEIGHT = 23;

// X 방식: 링크는 23, 한글·한자·일본어 등은 2, 나머지(영문·숫자·기호·공백)는 1
export function xLength(text, url) {
  let n = 0;
  const body = String(text ?? '').replace(URL_RE, () => { n += URL_WEIGHT; return ''; });
  for (const ch of body) {
    const c = ch.codePointAt(0);
    n += (c <= 0x10ff || (c >= 0x2000 && c <= 0x200d) || (c >= 0x2010 && c <= 0x201f) || (c >= 0x2032 && c <= 0x2037)) ? 1 : 2;
  }
  if (url) n += 1 + URL_WEIGHT; // X 글쓰기 화면은 본문 뒤에 띄어 쓰고 링크를 붙인다
  return n;
}

// 경험을 말하는 듯한 1인칭 표현 (빈칸 없이 쓰면 지어낸 경험담일 수 있다)
export const EXPERIENCE_RE = /(제가|저는|저도|제\s?경험|했었|했던|였던|일했|받았을\s?때)/;

export function intentUrl(text, url) {
  return `https://x.com/intent/post?text=${encodeURIComponent(text)}${url ? `&url=${encodeURIComponent(url)}` : ''}`;
}

// 소식 제목 + 해시태그. 길면 제목을 줄여 무료 계정 한도에 맞춘다.
export function shareText(title, url = 'https://x.co') {
  const tail = ` ${POST_TAGS}`;
  const t = String(title).trim();
  if (xLength(t + tail, url) <= X_LIMIT) return t + tail;
  const chars = [...t];
  while (chars.length && xLength(`${chars.join('')}…${tail}`, url) > X_LIMIT) chars.pop();
  return `${chars.join('').trimEnd()}…${tail}`;
}
