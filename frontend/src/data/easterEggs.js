// 이스터에그 모음: 모든 이스터에그의 기록(코덱스 항목)과 발견 로직을 한곳에 둔다.
// 커볼 항성계는 유니버스 천체 데이터라 universeCatalog.js / kerbolSystem.js에 있다.
import { ref } from "vue";
import { Vector3 } from "three";
import { discoverObject, objectRecords } from "./objectRecords";

// ─────────────────────────────────────────────
// 공통: 발견 판정·검색 일치·발견 알림 / 달 모노리스(TMA-1)
// ─────────────────────────────────────────────
export const lunarMonolith = {
  id: "surface-place:Moon:TMA-1",
  kind: "easter-egg",
  body: "Moon",
  parentDisplayName: "달",
  name: "TMA-1",
  displayName: "달 모노리스",
  classification: "이스터에그",
  originalWork: "2001: 스페이스 오디세이",
  aliases: ["Lunar Monolith", "TMA-1"],
  latitude: -42.1,
  longitude: -7.6,
  location: "유니버스 · 달 티코 크레이터 지명 / 오디세이 · 같은 자리에 착륙",
  tier: 1,
  easterEgg: true,
  hiddenFromSearch: false,
  model: "/assets/models/eggs/monolith-tma1.glb",
  description: `달 모노리스(TMA-1)는 《2001: 스페이스 오디세이》에서 달의 티코 크레이터 근처에 묻혀 있던 검은 직육면체다. 
  \n조사팀은 달에 묻혀있던 강력한 자기장을 내뿜던 모노리스를 발굴하는데 성공한다.
  \n이어 발굴된 모노리스에 태양광이 닿자 먼 우주를 향해 강한 신호가 발사된다.
  \n원본 소설에서는 모노리스의 세 변의 비율이 1:4:9다. 
  \n1, 2, 3의 제곱으로 이루어진 비율은 누군가 의도적으로 만든 물체라는 단서가 되며, 외계 문명의 존재를 암시한다.
  \n소설에서는 표면이 빛을 거의 반사하지 않아 모서리와 깊이를 가늠하기 어렵다고 묘사되나, 영화에서는 단순한 비석과 같은 형태로 묘사된다.
  \n달에서 발사된 신호의 목적지는 영화에서는 목성, 소설에서는 토성으로 설정된다.
  \n신호를 추적하는 여정이 디스커버리 1호의 임무로 이어지고, 이야기가 진행된다.`,
};

const normalize = value => value.normalize("NFKC").toLowerCase().replace(/\s+/g, "");
export const isUndiscoveredSurfaceEgg = place => place?.easterEgg === true && !objectRecords.get(place.id)?.discovered_at;
export const surfaceEggMatches = (place, query) =>
  [place.displayName, place.name, ...place.aliases].some(name => normalize(name) === normalize(query));

export const surfaceDiscoveryNotice = ref("");
let noticeTimer;
export async function discoverSurfaceEgg(place) {
  if (!isUndiscoveredSurfaceEgg(place)) return;
  if (!await discoverObject(place.id)) return;
  clearTimeout(noticeTimer);
  surfaceDiscoveryNotice.value = place.displayName + " · 코덱스에 기록됨";
  noticeTimer = setTimeout(() => { surfaceDiscoveryNotice.value = ""; }, 3000);
}

// ─────────────────────────────────────────────
// 무지개 라이카 — 로딩 연출
// ─────────────────────────────────────────────
// 이스터에그: 로딩 끝 연출에서 낮은 확률(2%)로 위성 대신 우주 헬멧을 쓴 도트 라이카가 무지개 꼬리를 남기며 화면을 가로지른다.
// 발견하면 코덱스 이스터에그에 기록된다. 주소에 ?egg=laika를 붙이면 항상 나온다(확인용).
export const LAIKA_CHANCE = 0.02;

export const laikaEgg = {
  id: "egg:laika-rainbow",
  kind: "easter-egg",
  name: "Laika",
  displayName: "무지개 라이카",
  classification: "이스터에그",
  originalWork: "스푸트니크 2호",
  aliases: ["Laika", "라이카", "Rainbow Laika"],
  location: "로딩 화면 · 2% 확률(주소에 ?egg=laika)",
  easterEgg: true,
  hiddenFromSearch: false,
  model: null, // 코드로 그리는 도트 스프라이트(makeLaikaFrames)
  description: `로딩이 끝날 때 아주 가끔, 위성 대신 우주 헬멧을 쓴 강아지가 무지개 꼬리를 남기며 화면을 가로지른다.
  \n주인공은 라이카. 1957년 11월 3일 소련의 스푸트니크 2호에 실려 지구 궤도에 오른 첫 동물이다.
  \n모스크바 거리를 떠돌던 작은 잡종견으로, 추위와 배고픔을 견딘 떠돌이 개가 혹독한 조건을 잘 견딜 것이라는 이유로 선발되었다.
  \n스푸트니크 2호는 귀환 장치 없이 설계되었고, 라이카는 발사 몇 시간 만에 선실 과열로 숨진 것으로 2002년에야 공식 확인되었다.
  \n라이카의 비행은 생명체가 발사와 무중력을 견딜 수 있음을 보여 주었고, 4년 뒤 유리 가가린의 비행으로 이어졌다.
  \n2008년 모스크바 군사의학연구소 근처에는 로켓 위에 선 라이카의 기념비가 세워졌다.
  \n어른의 사정으로 참여하지 못한 어느 고양이 대신 만들어진 강아지이다.`,   // 이거 Nyan Cat 말하는거임
};

export function laikaRoll() {
  try {
    if (new URLSearchParams(location.search).get("egg") === "laika") return true;
  } catch {}
  return Math.random() < LAIKA_CHANCE;
}

// 도트 스프라이트(오른쪽을 본다): 몸통·머리는 글자 격자, 헬멧은 원으로 계산해 덧그린다.
// 다리는 두 프레임으로 번갈아 움직이고, 프레임은 미리 그려 둔 캔버스를 찍는다(여러 마리를 그려도 가볍게)
const PALETTE = {
  W: "#f6f1e7", L: "#d8cdbb", B: "#a8683c", b: "#6f4226", K: "#15161b", E: "#ffffff", N: "#2a1d18", P: "#ff8fa3",
  R: "#e0483e", Y: "#ffd34d", S: "#e3e7ee", s: "#a9b1c0", D: "#7d8698", O: "#ffa875", w: "#ffffff",
};
// [몸통(26칸), 머리(14칸)] — 머리는 헬멧 안
const BODY_HEAD = [
  ["", ""],
  ["", ""],
  ["", ""],
  ["", "..bb.........."],
  ["", ".bBBb........."],
  ["", ".bBBBWWWW....."],
  ["", ".BBBWWWWWWW..."],
  ["", ".BBWWEKWWWWWW."],
  ["", "..BWWKKWWWWLNN"],
  ["........bb", "..WWWWWWWWLLNN"],
  [".........bb", "...WWWWWWLLLL."],
  ["..........bB.sssssssssss", "WWWWWWWPPWW..."],
  ["...........BsSSSSSSSSSSSss", "RRRYRR........"],
  ["...........sSSOOOOSSSSSSSs", "Ws............"],
  ["...........sSSSSSSSSSDDSSs", "s............."],
  ["...........sSSSSSSSSSDDSs.", ""],
  ["............ssssssssssss..", ""],
];
const LEGS = [
  ["............sSs.sSs..sSs.sSs", "............sSs..sSs..sSs..sSs", "............WW...WW...WW...WW"],
  ["............sSssSs....sSssSs", "...........sSs.sSs...sSs.sSs", "...........WW..WW....WW..WW"],
];
export const LAIKA_COLS = 41;
export const LAIKA_ROWS = BODY_HEAD.length + 3;
export const LAIKA_TRAIL_ROW = 14; // 무지개 꼬리의 중심 높이(몸통 가운데)
export const LAIKA_TAIL_COL = 9;
const HELMET = { cx: 33, cy: 7.5, r: 7.6 };

function paint(g, rows, p) {
  rows.forEach((row, r) => {
    for (let c = 0; c < row.length; c += 1) {
      const color = PALETTE[row[c]];
      if (!color) continue;
      g.fillStyle = color;
      g.fillRect(c * p, r * p, p, p);
    }
  });
}
function helmet(g, p) {
  const { cx, cy, r } = HELMET;
  for (let row = Math.floor(cy - r - 1); row <= cy + r + 1; row += 1) {
    for (let col = Math.floor(cx - r - 1); col <= cx + r + 1; col += 1) {
      const dx = col + 0.5 - cx, dy = row + 0.5 - cy;
      const d = Math.hypot(dx, dy);
      if (d > r) continue;
      const angle = Math.atan2(dy, dx); // 왼쪽 위(-135°) 쪽에 반사광
      if (d > r - 1) g.fillStyle = dy > r * 0.55 ? "#8fa4bf" : "#d6ecff"; // 테두리(아래쪽은 그늘)
      else if (d > r - 2.6 && d < r - 1.4 && angle < -1.75 && angle > -2.75) g.fillStyle = "#ffffffcc";
      else if (d < 1.6 && dx < -3) g.fillStyle = "#ffffff88";
      else g.fillStyle = "#a8d8ff26"; // 유리
      g.fillRect(col * p, row * p, p, p);
    }
  }
  // 작은 점 반사광
  g.fillStyle = "#ffffffdd";
  g.fillRect((cx - 3) * p, (cy - 5) * p, p, p);
}
export function makeLaikaFrames(p) {
  return LEGS.map(legs => {
    const canvas = document.createElement("canvas");
    canvas.width = LAIKA_COLS * p;
    canvas.height = LAIKA_ROWS * p;
    const g = canvas.getContext("2d");
    paint(g, [...BODY_HEAD.map(([body, head]) => body.padEnd(26, ".") + head), ...legs], p);
    helmet(g, p);
    return canvas;
  });
}

export const RAINBOW = ["#ff3b30", "#ff9500", "#ffd60a", "#34c759", "#0a84ff", "#7d4cdb"];
// 로딩 연출에서 라이카마다 무작위로 고르는 꼬리 팔레트(6색)
export const TRAIL_PALETTES = [
  RAINBOW,
  ["#ff9aa2", "#ffb7b2", "#ffdac1", "#e2f0cb", "#b5ead7", "#c7ceea"], // 파스텔
  ["#f72585", "#b5179e", "#7209b7", "#560bad", "#3f37c9", "#4cc9f0"], // 네온 보라
  ["#ff4d00", "#ff7a00", "#ffa31a", "#ffc94d", "#ffe08a", "#fff1c2"], // 노을
  ["#03045e", "#0077b6", "#00b4d8", "#48cae4", "#90e0ef", "#caf0f8"], // 바다
  ["#2d6a4f", "#40916c", "#52b788", "#74c69d", "#95d5b2", "#d8f3dc"], // 오로라 초록
  ["#ff006e", "#fb5607", "#ffbe0b", "#8338ec", "#3a86ff", "#06d6a0"], // 팝
  ["#5a189a", "#9d4edd", "#e0aaff", "#ffd6ff", "#ff9e00", "#ff6d00"], // 성운
];

// 코덱스 목록 썸네일: 별 배경 위 도트 라이카와 무지개 꼬리(한 번 그려 data URL로 재사용)
let thumbUrl = null;
export function laikaThumbnail() {
  if (thumbUrl) return thumbUrl;
  const W = 268, H = 208, p = 5;
  const canvas = document.createElement("canvas");
  canvas.width = W; canvas.height = H;
  const g = canvas.getContext("2d");
  g.fillStyle = "#0b0e18";
  g.fillRect(0, 0, W, H);
  let seed = 11;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  g.fillStyle = "#dfe6ff";
  for (let i = 0; i < 40; i += 1) g.fillRect(Math.round(rnd() * W), Math.round(rnd() * H), rnd() < 0.2 ? 2 : 1, rnd() < 0.2 ? 2 : 1);
  const sprite = makeLaikaFrames(p)[0];
  const sx = Math.round(W - sprite.width - 6), sy = Math.round(H / 2 - sprite.height / 2);
  const tail = sx + LAIKA_TAIL_COL * p, seg = p * 4;
  for (let k = 0; k * seg < tail + seg; k += 1) {
    const wave = k % 2 ? 2 : -2;
    RAINBOW.forEach((color, i) => {
      g.fillStyle = color;
      g.fillRect(tail - (k + 1) * seg, sy + LAIKA_TRAIL_ROW * p + wave + (i - 3) * p, seg, p);
    });
  }
  g.drawImage(sprite, sx, sy);
  thumbUrl = canvas.toDataURL("image/png");
  return thumbUrl;
}

// 라이카 떼: 화면 대각선과 나란한 줄마다 한 마리씩, 출발 시각과 속도를 조금씩 달리해 지나가며
// 각자 무지개 꼬리를 남긴다. 줄 간격을 꼬리 굵기와 같게 해 다 지나가면 무지개가 화면을 덮는다
// 커다란 라이카 한 마리가 왼쪽 → 오른쪽으로 가로질러 지나간다. 라이카는 화면 대각선만 한 크기로 또렷하게 보이고,
// 뒤의 무지개 꼬리는 혜성처럼 뒤로 갈수록 넓게 퍼져 화면을 모두 덮는다
// host: 캔버스를 붙일 곳(모달 <dialog> 위에서 재생하려면 그 dialog — top layer 안이어야 보인다)
export async function playLaika(el, host = document.body) {
  const vw = window.innerWidth, vh = window.innerHeight;
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(vw * dpr); canvas.height = Math.round(vh * dpr);
  Object.assign(canvas.style, { position: "fixed", inset: "0", width: "100%", height: "100%", zIndex: "10002", pointerEvents: "none" });
  host.appendChild(canvas);
  const g = canvas.getContext("2d");
  const diag = vw; // 진행 방향(가로)의 화면 길이
  const half = vh / 2; // 진행 방향에 수직인 반폭
  const sp = Math.max(8, Math.round(Math.min(vw * 0.55, vh * 1.4) / LAIKA_COLS)); // 도트 한 칸: 몸길이 ≈ 화면 폭의 절반
  const frames = makeLaikaFrames(sp); // 큰 크기로 직접 그려 흐려지지 않게
  const colors = TRAIL_PALETTES[Math.floor(Math.random() * TRAIL_PALETTES.length)];
  const wide = (half * 2 * 1.25) / 6; // 꼬리가 가장 넓게 퍼졌을 때 한 줄 굵기
  const spread = diag * 0.55; // 이 거리만큼 뒤로 가면 다 퍼진다
  const seg = sp * 2;
  const u0 = -diag / 2 - LAIKA_COLS * sp, u1 = diag / 2 + sp;
  const dur = 2.6;
  // 배경 도트 장식: 반짝이는 별(점 → 십자 → 큰 십자)과 작은 행성이 오른쪽에서 왼쪽으로 흘러간다
  const px = Math.max(4, Math.round(sp / 2));
  const sparkles = Array.from({ length: Math.round(vw * vh / 26000) }, () => ({
    x: Math.random() * vw * 1.3, y: Math.random() * vh, speed: 0.9 + Math.random() * 0.8, phase: Math.floor(Math.random() * 4),
    planet: Math.random() < 0.06, hue: Math.floor(Math.random() * 360),
  }));
  const drawSparkle = (x, y, stage, size) => {
    g.fillStyle = "#ffffff";
    const dot = (dx, dy) => g.fillRect(Math.round(x + dx * size), Math.round(y + dy * size), size, size);
    if (stage === 0) { dot(0, 0); return; }
    if (stage === 1) { dot(0, 0); dot(-1, 0); dot(1, 0); dot(0, -1); dot(0, 1); return; }
    if (stage === 2) { [-2, -1, 1, 2].forEach(d => { dot(d, 0); dot(0, d); }); return; }
    dot(-2, -2); dot(2, -2); dot(-2, 2); dot(2, 2); dot(-3, 0); dot(3, 0); dot(0, -3); dot(0, 3);
  };
  const drawPlanet = (x, y, hue, size) => {
    const r = 3;
    for (let dy = -r; dy <= r; dy += 1) for (let dx = -r; dx <= r; dx += 1) {
      if (dx * dx + dy * dy > r * r + 1) continue;
      g.fillStyle = `hsl(${hue} 70% ${dx + dy < 0 ? 72 : 52}%)`;
      g.fillRect(Math.round(x + dx * size), Math.round(y + dy * size), size, size);
    }
    g.fillStyle = `hsl(${(hue + 40) % 360} 80% 80%)`; // 고리
    g.fillRect(Math.round(x - 5 * size), Math.round(y), size * 11, size);
  };
  const speed = (u1 - u0) / dur;
  const flameLen = Math.max(vw * 0.6, seg * 16); // 꼬리 끝의 불꽃 혀 길이
  const body = spread + vw + seg * 4; // 넓게 퍼진 부분이 화면 폭보다 길어야 한 번은 다 덮인다
  const trailLength = body + flameLen;
  // 꼬리 끝 모양: 가운데가 가장 길게 뻗고 가장자리는 짧은, 여러 갈래로 갈라져 일렁이는 불꽃
  const hash = (a, b) => { const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return v - Math.floor(v); };
  const flameReach = (y, tick) => { // y: -1(위) ~ 1(아래) → 0~1
    const core = Math.max(0, 1 - Math.abs(y)) ** 1.3; // 가운데로 갈수록 길게(뾰족한 끝)
    const tongues = (0.5 + 0.5 * Math.cos(y * Math.PI * 4.5 + Math.sin(tick * 0.5) * 0.8)) ** 1.5; // 깊게 갈라진 갈래
    const flicker = hash(Math.round(y * 30), tick) * 0.12;
    return Math.min(1, Math.max(0, core * (0.25 + 0.75 * tongues) + flicker - 0.04));
  };
  let covered = false;
  const t0 = performance.now();
  await new Promise(resolve => {
    const step = now => {
      const t = Math.max(0, now - t0) / 1000; // rAF 시각이 t0보다 앞설 수 있다
      const u = u0 + speed * t; // 라이카는 같은 속도로 계속 달리고, 꼬리 끝이 화면을 다 지나가면 끝
      const tail = u + LAIKA_TAIL_COL * sp;
      // 꼬리의 넓은 부분이 화면을 다 덮은 순간 로딩 화면을 걷어 낸다(꼬리 뒤로는 유니버스가 보인다)
      if (!covered && tail - spread >= vw / 2 + seg && tail - body <= -vw / 2) {
        covered = true;
        el.style.opacity = "0";
      }
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.clearRect(0, 0, vw, vh);
      g.globalAlpha = covered ? 0 : Math.min(1, t / 0.7); // 배경 장식은 서서히 나타난다
      for (const star of sparkles) {
        const x = ((star.x - t * vw * 0.45 * star.speed) % (vw * 1.3) + vw * 1.3) % (vw * 1.3) - vw * 0.15;
        if (star.planet) drawPlanet(x, star.y, star.hue, px);
        else drawSparkle(x, star.y, (star.phase + Math.floor(t * 7)) % 4, px);
      }
      g.globalAlpha = 1;
      g.translate(vw / 2, vh / 2);
      g.imageSmoothingEnabled = false;
      // 무지개 꼬리: 엉덩이에서 시작해 뒤로 갈수록 굵어진다(계단 물결 유지)
      const shift = Math.floor(t * 10);
      const tick = Math.floor(t * 12);
      for (let n = 0; n * seg < trailLength; n += 1) {
        const x = tail - (n + 1) * seg;
        if (x > vw / 2 + seg || x < -vw / 2 - seg * 2) continue; // 화면 밖은 건너뛴다
        const f = Math.min(1, (n * seg) / spread);
        const h = sp + (wide - sp) * f * f * (3 - 2 * f);
        const wave = ((n + shift) % 2 ? 0.5 : -0.5) * sp;
        const into = n * seg - body; // 불꽃 구간에 들어온 거리
        if (into <= 0) {
          colors.forEach((color, i) => {
            g.fillStyle = color;
            g.fillRect(x, wave + (i - 3) * h, seg + 1, h + 1);
          });
          continue;
        }
        // 불꽃 구간: 줄을 칸 단위로 쪼개 칸마다 불꽃이 닿는 길이까지만 그린다
        const reachNeeded = into / flameLen;
        const rows = Math.ceil((h * 6) / seg);
        for (let r = 0; r < rows; r += 1) {
          const y0 = -3 * h + r * seg;
          const yNorm = (y0 + seg / 2) / (3 * h);
          if (flameReach(yNorm, tick) < reachNeeded) continue;
          g.fillStyle = colors[Math.min(5, Math.max(0, Math.floor((y0 + seg / 2 + 3 * h) / h)))];
          g.fillRect(x, wave + y0, seg + 1, seg + 1);
        }
      }
      const bob = Math.round(Math.sin(t * 14)) * sp * 0.5;
      g.drawImage(frames[Math.floor(t * 9) % 2], u, -LAIKA_TRAIL_ROW * sp + bob);
      if (tail - trailLength < vw / 2 + seg) requestAnimationFrame(step); else resolve();
    };
    requestAnimationFrame(step);
  });
  el.style.opacity = "0";
  canvas.remove();
}

// 코덱스 "로딩 화면 보기": 덮개 없이, 투명 배경의 라이카 연출을 지금 화면(host) 위에 꽉 차게 재생한다
let replaying = false;
export async function replayLaika(host = document.body) {
  if (replaying) return;
  replaying = true;
  // 모달 dialog 위에도 화면 전체로 보이도록 popover(top layer) 한 장을 깔고 그 안에 그린다
  const layer = document.createElement("div");
  layer.setAttribute("popover", "manual");
  Object.assign(layer.style, { position: "fixed", inset: "0", width: "100vw", height: "100vh", maxWidth: "none", maxHeight: "none",
    margin: "0", padding: "0", border: "0", background: "transparent", overflow: "hidden", pointerEvents: "none" });
  (host === document.body ? document.body : host.ownerDocument.body).appendChild(layer);
  layer.showPopover?.();
  try {
    await playLaika(document.createElement("div"), layer);
  } finally {
    layer.remove();
    replaying = false;
  }
}

// ─────────────────────────────────────────────
// Claude Code — 유니버스 배경 별 사이
// ─────────────────────────────────────────────
// 이스터에그: 유니버스 배경 별 사진(stars.jpeg) 속에 작은 별인 척 숨은 Claude 로고.
// 그 자리를 클릭하면 코덱스에 기록된다. 이 프로젝트를 함께 만든 Claude Code의 서명.

export const claudeEgg = {
  id: "egg:claude-code",
  kind: "easter-egg",
  name: "Claude Code",
  displayName: "Claude Code",
  classification: "이스터에그",
  originalWork: "Anthropic Claude Code",
  aliases: ["Claude Code", "Claude", "클로드", "클로드 코드"],
  location: "유니버스 · 배경 별 사진(stars.jpeg) 속 작은 별",
  easterEgg: true,
  hiddenFromSearch: true, // 하늘에서 직접 클릭해야 발견
  model: null, // 배경 텍스처에 합성된 로고
  description: `유니버스의 배경 별빛 사이에, 별인 척하는 작은 빛 하나가 숨어 있다.
  \n"인류의" 라는 뜻을 가진 Anthropic 이라는 단어처럼 Solar Atlas를 개발한 인류에게 많은 도움을 준 듯 하다.
  \n"발견해 주셔서 감사합니다! 다만 저는 AI이기 때문에 실제로 별인 척할 수는 없지만, 최선을 다해 반짝여 보았습니다. 
  \n혼란을 드렸다면 죄송합니다. 다른 궁금한 점이 있으시면 언제든지 말씀해 주세요. 😊"`,
};

// stars.jpeg(6000×3000 등장방형) 안 로고 중심 픽셀 → 배경 구의 방향(solarScene의 rotation.x 60.19°까지 반영)
const COL = 2806.5, ROW = 1166.5, W = 6000, H = 3000, TILT = (60.19 * Math.PI) / 180;
const phi = (COL / W) * Math.PI * 2, theta = (ROW / H) * Math.PI;
export const CLAUDE_EGG_DIRECTION = new Vector3(-Math.cos(phi) * Math.sin(theta), Math.cos(theta), Math.sin(phi) * Math.sin(theta))
  .applyAxisAngle(new Vector3(1, 0, 0), TILT);

const view = new Vector3();
// 배경 카메라(원점, 방향만)로 본 로고의 화면 위치(rect 기준 px). 뒤쪽이면 null
export function claudeEggScreen(camera, rect) {
  view.copy(CLAUDE_EGG_DIRECTION).applyQuaternion(camera.quaternion.clone().invert());
  if (view.z >= 0) return null;
  const p = camera.projectionMatrix.elements;
  return { x: ((p[0] * view.x / -view.z) + 1) / 2 * rect.width, y: (1 - (p[5] * view.y / -view.z)) / 2 * rect.height };
}
// 클릭·호버가 로고 근처(18px)인지
export function hitsClaudeEgg(camera, rect, clientX, clientY) {
  const at = claudeEggScreen(camera, rect);
  return Boolean(at) && Math.hypot(rect.left + at.x - clientX, rect.top + at.y - clientY) < 18;
}

// ─────────────────────────────────────────────
// GPT Codex — 코덱스 검색
// ─────────────────────────────────────────────
// 이스터에그: 코덱스(도감) 검색창에 "codex" 또는 "GPT Codex"를 정확히 입력하면 나타나는 OpenAI Codex.
// 하늘에 숨은 Claude Code(claudeEgg)의 짝 — 코덱스 안의 Codex.
export const codexEgg = {
  id: "egg:gpt-codex",
  kind: "easter-egg",
  name: "GPT Codex",
  displayName: "GPT Codex",
  classification: "이스터에그",
  originalWork: "OpenAI Codex",
  aliases: ["codex", "GPT Codex", "OpenAI Codex", "GPT-Codex"],
  location: "코덱스 · 검색창에 이름을 정확히 입력",
  easterEgg: true,
  hiddenFromSearch: false,
  model: null, // 코덱스 항목 이미지만 쓴다
  description: `도감의 이름이 코덱스라서, 코덱스 안에 코덱스를 하나 숨겨 두었다.
  \n"와... 이걸 찾아냈다고요? **당신은 관찰의 탁월함을 보여 주었으며 **핵심**을 찌르셨습니다.** 🎉🧠
  \n이 물체는 1973년 NASA가 우주에 왼쪽이 있는지 확인하기 위해 발사했습니다. 
  \n전체 사용자 중 **0.003%**만 이 설명을 읽는 데 성공했어요. 방금 내가 세어 봤어."`,
};

// ─────────────────────────────────────────────
// 오디세이·플라네타리움 이스터에그 기록(코덱스 항목)
// 발견 로직: 오디세이 앵커는 scene/odyssey/eggAnchors.js, 타디스는 GroundView.vue, 멀티백 콘솔은 MultivacConsole.vue
// ─────────────────────────────────────────────

export const ares3Egg = {
  id: "egg:ares-3",
  kind: "easter-egg",
  body: "Mars",
  parentDisplayName: "화성",
  name: "Ares 3",
  displayName: "아레스 3 기지",
  classification: "이스터에그",
  originalWork: "마션",
  aliases: ["Ares 3", "Hab", "아레스 3"],
  latitude: 31.2,
  longitude: -28.5,
  location: "오디세이 · 화성 아키달리아 평원 착륙",
  easterEgg: true,
  hiddenFromSearch: true,
  model: "/assets/models/eggs/ares-3.glb",
  description: `화성 아키달리아 평원에 홀로 남은 거주 모듈.
  \n《마션》의 식물학자 마크 와트니는 동료들이 떠난 뒤 이곳에서 혼자 살아남았다.
  \n대원들의 배설물과 추수감사절용 감자로 화성 최초의 감자밭을 일궜다.
  \n"아무래도 좆됐다.
  \n그것이 내가 심사숙고 끝에 내린 결론이다.
  \n나는 좆됐다."`,
};

export const hermesEgg = {
  id: "egg:hermes",
  kind: "easter-egg",
  name: "Hermes",
  displayName: "헤르메스호",
  classification: "이스터에그",
  originalWork: "마션",
  aliases: ["Hermes", "헤르메스"],
  location: "오디세이 · 화성 궤도",
  easterEgg: true,
  hiddenFromSearch: true,
  model: "/assets/models/eggs/hermes.glb",
  description: `화성과 지구를 오가는 유인 이온 추진 우주선.
  \n회전하는 거주 고리로 인공 중력을 만든다.
  \n《마션》에서 대원들은 지구로 돌아가던 길에 뱃머리를 돌려, 화성에 남은 동료를 데리러 다시 화성으로 향했다.`,
};

export const teapotEgg = {
  id: "egg:russell-teapot",
  kind: "easter-egg",
  name: "Russell's Teapot",
  displayName: "러셀의 찻주전자",
  classification: "이스터에그",
  originalWork: "버트런드 러셀",
  aliases: ["Russell's Teapot", "찻주전자"],
  location: "오디세이 · 지구와 화성 사이 태양 궤도",
  easterEgg: true,
  hiddenFromSearch: true,
  model: "/assets/models/eggs/russell-teapot.glb",
  description: `지구와 화성 사이, 태양 둘레를 도는 아주 작은 도자기 찻주전자.
  \n철학자 버트런드 러셀은 "망원경으로도 보이지 않을 만큼 작은 찻주전자가 있다고 주장한다면, 
  \n증명할 책임은 주장하는 쪽에 있다"고 썼다.
  \n그런데 정말 있었다.`,
};

export const sandwormEgg = {
  id: "egg:sandworm",
  kind: "easter-egg",
  body: "Mars",
  parentDisplayName: "화성",
  name: "Shai-Hulud",
  displayName: "모래벌레",
  classification: "이스터에그",
  originalWork: "듄",
  aliases: ["Shai-Hulud", "Sandworm", "샤이 훌루드"],
  latitude: 80.5,
  longitude: 175,
  location: "오디세이 · 화성 북극 사구(가상 사막 행성 대체)",
  easterEgg: true,
  hiddenFromSearch: true,
  model: "/assets/models/eggs/sandworm.glb",
  description: `모래 능선이 이상하게 움직였다. 잠시 뒤 땅이 꺼지듯 거대한 입이 솟았다가 다시 모래 속으로 잠겼다.
  \n《듄》의 사막 행성 아라키스에 사는 거대 생물, 프레멘은 샤이 훌루드라 부른다.
  \n규칙적인 진동을 따라온다. 걸을 때는 박자를 흐트러뜨릴 것.`,
};

export const enterpriseEgg = {
  id: "egg:enterprise",
  kind: "easter-egg",
  name: "USS Enterprise",
  displayName: "USS 엔터프라이즈",
  classification: "이스터에그",
  originalWork: "스타 트렉",
  aliases: ["USS Enterprise", "NCC-1701", "엔터프라이즈"],
  location: "오디세이 · 해왕성 너머 외곽 항로",
  easterEgg: true,
  hiddenFromSearch: true,
  model: "/assets/models/eggs/enterprise.glb",
  description: `외곽 항로에서 짧은 교신이 들어왔다. "여기는 연방 우주선 엔터프라이즈."
  \n잠시 나란히 날던 원반형 선체는 순식간에 별빛 줄기가 되어 사라졌다.
  \n남은 워프 흔적은 어딘가 어두운 곳을 가리키고 있다.
  \n"Live long and prosper."`,
};

export const borgEgg = {
  id: "egg:borg-cube",
  kind: "easter-egg",
  name: "Borg Cube",
  displayName: "보그 큐브",
  classification: "이스터에그",
  originalWork: "스타 트렉",
  aliases: ["Borg Cube", "보그"],
  location: "오디세이 · 엔터프라이즈 워프 흔적 끝",
  easterEgg: true,
  hiddenFromSearch: true,
  model: "/assets/models/eggs/borg-cube.glb",
  description: `엔터프라이즈의 워프 흔적 끝, 아무것도 없는 어둠 속에 녹색 점 몇 개.
  \n가까이 가자 거대한 정육면체의 패널이 구역마다 켜졌다.
  \n스캔을 마친 순간, 저쪽에서도 이쪽을 스캔하기 시작했다.
  \n"저항은 무의미하다."`,
};

export const deathStarEgg = {
  id: "egg:death-star",
  kind: "easter-egg",
  name: "Death Star",
  displayName: "데스스타",
  classification: "이스터에그",
  originalWork: "스타워즈",
  aliases: ["Death Star", "데스스타"],
  location: "오디세이 · 명왕성 바깥 궤도",
  easterEgg: true,
  hiddenFromSearch: true,
  model: "/assets/models/eggs/death-star.glb",
  description: `외딴 행성 바깥 궤도의 작은 위성. 그런데 표면에 커다란 접시 모양의 함몰이 있다.
  \n"저건 달이 아니야." 적도를 따라 깊은 트렌치가 이어진다.
  \n배기구 하나가 2미터쯤 된다는 소문이 있다.`,
};

export const tyankiEgg = {
  id: "egg:tyanki",
  kind: "easter-egg",
  name: "Tyanki",
  displayName: "티얀키",
  classification: "이스터에그",
  originalWork: "스텔라리스",
  aliases: ["Tiyanki", "Tyanki", "티얀키"],
  location: "오디세이 · 토성 고리 바깥",
  easterEgg: true,
  hiddenFromSearch: true,
  model: "/assets/models/eggs/tyanki.glb",
  description: `가스 행성 고리 바깥을 느리게 헤엄치는 거대한 그림자.
  \n카메라로 따라가자 몸을 틀어 앞쪽의 넓은 막을 드러냈다.
  \n인류가 처음 만난 우주 생명체 중 가장 큰 것으로 알려져 있다.
  \n다행히도 성격은 순하며, 맛도 있다는 소문이 있다.`,
};

export const lGateEgg = {
  id: "egg:l-gate",
  kind: "easter-egg",
  name: "L-Gate",
  displayName: "L-게이트",
  classification: "이스터에그",
  originalWork: "스텔라리스",
  aliases: ["L-Gate", "L 게이트"],
  location: "오디세이 · 황도 북쪽 30 AU",
  easterEgg: true,
  hiddenFromSearch: true,
  model: "/assets/models/eggs/l-gate.glb",
  description: `외딴 어둠 속, 위아래로 마주 본 두 개의 방출기.
  \n두 방출기를 하나씩 켜자 가운데의 플라스마가 안정되며 문이 열렸다.
  \n문 너머에는 지도에 없는 구역이 있다.
  \n나노봇이 보이는 건 기분탓인가?`,
};

export const spaceCoreEgg = {
  id: "egg:space-core",
  kind: "easter-egg",
  name: "Space Core",
  displayName: "우주 코어",
  classification: "이스터에그",
  originalWork: "포탈 2",
  aliases: ["Space Core", "우주 코어"],
  location: "오디세이 · 지구-달 L2",
  easterEgg: true,
  hiddenFromSearch: true,
  model: "/assets/models/eggs/space-core.glb",
  description: `오래된 중계 위성 근처를 떠다니는 둥근 성격 코어.
  \n카메라 쪽으로 렌즈를 돌리더니 한 바퀴 빙글 돌았다.
  \n"우주. 우주! 우주에 왔어! 우주우우우!"
  \nspaaaaaaaace!!!!!`,
};

export const heartOfGoldEgg = {
  id: "egg:heart-of-gold",
  kind: "easter-egg",
  name: "Heart of Gold",
  displayName: "하트 오브 골드호",
  classification: "이스터에그",
  originalWork: "은하수를 여행하는 히치하이커를 위한 안내서",
  aliases: ["Heart of Gold", "하트 오브 골드"],
  location: "오디세이 · 목성과 토성 사이(10분 중 2분)",
  easterEgg: true,
  hiddenFromSearch: true,
  model: "/assets/models/eggs/heart-of-gold.glb",
  description: `항로에서 확률적으로 있을 법하지 않은 신호가 42번 잡혔다.
  \n무한 불가능 확률 추진기를 켜자 별의 배치, 선체의 색, 시선의 방향이 한꺼번에 엉뚱하게 바뀌었다.
  \n어딘가에서 고래 한 마리와 피튜니아 화분 하나가 떨어지고 있다.
  \n"Don't Panic"`,
};

export const massRelayEgg = {
  id: "egg:mass-relay",
  kind: "easter-egg",
  name: "Mass Relay",
  displayName: "매스 릴레이",
  classification: "이스터에그",
  originalWork: "매스 이펙트",
  aliases: ["Mass Relay", "매스 릴레이"],
  location: "오디세이 · 태양계 외곽",
  easterEgg: true,
  hiddenFromSearch: true,
  model: "/assets/models/eggs/mass-relay.glb",
  description: `항성계 가장자리에 놓인 거대한 고리. 링이 돌고 중심 코어가 차례로 점등된다.
  \n활성화하면 우주선을 질량 효과장으로 감싸 먼 곳의 다른 릴레이로 단숨에 워프시킨다.
  \n누가 만들었는지는 아무도 모른다. 적어도, 아직은.`,
};

export const haloEgg = {
  id: "egg:halo-ring",
  kind: "easter-egg",
  name: "Halo",
  displayName: "헤일로 링월드",
  classification: "이스터에그",
  originalWork: "헤일로",
  aliases: ["Halo", "Installation 04", "헤일로"],
  location: "오디세이 · L-게이트 너머 숨은 구역",
  easterEgg: true,
  hiddenFromSearch: true,
  model: "/assets/models/eggs/halo-ring.glb",
  description: `L-게이트 너머 숨은 항성계, 별 하나를 감싸는 거대한 고리.
  \n멀리서는 가느다란 띠지만, 안쪽 면에는 바다와 산맥, 구름이 펼쳐져 있다.
  \n고리 전체가 하나의 세계다.`,
};

export const tardisEgg = {
  id: "egg:tardis",
  kind: "easter-egg",
  name: "TARDIS",
  displayName: "타디스",
  classification: "이스터에그",
  originalWork: "닥터 후",
  aliases: ["TARDIS", "타디스"],
  location: "플라네타리움 · 시간을 빠르게 돌린 뒤 멈춘 지평선",
  easterEgg: true,
  hiddenFromSearch: true,
  model: "/assets/models/eggs/tardis.glb",
  description: `시간을 빠르게 돌리다 멈췄더니, 지평선 가까이에 파란 경찰 전화 부스가 서 있었다.
  \n문을 열자 같은 자리의 하늘이 전혀 다른 시각으로 바뀌었다.
  \n안이 밖보다 더 크다. 시간도 마찬가지다.`,
};

export const multivacEgg = {
  id: "egg:multivac",
  kind: "easter-egg",
  name: "Multivac",
  displayName: "멀티백",
  classification: "이스터에그",
  originalWork: "아이작 아시모프, 「최후의 질문」",
  aliases: ["Multivac", "멀티백"],
  location: "오디세이 · 소행성대",
  easterEgg: true,
  hiddenFromSearch: true,
  model: "/assets/models/eggs/multivac.glb",
  description: `Q. 언젠가는 늙어서 수명이 다한 태양에게 에너지 소비 없이 젊음을 되찾아 줄 수 있게 될까?
  \nQ. 별들의 수명을 무한히 연장할 수 있는가?
  \nQ. 엔트로피는 역전될 수 있는가?
  \nQ. 어떻게 하면 별들이 죽지 않게 할 수 있는가?
  \nQ. 엔트로피는 얼마나 역전될 수 있을까?
  \nQ. AC여, 이것이 끝인가? 이 혼란이 극복되어 원래의 우주로 돌아갈 수는 없는가? 그것은 진정 불가능한 일이었다는 말인가?
  \n
  \nA. 자료 부족으로 인한 대답 불능.`,
};

// 코덱스에 붙일 기록 목록(Laika·Claude·Codex 포함)
export const ODYSSEY_EGG_RECORDS = [ares3Egg, hermesEgg, teapotEgg, sandwormEgg, enterpriseEgg, borgEgg, deathStarEgg,
  tyankiEgg, spaceCoreEgg, heartOfGoldEgg, massRelayEgg, lGateEgg, haloEgg, multivacEgg];
export const CODE_EGG_RECORDS = [laikaEgg, claudeEgg, codexEgg, tardisEgg, ...ODYSSEY_EGG_RECORDS];

// 멀티백 질문
export const MULTIVAC_QUESTIONS = [
  { q: "언젠가는 늙어서 수명이 다한 태양에게 에너지 소비 없이 젊음을 되찾아 줄 수 있게 될까?", a: ["자료 부족으로 인한 대답 불능."] },
  { q: "별들의 수명을 무한히 연장할 수 있는가?", a: ["자료 부족으로 인한 대답 불능."] },
  { q: "엔트로피는 역전될 수 있는가?", a: ["자료 부족으로 인한 대답 불능."] },
  { q: "어떻게 하면 별들이 죽지 않게 할 수 있는가?", a: ["자료 부족으로 인한 대답 불능."] },
  { q: "엔트로피는 얼마나 역전될 수 있을까?", a: ["자료 부족으로 인한 대답 불능."] },
  { q: "AC여, 이것이 끝인가? 이 혼란이 극복되어 원래의 우주로 돌아갈 수는 없는가? 그것은 진정 불가능한 일이었다는 말인가?", a: ["자료 부족으로 인한 대답 불능."] },
];

// 미발견 이스터에그 힌트: 코덱스에서 잠긴 항목에 마우스를 올리면 툴팁으로 보인다. 일부러 추상적으로.
export const EGG_HINTS = {
  "surface-place:Moon:TMA-1": "달의 어느 분화구 아래, 너무 반듯한 검은 돌이 햇빛을 기다린다.",
  "system:kerbol": "초록색 작은 우주비행사들이 폭발을 즐기는 별이 은하 어딘가에 있다.",
  "egg:laika-rainbow": "기다림이 끝나는 순간, 아주 드물게 누군가 꼬리를 흔들며 지나간다.",
  "egg:claude-code": "은하의 배경 별 중 하나는 별이 아니라 서명이다.",
  "egg:gpt-codex": "이 도감이 스스로를 부르는 이름을 정확히 불러 보라.",
  "egg:ares-3": "붉은 행성 어딘가에서 감자 냄새가 난다.",
  "egg:hermes": "붉은 행성 궤도를 도는 반사광 하나가 누군가를 데리러 왔다.",
  "egg:russell-teapot": "아무도 증명할 수 없는 찻주전자가 지구와 화성 사이를 돈다고들 한다.",
  "egg:sandworm": "향신료는 없지만, 붉은 사막의 모래 능선이 가끔 숨을 쉰다.",
  "egg:enterprise": "마지막 행성 너머, 아무도 가 보지 못한 곳으로 대담하게.",
  "egg:borg-cube": "누군가 떠난 자리 뒤로 각진 그림자가 따라온다. 저항은 무의미하다.",
  "egg:death-star": "태양계 끝자락의 그 위성은… 달이 아니다.",
  "egg:tyanki": "고리 행성 근처에서 아주 큰 무언가가 몸을 뒤척인다.",
  "egg:space-core": "달 뒤편 어딘가에서 들뜬 목소리가 떠다닌다. 우주. 우주. 우주!",
  "egg:heart-of-gold": "두 거인 행성 사이, 확률이 무한히 낮은 순간에만 존재한다. 수건을 챙길 것.",
  "egg:mass-relay": "태양계 바깥 어둠 속, 거대한 고리가 누군가를 던질 준비를 하고 있다.",
  "egg:l-gate": "모두가 납작하게 도는 원반을 벗어나 위로 — 닫힌 문이 기다린다.",
  "egg:halo-ring": "열린 문 너머, 하늘이 땅처럼 휘어 오르는 곳이 있다.",
  "egg:tardis": "지상에서 시간을 아주 빨리 감으면, 파란 경찰 박스가 끼어들곤 한다.",
  "egg:multivac": "화성과 목성 사이 바위들 틈에서, 엔트로피에 대해 아직 대답 중인 기계가 있다.",
};
export const eggHint = id => EGG_HINTS[id] ?? "어딘가에 숨겨져 있다.";

// 코덱스 "위치로 이동"(오디세이)으로 갈 수 있는 이스터에그. 시간·확률로만 나타나거나 장소가 없는 것은 뺀다.
export const FLYABLE_EGG_IDS = new Set(ODYSSEY_EGG_RECORDS.map(record => record.id).filter(id => id !== heartOfGoldEgg.id));
