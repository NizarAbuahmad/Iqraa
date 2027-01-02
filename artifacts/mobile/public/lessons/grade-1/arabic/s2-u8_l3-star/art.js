// رسوم القصة: كلها مرسومة هنا، وليست صور الكتاب. لكل مشهد إطار (`FRAMES`) يظهر كاملًا على أي شاشة،
// والخلفية تمتدّ خارجه فتملأ ما يزيد عرضًا أو ارتفاعًا.
const SKIN = '#e9b187', SKIN2 = '#d99a6c';
const starPath = 'M0-30 8.8-10.5 30-8.6 13.9 5.4 18.8 26.4 0 15.2-18.8 26.4-13.9 5.4-30-8.6-8.8-10.5Z';
export const star = (x, y, s = 1, cls = '', extra = '') =>
  `<g transform="translate(${x} ${y}) scale(${s})"${extra}><g class="${cls}"><path d="${starPath}" fill="#ffc933" stroke="#e39a12" stroke-width="4" stroke-linejoin="round"/><path d="M-9-7Q-4-12-1-18" fill="none" stroke="#fff3c4" stroke-width="4" stroke-linecap="round"/></g></g>`;

const arm = (x, a, color, cls = '', hold = '') =>
  `<g transform="translate(${x} -158) rotate(${a})"><g class="${cls}"><path d="M0 0V58" stroke="${color}" stroke-width="25" stroke-linecap="round"/><circle cy="74" r="13" fill="${SKIN}"/>${hold}</g></g>`;

const face = ({ closed, look = [0, 0], brow = 0, sad }) => `
  <ellipse cx="-62" cy="-232" rx="10" ry="13" fill="${SKIN2}"/><ellipse cx="62" cy="-232" rx="10" ry="13" fill="${SKIN2}"/>
  <ellipse cy="-236" rx="62" ry="58" fill="${SKIN}"/>
  <ellipse cx="-36" cy="-214" rx="11" ry="7" fill="#f08f7c" opacity=".55"/><ellipse cx="36" cy="-214" rx="11" ry="7" fill="#f08f7c" opacity=".55"/>
  ${closed
    ? '<path d="M-33-234q11 10 22 0M11-234q11 10 22 0" fill="none" stroke="#33221b" stroke-width="5" stroke-linecap="round"/>'
    : `<g class="eyes">${[-22, 22].map(x => `<ellipse cx="${x}" cy="-236" rx="13" ry="15" fill="#fff"/><circle cx="${x + look[0]}" cy="${-235 + look[1]}" r="8.5" fill="#33221b"/><circle cx="${x + look[0] + 3}" cy="${-239 + look[1]}" r="3" fill="#fff"/>`).join('')}</g>`}
  <path d="M-34 ${-260 - brow}q11-7 22 0M12 ${-260 - brow}q11-7 22 0" fill="none" stroke="#4a3026" stroke-width="5" stroke-linecap="round"/>
  <path d="M-4-222q4 5 8 0" fill="none" stroke="${SKIN2}" stroke-width="4" stroke-linecap="round"/>
  <g class="shut"><path d="${sad ? 'M-11-199q11-9 22 0' : 'M-16-207q16 16 32 0'}" fill="none" stroke="#8c3b32" stroke-width="5" stroke-linecap="round"/></g>
  <g class="open"><ellipse cy="-202" rx="13" ry="10" fill="#8c3b32"/><path d="M-8-196q8-6 16 0" fill="#f08f7c"/></g>`;

const legs = (color, shoe, walk) => `
  <g class="${walk ? 'legA' : ''}"><path d="M-17-82V-14" stroke="${color}" stroke-width="27" stroke-linecap="round"/><path d="M-32-4q0-17 17-17t15 17z" fill="${shoe}"/></g>
  <g class="${walk ? 'legB' : ''}"><path d="M17-82V-14" stroke="${color}" stroke-width="27" stroke-linecap="round"/><path d="M1-4q0-17 15-17t18 17z" fill="${shoe}"/></g>`;

const place = (name, x, y, s, inner, cls = '') => `<g transform="translate(${x} ${y}) scale(${s})"><g class="who ${name} ${cls}">${inner}</g></g>`;
const shadow = '<ellipse cy="0" rx="58" ry="9" fill="#0b1b33" opacity=".16"/>';

const sharif = (x, y, s, o = {}) => place('sharif', x, y, s, `${o.air ? '' : shadow}
  ${arm(-38, o.l ?? 12, '#1f8f84', o.lc)}${legs('#39507a', '#f26b4f', o.walk)}
  <path d="M-42-150q0-26 26-26h32q26 0 26 26l5 68q0 8-8 8h-78q-8 0-8-8z" fill="#27a396"/><path d="M-20-176q20 20 40 0l-4 16h-32z" fill="#1b7c72"/>
  <path d="M-24-104h48v20q0 6-6 6h-36q-6 0-6-6z" fill="#1f8f84"/>
  ${arm(38, o.r ?? -12, '#27a396', o.rc, o.hold)}${face(o)}
  <path d="M-64-240c-8-46 20-72 62-72 46 0 72 30 64 74-6-14-12-22-22-28-10 6-20 6-28-2-10 9-22 9-32 1-10 7-20 6-28 1-8 7-12 14-16 26z" fill="#3a2419"/>
  <path d="M-10-310q4-20 22-20-8 10-2 20z" fill="#3a2419"/>`, o.cls);

const haneen = (x, y, s, o = {}) => place('haneen', x, y, s, `${shadow}
  <g class="braids"><path d="M-54-234q-26 26-18 74" fill="none" stroke="#6b3d22" stroke-width="22" stroke-linecap="round"/><path d="M54-234q26 26 18 74" fill="none" stroke="#6b3d22" stroke-width="22" stroke-linecap="round"/>
  <circle cx="-71" cy="-164" r="10" fill="#ffc933"/><circle cx="71" cy="-164" r="10" fill="#ffc933"/></g>
  ${arm(-36, o.l ?? 12, '#f2a93b', o.lc)}<path d="M-16-60V-14M16-60V-14" stroke="#fff" stroke-width="22" stroke-linecap="round"/><path d="M-32-4q0-17 17-17t15 17zM1-4q0-17 15-17t18 17z" fill="#7b4bb3"/>
  <path d="M-38-150q0-26 24-26h28q24 0 24 26l20 92q-58 18-116 0z" fill="#8c5cc7"/><path d="M-38-150q0-26 24-26h28q24 0 24 26l2 14h-80z" fill="#f2a93b"/><path d="M-24-172v40M24-172v40" stroke="#8c5cc7" stroke-width="12"/>
  ${arm(36, o.r ?? -12, '#f2a93b', o.rc)}${face(o)}
  <path d="M-66-226c-10-54 18-86 66-86s76 32 66 86c-8-22-18-38-36-46-30 14-62 16-78 6-8 8-14 22-18 40z" fill="#6b3d22"/>
  <path d="M-34-306l-22-10v26zM-30-306l20-12v26z" fill="#ffc933"/><circle cx="-32" cy="-305" r="6" fill="#e39a12"/>`, o.cls);

const teacher = (x, y, s) => place('teacher', x, y, s, `${shadow}
  ${arm(-40, 20, '#365f91')}<path d="M-20-10h40v10h-40z" fill="#26384f"/>
  <path d="M-44-150q0-28 28-28h32q28 0 28 28l26 138q-70 16-140 0z" fill="#4577b0"/>
  ${arm(40, -112, '#4577b0', '', '<g transform="translate(0 104) rotate(112)"><path d="M0 0" /></g>')}
  ${face({ look: [4, 1] })}
  <path fill-rule="evenodd" d="M0-312c52 0 80 34 78 84-2 42-10 66-36 82-26 12-58 12-84 0-26-16-34-40-36-82-2-50 26-84 78-84zm0 26c-38 0-54 22-54 52s20 50 54 50 54-20 54-50-16-52-54-52z" fill="#e7727f"/>
  <path d="M-44-152q44 30 88 0l-10 26q-34 14-68 0z" fill="#d85c6b"/>`);

const notebook = '<g transform="translate(0 84) rotate(150)"><path d="M-34-24h34v48h-34z" fill="#fff" stroke="#c9d3df" stroke-width="3"/><path d="M0-24h34v48H0z" fill="#fff" stroke="#c9d3df" stroke-width="3"/>' +
  star(-17, -8, .3) + star(-17, 12, .3) + star(17, 0, .3) + '</g>';

const cloud = (x, y, s, fill = '#fff', cls = 'drift') => `<g transform="translate(${x} ${y}) scale(${s})"><path class="${cls}" fill="${fill}" d="M-90 30a34 34 0 0 1 4-67 48 48 0 0 1 90-22 42 42 0 0 1 72 24 33 33 0 0 1 8 65z"/></g>`;
const house = (x, y, s) => `<g transform="translate(${x} ${y}) scale(${s})"><path d="M-110-150H110V0H-110z" fill="#fff1d9"/><path d="M-132-146 0-236 132-146z" fill="#e8604c"/><path d="M-26-84h52V0h-52z" fill="#8a5a3c"/><circle cx="14" cy="-40" r="5" fill="#ffc933"/><path d="M-90-118h44v44h-44zM46-118h44v44H46z" fill="#9fdcf5" stroke="#fff" stroke-width="7"/></g>`;
const ladder = (x, y, h, rungs, cls = '') => `<g transform="translate(${x} ${y})" class="${cls}"><path d="M-46 0-38 ${-h}M46 0 38 ${-h}" stroke="#a9692f" stroke-width="15" stroke-linecap="round"/>${Array.from({ length: rungs }, (_, i) => `<path d="M-42 ${-h * (i + .6) / rungs}H42" stroke="#c98542" stroke-width="13" stroke-linecap="round"/>`).join('')}</g>`;

const day = `<rect x="-2000" y="-2000" width="5300" height="5000" fill="url(#day)"/><circle cx="960" cy="110" r="50" fill="#ffe27a"/>${cloud(330, 130, .9)}${cloud(720, 90, .65)}${cloud(1080, 200, .7)}${cloud(-160, 190, .8)}${cloud(1480, 130, .9)}
  <path d="M-2000 500Q-700 560 0 520 320 420 660 510T1280 470Q2000 420 3300 500V3000H-2000z" fill="#a8dc7f"/><path d="M-2000 600H0Q420 520 1280 590H3300V3000H-2000z" fill="#8bcb62"/>`;
const night = `<rect x="-2000" y="-2000" width="5300" height="5000" fill="url(#night)"/>
  ${[[90, 90], [250, 190], [390, 70], [540, 160], [820, 60], [940, 210], [1060, 90], [1190, 180], [1130, 330], [150, 330], [320, 350], [980, 380], [-60, 150], [-200, 280], [-330, 90], [1340, 90], [1450, 260], [1590, 130], [470, -90], [760, -160], [620, -60], [840, -40]].map(([x, y], i) => `<circle class="twinkle" style="animation-delay:${i * .3}s" cx="${x}" cy="${y}" r="${3 + i % 3}" fill="#fff6d0"/>`).join('')}`;
const moon = (x, y) => `<g transform="translate(${x} ${y})"><circle r="58" fill="#fff0bd"/><circle cx="-18" cy="-12" r="10" fill="#f0dc9c"/><circle cx="20" cy="16" r="14" fill="#f0dc9c"/><circle cx="18" cy="-26" r="6" fill="#f0dc9c"/></g>`;
// لا تلتقط اللمس، وإلا حجبت الطفل الواقف خلفها.
const cloudFloor = '<g pointer-events="none">' + [-700, -250, 330, 740, 1130, 1560, 2000].map(x => cloud(x, 650, 2.1, '#cbbff0', '')).join('')
  + [-480, -60, 120, 520, 930, 1350, 1780].map(x => cloud(x, 705, 2.2, '#e4dbfb', '')).join('') + '<path d="M-2000 700H3300V3000H-2000z" fill="#e4dbfb"/></g>';
const bubble = (x, y, s, inner, flip = 1) => `<g transform="translate(${x} ${y}) scale(${s})" class="pop"><path fill="#fff" d="M-110 40a44 44 0 0 1 2-86 62 62 0 0 1 118-28 54 54 0 0 1 92 32 42 42 0 0 1 4 82z"/><circle cx="${flip * 84}" cy="72" r="16" fill="#fff"/><circle cx="${flip * 104}" cy="104" r="9" fill="#fff"/>${inner}</g>`;
const yard = house(260, 560, .95);

const SCENES = {
  title: () => night + moon(300, 150) + ladder(640, 660, 420, 6) + sharif(640, 560, 1, { air: 1, r: -165, l: 30, look: [4, -5] }) + star(742, 170, 1.9, 'glow') + cloudFloor,
  class: () => `<rect x="-2000" y="-2000" width="5300" height="5000" fill="#dff0ea"/><path d="M-2000 560H3300V3000H-2000z" fill="#e8cfa8"/>
    <rect x="470" y="90" width="470" height="210" rx="12" fill="#2f6b5a" stroke="#b9824d" stroke-width="14"/>
    <rect x="1010" y="120" width="130" height="150" rx="8" fill="#9fdcf5" stroke="#fff" stroke-width="12"/>
    ${teacher(340, 650, 1.22)}${sharif(850, 650, 1.02, { l: 145, r: -145, look: [-4, -2], cls: 'hop' })}
    <g transform="translate(1040 660)"><path d="M-110-110H110v24H-110z" fill="#d99a55"/><path d="M-90-86V0M90-86V0" stroke="#8aa0b5" stroke-width="12" stroke-linecap="round"/><path d="M-50-128h100v18H-50z" fill="#e8604c"/></g>
    ${[570, 705, 840].map((x, i) => `<g class="count" data-i="${i}" role="button" tabindex="-1">${`<circle cx="${x}" cy="195" r="62" fill="transparent"/>`}${star(x, 195, 1.55, 'glow')}<text x="${x}" y="211" class="num">${i + 1}</text></g>`).join('')}`,
  home: () => day + house(300, 540, 1.05) + `<path d="M300 540Q420 610 900 690L3000 1040V1700H1900Q380 620 260 540z" fill="#f1dcae"/>` + sharif(720, 668, 1.08, { walk: 1, l: 25, r: -20, hold: '', look: [-4, -3], brow: 4 })
    + bubble(900, 180, 1.15, star(-50, -4, .8) + star(8, -14, .8) + star(66, -2, .8), -1),
  gift: () => day + yard + ladder(1040, 620, 300, 6) + sharif(760, 665, 1.12, { r: -20, l: 82, look: [-5, 1], hold: '' }) + star(640, 470, .95, 'glow') + haneen(500, 665, 1.02, { look: [5, 0], brow: 3 }),
  wish: () => day + yard + ladder(1040, 620, 300, 6) + sharif(780, 665, 1.12, { look: [-5, -1] }) + haneen(510, 665, 1.02, { r: -155, look: [4, -5], brow: 4, rc: 'wave' }) + bubble(690, 190, 1, star(0, -4, 1.5, 'glow')),
  puzzled: () => day + yard + ladder(1040, 620, 300, 6) + sharif(770, 665, 1.12, { r: -158, look: [0, -6], brow: 6, sad: 1 }) + haneen(510, 665, 1.02, { look: [5, -1] }),
  idea: () => day + yard + ladder(1020, 640, 340, 6, 'glowy') + sharif(520, 665, 1.12, { look: [5, 0], brow: 3 }) + haneen(770, 665, 1.02, { r: -95, look: [5, 0], brow: 3, rc: 'wave' }),
  dream: () => `<rect x="-2000" y="-2000" width="5300" height="5000" fill="url(#dusk)"/>` + sharif(450, 1010, 2.5, { closed: 1, brow: 3 })
    + `<g transform="translate(870 290)" class="pop"><circle r="225" fill="#fff"/><circle r="208" fill="url(#night)"/>${star(40, -120, 1.3, 'glow')}<g transform="translate(0 175)">${ladder(0, 0, 230, 5)}${sharif(0, -40, .62, { air: 1, r: -160, l: 25, look: [3, -5] })}</g></g><circle cx="668" cy="470" r="20" fill="#fff"/><circle cx="632" cy="508" r="11" fill="#fff"/>`,
  climb: () => night + moon(280, 140) + `<g id="ladder" role="button" tabindex="0" aria-label="السلم"><rect x="440" y="130" width="400" height="590" fill="transparent"/>${ladder(640, 720, 540, 8, 'glowy')}</g><g id="climber">${sharif(640, 690, .84, { air: 1, l: 150, r: -150, look: [0, -5] })}</g>`
    + `<g id="goal" role="button" tabindex="-1" aria-label="النجمة"><circle cx="760" cy="110" r="80" fill="transparent"/>${star(760, 110, 1.9, 'glow')}</g>` + cloudFloor,
  sky: () => night + moon(900, 170) + cloudFloor + sharif(560, 640, 1.25, { air: 1, r: -110, l: 20, look: [5, -4], brow: 4 }) + star(686, 400, 1.3, 'glow')
    + bubble(300, 210, 1.05, '<text x="0" y="28" class="what">؟</text>'),
  end: () => night + cloudFloor + sharif(730, 660, 1.15, { air: 1, r: -150, rc: 'wave', look: [-2, 0] }) + haneen(520, 660, 1.05, { l: 150, lc: 'wave', look: [2, 0] }),
};

const DEFS = `<defs><linearGradient id="day" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2="720"><stop stop-color="#7fd0f5"/><stop offset=".75" stop-color="#e2f6fd"/></linearGradient>
  <linearGradient id="night" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2="720"><stop stop-color="#1d1a5b"/><stop offset="1" stop-color="#6a4bb5"/></linearGradient>
  <linearGradient id="dusk" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2="720"><stop stop-color="#5b7fd0"/><stop offset="1" stop-color="#f3c6d8"/></linearGradient></defs>`;

// [x, y, العرض, الارتفاع]
const FRAMES = {
  title: [400, 60, 480, 660], class: [205, 60, 975, 660], home: [160, 60, 920, 640], gift: [390, 230, 720, 470],
  wish: [390, 50, 720, 650], puzzled: [390, 230, 720, 470], idea: [400, 230, 690, 470], dream: [260, 50, 850, 670],
  climb: [420, 20, 440, 700], sky: [160, 100, 800, 600], end: [390, 110, 480, 600],
};
export const scene = name => `<svg viewBox="${FRAMES[name].join(' ')}" preserveAspectRatio="xMidYMid meet" aria-hidden="${name === 'climb' || name === 'class' ? 'false' : 'true'}">${DEFS}${SCENES[name]()}</svg>`;

const PICS = {
  star: star(0, 0, 1.7),
  ladder: ladder(0, 62, 124, 5),
  sky: `<circle r="60" fill="#7fd0f5"/>${cloud(-10, -8, .36, '#fff', '')}${cloud(22, 26, .28, '#fff', '')}`,
  case: '<rect x="-62" y="-26" width="124" height="56" rx="18" fill="#27a396"/><path d="M-62-4H62" stroke="#1b7c72" stroke-width="6"/><circle cx="48" cy="-4" r="8" fill="#ffc933"/><path d="M-36-26v-26l9-12 9 12v26z" fill="#f2a93b"/><path d="M2-26v-22l9-12 9 12v22z" fill="#e8604c"/>',
  sweet: '<path d="M-34 0-64-26v52zM34 0l30-26v52z" fill="#f28aa0"/><circle r="36" fill="#e8604c"/><path d="M-22-26Q6 0-14 32M8-34Q34 0 14 32" fill="none" stroke="#fff" stroke-width="8" stroke-linecap="round"/>',
};
export const pic = name => `<svg viewBox="-75 -75 150 150" aria-hidden="true">${PICS[name]}</svg>`;
