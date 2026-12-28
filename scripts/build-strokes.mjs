/**
 * Tạo public/assets/han/strokes.json từ gói hanzi-writer-data cho các chữ có trong kho.
 * Chạy lại sau khi thêm chữ vào lib/calligraphy.cjs hoặc lib/name-words.cjs:
 *   bun install --no-save hanzi-writer-data@2.0.1 && node scripts/build-strokes.mjs
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { WORKS } = require('../lib/calligraphy.cjs');
const { NAME_WORDS, COMPOUND_WORDS } = require('../lib/name-words.cjs');
const SEAL = '吉'; // chữ trên con dấu
const load = (char) => JSON.parse(readFileSync(require.resolve(`hanzi-writer-data/${char}.json`), 'utf8'));

/** Gói dữ liệu không có 囍, nên ghép từ hai chữ 喜 thu hẹp đứng cạnh nhau. */
function doubleHappiness() {
  const { strokes, medians } = load('喜');
  const half = (offset) => (x) => Math.round(x * 0.53 + offset);
  const squeeze = (d, to) => d.replace(/(-?[\d.]+) (-?[\d.]+)/g, (_, x, y) => `${to(Number(x))} ${y}`);
  const sides = [half(-22), half(502)];
  return {
    strokes: sides.flatMap((to) => strokes.map((d) => squeeze(d, to))),
    medians: sides.flatMap((to) => medians.map((line) => line.map(([x, y]) => [to(x), y])))
  };
}

const out = {};
for (const char of new Set([...[...WORKS, ...NAME_WORDS, ...COMPOUND_WORDS].flatMap((work) => [...work.han]), SEAL])) {
  const { strokes, medians } = char === '囍' ? doubleHappiness() : load(char);
  out[char] = { strokes, medians };
}
writeFileSync(new URL('../public/assets/han/strokes.json', import.meta.url), JSON.stringify(out));
console.log(`Đã ghi ${Object.keys(out).length} chữ.`);
