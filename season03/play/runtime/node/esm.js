// ES 모듈(import/export)로 쓴 작품을 부른다.
// 브라우저의 모듈을 그대로 쓰되, 브라우저는 'node:http' 나 '/app/src/app.js' 같은 이름을 모르므로 import 문의 「어디서」 자리만
// 메모리 속 주소(blob:)로 바꿔 준다. 나머지 코드는 원본 그대로다.
import fs from './fs.js';
import path from './path.js';
import { rewriteJs } from '../rewrite.js';

const FROM = /(?:^|[\s;}])(?:import|export)\b[^;'"`()]*?\bfrom\s*$|(?:^|[\s;}])import\s*$/; // 따옴표 바로 앞이 import … from 이거나 import
const SYNTAX = /(?:^|[\n;}])\s*export\s+(?:default|const|let|var|function|class|async)\b|(?:^|[\n;}])\s*export\s*[{*]|\bimport\s*\.\s*meta\b/;
const read = (f) => fs.readFileSync(f, 'utf8').replace(/^#!.*/, '');

// Node 처럼 가른다: .mjs/.cjs → 가장 가까운 package.json 의 type → 적혀 있지 않으면 글의 모양
export function isModule(file) {
  if (/\.[mc]js$/.test(file)) return file.endsWith('.mjs'); if (!file.endsWith('.js')) return false;
  for (let d = path.dirname(file); ; d = path.dirname(d)) { const p = path.join(d, 'package.json'); if (fs.existsSync(p)) { const { type } = JSON.parse(fs.readFileSync(p, 'utf8')); if (type) return type === 'module'; break; } if (d === '/') break; }
  let yes = false; rewriteJs(read(file), (c) => { yes ||= SYNTAX.test(c); return c; }, (s, before) => { yes ||= FROM.test(before); return null; }); return yes;
}

export async function runModule(main, { builtin, load, globals }) {
  Object.assign(self, globals); // 모듈에는 감싸는 함수가 없으므로 process·Buffer 는 Node 처럼 전역에 둔다
  const urls = Object.create(null), values = (self.__playValues = Object.create(null));
  const blob = (text) => URL.createObjectURL(new Blob([text], { type: 'text/javascript' }));
  // 이미 있는 값(내장 모듈, CommonJS 파일)을 모듈로
  const wrap = (key, v) => { values[key] = v; const names = Object.keys(v ?? {}).filter((k) => /^[A-Za-z_$][\w$]*$/.test(k) && k !== 'default'); return blob(`const m=self.__playValues[${JSON.stringify(key)}];export default m;${names.map((k, i) => `const n${i}=m.${k};export{n${i} as ${k}};`).join('')}`); };
  function urlOf(id, from) {
    const name = id.replace(/^node:/, ''); if (Object.hasOwn(builtin, name) && (id.startsWith('node:') || name !== 'sqlite')) return (urls[name] ??= wrap(name, builtin[name]));
    const file = /^\.{0,2}\//.test(id) ? path.resolve(path.dirname(from), id) : null;
    if (!file || !fs.existsSync(file)) throw Object.assign(new Error(`Cannot find ${file ? 'module' : 'package'} '${file || id}' imported from ${from}`), { code: 'ERR_MODULE_NOT_FOUND' });
    if (urls[file] === '') throw new Error('서로 물고 도는 import 는 이 실행 환경이 다루지 못합니다: ' + file);
    if (urls[file]) return urls[file]; urls[file] = '';
    if (!isModule(file)) return (urls[file] = wrap(file, load(file)));
    const at = JSON.stringify(file), src = rewriteJs(read(file), (c) => c.replace(/(?<![\w$.])import(?=\s*\()/g, `__playImport(${at})`), (s, before) => (FROM.test(before) ? JSON.stringify(urlOf(s.slice(1, -1), file)) : null));
    return (urls[file] = blob(`import.meta.url=${JSON.stringify('file://' + file)};import.meta.filename=${at};import.meta.dirname=${JSON.stringify(path.dirname(file))};${src}\n//# sourceURL=${self.name || 'app'}${file}`));
  }
  self.__playImport = (from) => async (id) => import(urlOf(String(id), from));
  return import(urlOf(main, main));
}
