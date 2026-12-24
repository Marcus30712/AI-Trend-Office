// 카드뉴스 그리기와 저장 (브라우저). 줄바꿈·크기 계산은 lib/card.js.
import { CARD_W, CARD_H, PAD, CARD_TOP, CARD_BULLET_INDENT, CARD_TITLE_GAP, CARD_BULLET_GAP } from '../lib/card.js';

const INK = '#18212E';
const MUTED = '#4F5A6A';
const GREEN = '#3CC58A';
export const CARD_FONT = "'Pretendard Variable', Pretendard, -apple-system, 'Apple SD Gothic Neo', 'Noto Sans KR', sans-serif";

const fontOf = (size, bold, family = CARD_FONT) => `${bold ? 700 : 400} ${size}px ${family}`;

// layoutCard 에 넘길 글자 폭 재기
export function measurer(ctx, family = CARD_FONT) {
  return (s, size, bold) => { ctx.font = fontOf(size, bold, family); return ctx.measureText(s).width; };
}

export function drawCard(ctx, layout, { logo = null, brand = '', font = CARD_FONT } = {}) {
  ctx.save();
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, CARD_W, CARD_H);
  ctx.textBaseline = 'alphabetic';
  // 위: 로고 + 이름
  if (logo) ctx.drawImage(logo, PAD, PAD, 72, 72);
  ctx.fillStyle = INK;
  ctx.font = fontOf(36, true, font);
  ctx.fillText(brand, PAD + (logo ? 92 : 0), PAD + 50);
  // 제목
  let y = CARD_TOP;
  ctx.font = fontOf(layout.titleSize, true, font);
  for (const line of layout.titleLines) {
    y += layout.titleSize * 1.3;
    ctx.fillText(line, PAD, y - layout.titleSize * 0.3);
  }
  // 요약 점 목록
  if (layout.bullets.length) y += CARD_TITLE_GAP;
  ctx.font = fontOf(layout.bodySize, false, font);
  layout.bullets.forEach((lines, i) => {
    if (i) y += CARD_BULLET_GAP;
    lines.forEach((line, j) => {
      y += layout.bodySize * 1.5;
      const base = y - layout.bodySize * 0.45;
      if (j === 0) {
        ctx.fillStyle = GREEN;
        ctx.beginPath();
        ctx.arc(PAD + 10, base - layout.bodySize * 0.35, 8, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = INK;
      ctx.fillText(line, PAD + CARD_BULLET_INDENT, base);
    });
  });
  // 아래: 출처
  ctx.fillStyle = MUTED;
  ctx.font = fontOf(28, false, font);
  ctx.fillText(layout.source ?? '', PAD, CARD_H - PAD);
  ctx.restore();
}

// 글꼴을 받을 때까지 기다리되, 오래 걸리면 대체 글꼴로 그린다
export async function loadFonts(doc, family = 'Pretendard Variable', timeoutMs = 2000) {
  if (!doc?.fonts?.load) return;
  const loads = Promise.all([doc.fonts.load(`400 40px '${family}'`), doc.fonts.load(`700 40px '${family}'`)]).catch(() => {});
  await Promise.race([loads, new Promise((r) => setTimeout(r, timeoutMs))]);
}

export function loadLogo(src) {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

// 폰: 공유 창(사진에 저장·앱으로 보내기). 안 되면 내려받기. 공유 창을 닫은 것은 오류가 아니다.
export async function saveCard(blob, fileName, nav = globalThis.navigator, doc = globalThis.document, url = globalThis.URL) {
  const file = new File([blob], fileName, { type: 'image/png' });
  if (nav?.canShare?.({ files: [file] }) && typeof nav.share === 'function') {
    try {
      await nav.share({ files: [file] });
      return 'shared';
    } catch (err) {
      if (err?.name === 'AbortError') return 'cancelled';
    }
  }
  const href = url.createObjectURL(blob);
  const a = doc.createElement('a');
  a.href = href;
  a.download = fileName;
  doc.body.appendChild(a);
  a.click();
  doc.body.removeChild(a);
  setTimeout(() => url.revokeObjectURL(href), 1000);
  return 'downloaded';
}
