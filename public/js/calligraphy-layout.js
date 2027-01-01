/**
 * Xếp chữ lên tờ giấy. Chỉ là tính toán thuần, không đụng tới DOM, nên kiểm thử được riêng.
 * Mỗi chữ trả về { data, x, y, size }: góc trên trái và cỡ khung chữ, theo đơn vị của tờ giấy.
 */
const BOX = 1024;

const NAME_GAP = 0.3; // khoảng hở giữa hai tên, tính theo cỡ một chữ

/** Chữ Hán: giấy ngang thì viết ngang, giấy đứng thì viết dọc. `first`: số chữ của tên đầu khi bức có hai tên. */
function layoutHan(han, glyphs, width, height, first = 0) {
  const chars = [...han].filter((char) => glyphs[char]);
  const horizontal = width > height;
  const length = chars.length + (first ? NAME_GAP : 0);
  const cell = horizontal ? Math.min(width / length, height) : Math.min(width, height / length);
  const offsetX = (width - (horizontal ? cell * length : cell)) / 2;
  const offsetY = (height - (horizontal ? cell : cell * length)) / 2;
  const at = (index) => (index + (first && index >= first ? NAME_GAP : 0)) * cell;
  return chars.map((char, index) => ({
    data: glyphs[char],
    x: offsetX + (horizontal ? at(index) : 0),
    y: offsetY + (horizontal ? 0 : at(index)),
    size: cell
  }));
}

/** Mọi cách ngắt chữ thành tối đa ba dòng, chỉ ngắt sau dấu cách, "_", "::", "." hoặc "-". */
function lineBreaks(text) {
  const parts = text.match(/.+?(?:::|[ _.-](?=[\p{L}\p{N}])|$)/gu) || [text];
  const splits = (from, lines) => {
    const whole = parts.slice(from).join('');
    if (lines === 1 || from === parts.length - 1) return [[whole]];
    const out = [[whole]];
    for (let i = from + 1; i < parts.length; i++) {
      for (const rest of splits(i, lines - 1)) out.push([parts.slice(from, i).join(''), ...rest]);
    }
    return out;
  };
  return splits(0, 3).map((lines) => lines.map((line) => line.trim()));
}

/** Chữ Latin và ký hiệu: chọn cách ngắt dòng cho chữ to nhất. */
function layoutLatin(text, glyphs, width, height, choices = lineBreaks(text)) {
  const measure = (line) => [...line].reduce((sum, char) => sum + (glyphs[char]?.width ?? 0), 0) / BOX;
  let best = null;
  for (const lines of choices) {
    const size = Math.min(height / lines.length, width / Math.max(...lines.map(measure)));
    if (!best || size > best.size * 1.05) best = { lines, size };
  }
  const { lines, size } = best;
  const top = (height - size * lines.length) / 2;
  return lines.flatMap((line, row) => {
    let x = (width - measure(line) * size) / 2;
    return [...line].flatMap((char) => {
      const data = glyphs[char];
      if (!data) return [];
      const placed = { data, x, y: top + row * size, size };
      x += (data.width / BOX) * size;
      return data.strokes.length ? [placed] : [];
    });
  });
}

/** Chữ quốc ngữ có dấu chồng trên chữ hoa và dấu nặng dưới chân, nên thu nhỏ một chút để dấu không ra ngoài giấy. */
function layoutVietnamese({ name, names }, glyphs, width, height) {
  return layoutLatin(name, glyphs, width * 0.94, height * 0.84, names && [names]).map((glyph) => (
    { ...glyph, x: glyph.x + width * 0.03, y: glyph.y + height * 0.13 }));
}

/** Bức hai tên (`work.names`): chữ quốc ngữ thì mỗi tên một dòng, chữ Hán thì có khoảng hở ở giữa. */
export function layoutWork(work, { han, latin }, width, height) {
  if (work.kind === 'latin') return layoutVietnamese(work, latin, width, height);
  return work.kind === 'code' ? layoutLatin(work.name, latin, width, height) : layoutHan(work.han, han, width, height, work.names?.[0].split(' ').length);
}
