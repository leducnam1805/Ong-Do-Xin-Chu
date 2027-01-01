/**
 * Cảnh Tết đổi theo ngày: đồ bày trước chiếu, câu đối, ông Táo cưỡi cá chép, cảnh đêm.
 * Mã ngày nằm trong lib/tet.cjs. Hình tự vẽ bằng SVG, tọa độ theo khung 1080x1920.
 */
const at = (x, y, scale, drawing) => `<g transform="translate(${x} ${y}) scale(${scale})">${drawing}</g>`;
const dots = (points, r, fill) => points.map(([x, y]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}"/>`).join('');
const shadow = (w) => `<ellipse cx="0" cy="2" rx="${w}" ry="9" fill="#2a0f0a" opacity=".32"/>`;

// Mỗi món đứng ở gốc tọa độ, chân ở y = 0.
const KUMQUAT = `${shadow(50)}<path d="M-36 -46H36L27 0H-27Z" fill="#a5522f"/><path d="M-40 -56H40V-44H-40Z" fill="#c8743f"/>
  <path d="M0 -50V-90" stroke="#5a2a1b" stroke-width="8"/><path d="M0 -222C34 -192 64 -130 58 -92C48 -66 -48 -66 -58 -92C-64 -130 -34 -192 0 -222Z" fill="#3f6b2c"/>
  <path d="M0 -204C18 -176 30 -140 24 -112C10 -96 -36 -100 -42 -118C-38 -150 -18 -180 0 -204Z" fill="#578a3a"/>
  ${dots([[0, -192], [-18, -166], [20, -160], [-34, -132], [4, -138], [38, -124], [-46, -98], [-14, -104], [20, -96], [48, -92], [-2, -76]], 9.5, '#f59a1f')}
  ${dots([[-3, -195], [-21, -169], [17, -163], [-37, -135], [1, -141], [35, -127], [-17, -107], [17, -99]], 3, '#ffd98a')}`;

const cake = (x, y) => `<g transform="translate(${x} ${y})"><rect x="-38" y="-50" width="76" height="50" rx="7" fill="#3f6b2c"/><rect x="-38" y="-50" width="76" height="13" rx="6" fill="#6b9a44"/>
  <path d="M-14 -50V0M14 -50V0M-38 -24H38" stroke="#e9d9a0" stroke-width="4"/></g>`;
const envelope = (x, y, turn) => `<g transform="translate(${x} ${y}) rotate(${turn})"><rect x="-17" y="-26" width="34" height="50" rx="4" fill="#d3271b" stroke="#ffd766" stroke-width="3"/><path d="M-16 -24L0 -8L16 -24" fill="none" stroke="#ffd766" stroke-width="3"/><circle cy="6" r="7" fill="#ffd766"/></g>`;
const BANH_CHUNG = `${shadow(88)}${cake(-40, 0)}${cake(40, 0)}${cake(0, -50)}<path d="M-26 -102Q0 -116 26 -102" fill="none" stroke="#c3271c" stroke-width="8"/>`;
const LI_XI = `${shadow(46)}${envelope(-22, -24, -16)}${envelope(20, -24, 14)}${envelope(0, -32, 0)}`;

const FRUIT_TRAY = `${shadow(76)}<path d="M-30 0H30L20 -22H-20Z" fill="#8a3d28"/><ellipse cx="0" cy="-28" rx="80" ry="15" fill="#c8743f"/><ellipse cx="0" cy="-32" rx="72" ry="10" fill="#8a3d28"/>
  <path d="M-70 -44C-58 -104 -20 -120 4 -116C-22 -98 -36 -72 -36 -36ZM-50 -38C-40 -92 -8 -116 24 -116C0 -96 -12 -70 -10 -36Z" fill="#6f9c3a" stroke="#4d7326" stroke-width="3"/>
  <circle cx="22" cy="-74" r="33" fill="#f2c23a"/><path d="M22 -106q12 -16 26 -10q-8 14 -26 10z" fill="#3f6b2c"/>
  <circle cx="-34" cy="-50" r="20" fill="#e2482d"/><circle cx="56" cy="-50" r="21" fill="#f08a24"/><circle cx="12" cy="-46" r="19" fill="#c3271c"/><circle cx="-6" cy="-43" r="13" fill="#f5a623"/>`;

const FISH = '<path d="M-34 0C-20 -20 14 -20 32 0C14 20 -20 20 -34 0Z" fill="#e4472b"/><path d="M-30 0L-58 -17Q-50 0 -58 17Z" fill="#f2913d"/><path d="M-8 -14Q6 -30 16 -13M-4 14Q4 26 12 13" fill="#f2913d"/><path d="M-14 -8q7 8 0 16M-2 -10q8 10 0 20" fill="none" stroke="#ffd08a" stroke-width="3"/><circle cx="20" cy="-4" r="3.6" fill="#1c0f0b"/>';
const CARP_BOWL = `${shadow(70)}<path d="M-62 -92C-90 -50 -66 0 -34 0H34C66 0 90 -50 62 -92Z" fill="#bfe3ec" fill-opacity=".8" stroke="#fff" stroke-width="5"/>
  <path d="M-68 -74C-84 -40 -60 -6 -33 -6H33C60 -6 84 -40 68 -74Z" fill="#64b3cc" fill-opacity=".75"/><ellipse cx="0" cy="-92" rx="62" ry="10" fill="#e6f6fa" stroke="#fff" stroke-width="4"/>
  ${at(-16, -54, 0.66, FISH)}${at(22, -30, 0.58, `<g transform="scale(-1 1)">${FISH}</g>`)}`;

/** Ba chiếc mũ ông Công, ông Táo: hai mũ có cánh, mũ giữa không cánh. */
const hat = (x, fill, wings) => `<g transform="translate(${x} 0)">${wings ? `<path d="M-20 -40C-44 -62 -50 -40 -22 -30ZM20 -40C44 -62 50 -40 22 -30Z" fill="${fill}" stroke="#ffd766" stroke-width="3"/>` : ''}
  <path d="M-25 0V-28Q-18 -36 -16 -60Q0 -80 16 -60Q18 -36 25 -28V0Z" fill="${fill}" stroke="#ffd766" stroke-width="4"/><circle cy="-42" r="7" fill="#ffd766"/><path d="M-25 -14H25" stroke="#ffd766" stroke-width="5"/></g>`;
const KITCHEN_HATS = `${shadow(92)}${hat(-56, '#22252f', true)}${hat(56, '#22252f', true)}${hat(0, '#c3271c', false)}`;

const DUMPLINGS = `${shadow(66)}<path d="M-64 -44H64C60 -14 38 0 24 0H-24C-38 0 -60 -14 -64 -44Z" fill="#2f5d7c"/><path d="M-60 -30H60" stroke="#dfeaf0" stroke-width="5"/><ellipse cx="0" cy="-45" rx="64" ry="15" fill="#e9c98d"/>${dots([[-32, -50], [0, -46], [32, -50], [-14, -58], [16, -58]], 13, '#fffaf0')}`;

const carpRider = `<g class="tet-rider"><g class="tet-bob">
  <path d="M-150 62q-34 -4 -30 -26q26 -18 46 -4q22 -28 58 -10q30 -24 62 0q34 -20 60 4q34 -8 40 18q-2 20 -34 18z" fill="#fffaf0" opacity=".92"/>
  <g transform="scale(2.7)">${FISH}</g>
  <path d="M-34 -34C-34 -92 30 -92 32 -34Q0 -22 -34 -34Z" fill="#c3271c" stroke="#8f1710" stroke-width="3"/><path d="M-30 -52H28" stroke="#ffd766" stroke-width="7"/>
  <path d="M20 -66Q50 -60 62 -38" fill="none" stroke="#c3271c" stroke-width="17" stroke-linecap="round"/><circle cx="64" cy="-36" r="8" fill="#efc39a"/>
  <circle cx="0" cy="-100" r="24" fill="#efc39a"/><path d="M-12 -90Q0 -98 12 -90Q10 -58 0 -54Q-10 -58 -12 -90Z" fill="#1c0f0b"/><path d="M-12 -103q4 -4 8 0M5 -103q4 -4 8 0" fill="none" stroke="#3a2418" stroke-width="3" stroke-linecap="round"/>
  <path d="M-24 -110C-58 -126 -56 -98 -24 -104ZM24 -110C58 -126 56 -98 24 -104Z" fill="#22252f"/><path d="M-25 -106V-122Q-18 -124 -16 -140Q0 -152 16 -140Q18 -124 25 -122V-106Z" fill="#22252f" stroke="#ffd766" stroke-width="3"/>
</g></g>`;

/** Câu đối dán hai bên: vế đầu ở bên phải theo lối xưa. */
const COUPLET = { left: 'Xuân nhật vinh hoa phú quý lai', right: 'Tân niên hạnh phúc bình an tiến' };
const scroll = (x, line) => `<g transform="translate(${x} 490)"><path d="M0 -26V0" stroke="#5a2a1b" stroke-width="4"/><rect x="-34" y="4" width="68" height="356" fill="#c3271c" stroke="#e9b54c" stroke-width="4"/>
  <rect x="-41" y="-4" width="82" height="13" rx="6" fill="#7a3f22"/><rect x="-41" y="354" width="82" height="13" rx="6" fill="#7a3f22"/>
  ${line.split(' ').map((word, row) => `<text y="${50 + row * 47}" text-anchor="middle">${word}</text>`).join('')}</g>`;
const COUPLETS = scroll(206, COUPLET.left) + scroll(874, COUPLET.right);

const STARS = Array.from({ length: 46 }, (_, i) => `<circle cx="${(i * 397) % 1080}" cy="${(i * 211) % 720}" r="${1.6 + (i % 3)}" fill="#fff3cf" opacity="${0.4 + (i % 4) * 0.15}"/>`).join('');
const litLantern = (x) => `<circle cx="${x}" cy="640" r="200" fill="url(#tetGlow)"/><ellipse cx="${x}" cy="640" rx="58" ry="48" fill="#f0452c"/><ellipse cx="${x}" cy="640" rx="32" ry="46" fill="#ff8a3c"/><ellipse cx="${x}" cy="640" rx="12" ry="44" fill="#ffd680"/>
  <path d="M${x - 24} 584h48v12h-48ZM${x - 24} 683h48v13h-48ZM${x - 10} 696v54M${x} 696v66M${x + 10} 696v54" fill="#e9a93c" stroke="#e9a93c" stroke-width="3"/>`;
const NIGHT = `<defs><linearGradient id="tetNight" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0c1238" stop-opacity=".76"/><stop offset=".5" stop-color="#1a1740" stop-opacity=".66"/><stop offset="1" stop-color="#1b0d24" stop-opacity=".45"/></linearGradient>
  <radialGradient id="tetGlow"><stop offset="0" stop-color="#ffd06a" stop-opacity=".85"/><stop offset="1" stop-color="#ff9a3c" stop-opacity="0"/></radialGradient></defs>
  <rect width="1080" height="1920" fill="url(#tetNight)"/>${STARS}${litLantern(70)}${litLantern(1010)}
  <g fill="#ffcf73" opacity=".8"><rect x="12" y="934" width="168" height="84"/><rect x="900" y="934" width="58" height="84"/><rect x="1010" y="934" width="58" height="84"/></g>`;
const MOON = '<circle cx="540" cy="262" r="170" fill="#fff3cf" opacity=".16"/><circle cx="540" cy="262" r="104" fill="#fff0c4"/><path d="M498 236a22 16 0 1 0 34 -12M566 300a26 18 0 1 0 30 -24" fill="#ecd9a0" opacity=".7"/>';
const SKY_LANTERNS = [[150, 0], [300, -9], [800, -4], [930, -14], [215, -18], [880, -21]].map(([x, delay]) =>
  `<g class="tet-lantern" style="animation-delay:${delay}s"><path transform="translate(${x} 900)" d="M-22 -60Q0 -76 22 -60L16 0H-16Z" fill="#ffb347" stroke="#ffe3a1" stroke-width="3"/></g>`).join('');

const floor = (left, right) => at(364, 1606, 1, left) + at(716, 1606, 1, right);
const SCENES = {
  'thang-chap': floor(KUMQUAT, ''),
  'ong-tao': carpRider + floor(CARP_BOWL, KITCHEN_HATS),
  'giap-tet': COUPLETS + floor(KUMQUAT, BANH_CHUNG),
  'giao-thua': COUPLETS + floor(FRUIT_TRAY, BANH_CHUNG),
  'mung-1': COUPLETS + floor(FRUIT_TRAY, LI_XI),
  'mung-2': COUPLETS + floor(LI_XI, BANH_CHUNG),
  'mung-3': COUPLETS + floor(LI_XI, FRUIT_TRAY),
  'du-xuan': floor(KUMQUAT, LI_XI),
  'ram-gieng': floor(DUMPLINGS, FRUIT_TRAY)
};
const WITH_MAI = ['giap-tet', 'giao-thua', 'mung-1', 'mung-2', 'mung-3', 'du-xuan'];

export const hasYellowPetals = (tet) => WITH_MAI.includes(tet?.id);

/** Hình của một ngày; chuỗi rỗng là giữ cảnh thường. */
export function sceneOf(tet) {
  if (!tet) return '';
  const night = tet.night ? NIGHT + (tet.id === 'ram-gieng' ? MOON + SKY_LANTERNS : '') : '';
  return night + (SCENES[tet.id] ?? '');
}

/** Số lớn trên ô đếm ngược: ngày giao thừa thì đếm từng giây. */
export function countdownText(tet, leftMs) {
  if (tet.leftMs === undefined) return tet.big;
  const seconds = Math.max(0, Math.ceil(leftMs / 1000));
  return [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60].map((part) => String(part).padStart(2, '0')).join(':');
}
