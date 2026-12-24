// 브라우저 저장소(localStorage)를 감싼다. 막혀 있거나 깨져도 기본값으로 돌아간다.
export function makeStore(storage) {
  return {
    get(key, fallback) {
      try {
        const raw = storage?.getItem(key);
        return raw == null ? fallback : JSON.parse(raw);
      } catch {
        return fallback;
      }
    },
    set(key, value) {
      try { storage?.setItem(key, JSON.stringify(value)); } catch { /* 저장 못 해도 화면은 동작 */ }
    },
  };
}

let ls;
try { ls = globalThis.localStorage; } catch { ls = undefined; }
export const store = makeStore(ls);
