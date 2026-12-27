/**
 * Tạo public/assets/han/strokes.json từ gói hanzi-writer-data cho các chữ có trong kho.
 * Chạy lại sau khi thêm chữ vào lib/calligraphy.cjs:
 *   bun install --no-save hanzi-writer-data@2.0.1 && node scripts/build-strokes.mjs
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { WORKS } = require('../lib/calligraphy.cjs');
const SEAL = '吉'; // chữ trên con dấu
const out = {};
for (const char of new Set([...WORKS.flatMap((work) => [...work.han]), SEAL])) {
  const { strokes, medians } = JSON.parse(readFileSync(require.resolve(`hanzi-writer-data/${char}.json`), 'utf8'));
  out[char] = { strokes, medians };
}
writeFileSync(new URL('../public/assets/han/strokes.json', import.meta.url), JSON.stringify(out));
console.log(`Đã ghi ${Object.keys(out).length} chữ.`);
