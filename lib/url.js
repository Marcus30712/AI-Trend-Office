// 화면에 링크로 내보낼 수 있는 주소인지. 검사(schema)와 화면(views)이 같은 규칙을 쓴다.
export const safeUrl = (u) => (/^https:\/\/[^\s"<>]+$/.test(u ?? '') ? u : null);
