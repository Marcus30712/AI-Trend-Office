// 번역 봇이 할 일 목록을 JSON으로 낸다. 사용법: node tools/translate-todo.mjs [dataDir=data] [--max N]
import { translateTodo } from './i18n-node.mjs';

const args = process.argv.slice(2);
const mi = args.indexOf('--max');
const max = mi >= 0 ? Number(args[mi + 1]) : Infinity;
const dataDir = args.filter((a, i) => !a.startsWith('--') && (mi < 0 || i !== mi + 1))[0] ?? 'data';
const todo = translateTodo(dataDir);
console.log(JSON.stringify({ total: todo.length, todo: todo.slice(0, max) }, null, 1));
