import {
  AdditiveBlending, AmbientLight, BoxGeometry, BufferGeometry, CanvasTexture, ConeGeometry, DirectionalLight, Float32BufferAttribute,
  Group, LinearFilter, Raycaster, Vector2, LineBasicMaterial, Line, LineLoop, LineSegments, Mesh, MeshBasicMaterial, PerspectiveCamera,
  LinearEncoding, Plane, Scene, SphereGeometry, sRGBEncoding, Vector3,
} from "three";
import { GLTFLoader, mergeBufferGeometries } from "three-stdlib";
import { assetUrl } from "../../assetUrl";
import { isSuperLowQuality } from "../../data/preferences";
import { CABIN_VIEW } from "./shipLayers";
import { computeQuadMatrix3d, extractUvCorners } from "./cockpitProjection";

// 3D 조종석의 사각형 계기판 5종은 2D 캔버스 재업로드 대신 100% 네이티브 HTML 패널을 원근 투영한다.
const HYBRID_SCREENS = new Set(["Info", "Speed", "Destination", "Range", "Music"]);
const _projWorld = new Vector3();
const _projView = new Vector3();

// Atlas V 조종석. 모델은 scripts/blender/build_atlas_v.py로 생성한다.
// 조종사 눈이 원점, 기수 방향이 -Z. Screen_* 면에는 캔버스로 계기 내용을 그린다.
// 조종석 모델은 메시가 500개 남짓인데 재질은 13개뿐이다. 움직이지 않는 메시를 재질별로 합쳐
// 드로 콜을 수백 개에서 수십 개로 줄인다(저사양 GPU에서 조종석만 1.5 ms 가까이 쓰던 부분).
// 화면(Screen_*)은 캔버스 텍스처를 따로 쓰므로 그대로 둔다.
function mergeStaticMeshes(model) {
  model.updateMatrixWorld(true);
  const toModel = model.matrixWorld.clone().invert();
  const groups = new Map();
  model.traverse((object) => {
    if (!object.isMesh || object.isSkinnedMesh || object.morphTargetInfluences) return;
    if (/^Screen_/.test(object.name) || Array.isArray(object.material)) return;
    const geometry = object.geometry;
    const key = `${object.material.uuid}|${Object.keys(geometry.attributes).sort().join(",")}|${geometry.index ? 1 : 0}`;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(object);
  });
  for (const meshes of groups.values()) {
    if (meshes.length < 2) continue;
    const geometries = meshes.map((mesh) => mesh.geometry.clone().applyMatrix4(toModel.clone().multiply(mesh.matrixWorld)));
    const merged = mergeBufferGeometries(geometries, false);
    geometries.forEach((geometry) => geometry.dispose());
    if (!merged) continue;
    const mesh = new Mesh(merged, meshes[0].material);
    mesh.name = `merged_${meshes[0].name}`;
    mesh.renderOrder = meshes[0].renderOrder;
    for (const original of meshes) {
      original.parent?.remove(original);
      original.geometry.dispose();
    }
    model.add(mesh);
  }
}

const MODEL = "/assets/models/odyssey/atlas-v.glb";
const HOLO_RADIUS = 0.085;
const FONT = "Pretendard, 'Segoe UI', system-ui, sans-serif";
const MONO = "'JetBrains Mono', Consolas, monospace";
// 3D 조종석 텍스트 시인성 향상을 위해 전경/라벨 명도를 높인다.
const C = { bg: "#061420", bg2: "#0b2030", label: "#8cd9ee", text: "#f4fbff", soft: "#c6e4ef", accent: "#ffb877", orange: "#ff9a4a", cyan: "#5fd4f0", dim: "#18324a" };

const km = (value) => {
  if (!Number.isFinite(value)) return "—";
  if (value >= 1.496e8 * 0.1) return `${(value / 1.496e8).toLocaleString("ko-KR", { maximumFractionDigits: 3 })} AU`;
  return `${Math.round(value).toLocaleString("ko-KR")} km`;
};
// 지면까지: 10 km 아래는 m 단위로
const groundText = (value) => value < 10 ? `${Math.max(0, Math.round(value * 1000)).toLocaleString("ko-KR")} m` : km(value);
const seconds = (value) => value >= 60 ? `${Math.floor(value / 60)}분 ${Math.round(value % 60)}초` : `${Math.round(value)}초`;

function fit(ctx, text, maxWidth) {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let cut = text;
  while (cut.length > 1 && ctx.measureText(cut + "…").width > maxWidth) cut = cut.slice(0, -1);
  return cut + "…";
}

// 조종석 6개 계기판 캔버스에서 매 프레임 그라데이션·스캔라인을 새로 그리지 않고 오프스크린 캐시를 재사용한다.
const bgCache = new Map();
function frame(ctx, w, h, title, tint = C.bg) {
  const key = `${w}x${h}|${tint}`;
  let cached = bgCache.get(key);
  if (!cached && typeof document !== "undefined") {
    const bgCanvas = document.createElement("canvas");
    bgCanvas.width = w;
    bgCanvas.height = h;
    const bgCtx = bgCanvas.getContext("2d");
    if (bgCtx) {
      const gradient = bgCtx.createLinearGradient(0, 0, 0, h);
      gradient.addColorStop(0, C.bg2);
      gradient.addColorStop(1, tint);
      bgCtx.fillStyle = gradient;
      bgCtx.fillRect(0, 0, w, h);
      bgCtx.fillStyle = "rgba(95, 212, 240, 0.035)";
      for (let y = 0; y < h; y += 4) bgCtx.fillRect(0, y, w, 1);
      cached = bgCanvas;
      bgCache.set(key, cached);
    }
  }
  if (cached) {
    ctx.drawImage(cached, 0, 0);
  } else {
    const gradient = ctx.createLinearGradient(0, 0, 0, h);
    gradient.addColorStop(0, C.bg2);
    gradient.addColorStop(1, tint);
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = "rgba(95, 212, 240, 0.05)";
    for (let y = 0; y < h; y += 4) ctx.fillRect(0, y, w, 1);
  }
  if (title) {
    ctx.fillStyle = C.label;
    ctx.font = `500 ${h * 0.085}px ${FONT}`;
    ctx.textBaseline = "top";
    ctx.fillText(title, w * 0.06, h * 0.07);
    ctx.fillStyle = C.dim;
    ctx.fillRect(w * 0.06, h * 0.19, w * 0.88, 2);
  }
}

function bar(ctx, x, y, width, height, value, color) {
  ctx.fillStyle = C.dim;
  ctx.fillRect(x, y, width, height);
  ctx.fillStyle = color;
  ctx.fillRect(x, y, width * Math.max(0, Math.min(1, value)), height);
}

const DRAW = {
  Info(ctx, w, h, t) {
    frame(ctx, w, h, "천체 정보");
    const body = t.focus;
    if (!body) {
      ctx.fillStyle = C.soft;
      ctx.font = `400 ${h * 0.1}px ${FONT}`;
      ctx.fillText("주변에 천체가 없어요", w * 0.06, h * 0.3);
      return;
    }
    ctx.fillStyle = C.text;
    ctx.font = `600 ${h * 0.17}px ${FONT}`;
    ctx.fillText(fit(ctx, body.name, w * 0.88), w * 0.06, h * 0.26);
    ctx.fillStyle = C.label;
    ctx.font = `400 ${h * 0.09}px ${FONT}`;
    ctx.fillText(fit(ctx, body.kind || "", w * 0.88), w * 0.06, h * 0.47);
    const scan = body.scan;
    // 스캔 중이거나 스캔한 천체: 실제 자료가 한 줄씩 열린다
    if (scan && scan.progress > 0) {
      ctx.font = `400 ${h * 0.068}px ${FONT}`;
      const rows = scan.rows;
      rows.forEach(([label, value], index) => {
        const y = h * (0.58 + index * 0.085);
        if (!scan.scanned && scan.progress < (index + 1) / (rows.length + 1)) {
          ctx.fillStyle = C.dim;
          ctx.fillRect(w * 0.06, y + h * 0.015, w * 0.88 * (0.4 + 0.1 * index), h * 0.04);
          return;
        }
        ctx.fillStyle = C.label;
        ctx.fillText(label, w * 0.06, y);
        ctx.fillStyle = C.text;
        ctx.fillText(fit(ctx, value, w * 0.72), w * 0.22, y);
      });
      if (!scan.scanned) {
        ctx.fillStyle = C.cyan;
        ctx.font = `600 ${h * 0.07}px ${FONT}`;
        ctx.textAlign = "right";
        ctx.fillText(`스캔 ${Math.round(scan.progress * 100)}%`, w * 0.94, h * 0.47);
        ctx.textAlign = "left";
        bar(ctx, w * 0.06, h * 0.555, w * 0.88, h * 0.02, scan.progress, C.cyan);
      }
      return;
    }
    ctx.fillStyle = C.soft;
    ctx.font = `400 ${h * 0.09}px ${MONO}`;
    if (body.bodyRadius) ctx.fillText(`반경 ${km(body.bodyRadius)}`, w * 0.06, h * 0.64);
    ctx.fillText(`거리 ${km(Math.max(0, body.distance - (body.bodyRadius || 0)))}`, w * 0.06, h * 0.78);
    if (scan) {
      ctx.fillStyle = C.label;
      ctx.font = `400 ${h * 0.06}px ${FONT}`;
      ctx.fillText("조준점에 2.5초 두면 스캔해요", w * 0.06, h * 0.9);
    }
  },
  Speed(ctx, w, h, t) {
    frame(ctx, w, h, "속도 · 워프");
    ctx.fillStyle = C.text;
    ctx.font = `600 ${h * 0.24}px ${MONO}`;
    const value = t.warping ? t.warpSpeedDigits || "999,999" : t.speed.toLocaleString("ko-KR");
    ctx.fillText(value, w * 0.06, h * 0.26);
    ctx.fillStyle = C.label;
    ctx.font = `400 ${h * 0.09}px ${FONT}`;
    ctx.fillText("km/h", w * 0.06, h * 0.52);
    bar(ctx, w * 0.06, h * 0.66, w * 0.88, h * 0.06, t.boostProgress / 100, C.orange);
    ctx.fillStyle = t.warping || t.warpCountdown ? C.accent : C.soft;
    ctx.font = `500 ${h * 0.09}px ${FONT}`;
    const warp = t.warping ? "워프 중" : t.warpBlocked ? "대기권 이탈 후 워프" : t.warpCountdown ? `워프까지 ${t.warpCountdown}` : t.boostReady ? "워프 준비" : t.boosting ? "부스터" : "순항";
    ctx.fillText(`부스터 ${t.boostProgress}% · ${warp}`, w * 0.06, h * 0.8);
  },
  Destination(ctx, w, h, t) {
    frame(ctx, w, h, "목적지", "#140c08");
    const target = t.warping ? { name: t.warpTarget } : t.aimTarget;
    ctx.textBaseline = "top";
    if (!target?.name) {
      ctx.fillStyle = C.soft;
      ctx.font = `400 ${h * 0.075}px ${FONT}`;
      ctx.fillText("락온한 천체가 없어요 · 천체를 조준하고 워프 키", w * 0.06, h * 0.27);
      return;
    }
    ctx.fillStyle = C.accent;
    ctx.font = `600 ${h * 0.13}px ${FONT}`;
    ctx.fillText(fit(ctx, target.name, w * 0.42), w * 0.06, h * 0.25);
    ctx.textAlign = "right";
    ctx.fillStyle = C.label;
    ctx.font = `400 ${h * 0.065}px ${FONT}`;
    ctx.fillText("거리", w * 0.94, h * 0.25);
    ctx.fillStyle = C.text;
    ctx.font = `600 ${h * 0.09}px ${MONO}`;
    if (target.distance !== undefined) ctx.fillText(km(target.distance), w * 0.94, h * 0.34);
    ctx.fillStyle = C.soft;
    ctx.font = `400 ${h * 0.065}px ${MONO}`;
    if (target.eta) ctx.fillText(`워프 예상 ${seconds(target.eta)}`, w * 0.94, h * 0.47);
    ctx.textAlign = "left";
    ctx.fillStyle = t.warpCountdown || t.warping ? C.accent : C.label;
    ctx.font = `400 ${h * 0.06}px ${FONT}`;
    ctx.textBaseline = "bottom";
    ctx.fillText(t.warping ? "워프 중" : t.warpCountdown ? `워프까지 ${t.warpCountdown}초` : target.locked ? "워프 키를 길게 눌러 출발" : "워프 키로 락온", w * 0.06, h * 0.94);
    if (target.locked) {
      ctx.textAlign = "right";
      ctx.fillStyle = C.orange;
      ctx.font = `600 ${h * 0.065}px ${FONT}`;
      ctx.fillText("◆ 락온", w * 0.94, h * 0.94);
      ctx.textAlign = "left";
    }
  },
  Range(ctx, w, h, t) {
    frame(ctx, w, h, "거리 · 고도");
    const left = w * 0.06;
    // 오른쪽 모서리: 세로 고도계 (중력장 안에서만)
    const right = t.well ? altimeter(ctx, w, h, t.well) : w * 0.94;
    const textWidth = right - left;
    const near = t.radarContacts?.[0];
    // 중력장 안: 기준 반경이 아니라 발밑 지면까지(지형 높이 포함)
    const ground = t.well ? { label: `${t.well.name} 지면까지`, value: groundText(t.well.ground) } : null;
    ctx.fillStyle = C.label;
    ctx.font = `400 ${h * 0.085}px ${FONT}`;
    ctx.fillText(ground ? fit(ctx, ground.label, textWidth) : near ? fit(ctx, `${near.name} 표면까지`, textWidth) : "가장 가까운 천체", left, h * 0.26);
    ctx.fillStyle = C.text;
    ctx.font = `600 ${h * 0.15}px ${MONO}`;
    ctx.fillText(ground ? ground.value : near ? km(near.distance - near.bodyRadius) : "—", left, h * 0.38);
    // 천체 가까이: 아래 줄은 하강률 (내려가면 빨간빛)
    if (t.descentRate !== null && t.descentRate !== undefined) {
      const falling = t.descentRate > 0.5;
      ctx.fillStyle = C.label;
      ctx.font = `400 ${h * 0.085}px ${FONT}`;
      ctx.fillText(falling ? "하강률" : "상승률", left, h * 0.6);
      ctx.fillStyle = falling && t.descentRate > 150 ? "#ff6b5a" : falling ? C.accent : C.soft;
      ctx.font = `600 ${h * 0.11}px ${MONO}`;
      ctx.fillText(`${Math.abs(t.descentRate) >= 100 ? Math.round(Math.abs(t.descentRate)).toLocaleString("ko-KR") : Math.abs(t.descentRate).toFixed(1)} m/s`, left, h * 0.72);
      return;
    }
    // 아래 줄: 락온한 천체가 있으면 항상 그 천체까지, 없으면 두 번째로 가까운 천체까지
    const second = t.radarContacts?.[1];
    const lower = t.lockedName ? { label: `◆ ${t.lockedName}까지`, value: t.lockedDistance, color: C.accent }
      : second ? { label: `${second.name}까지`, value: second.distance - second.bodyRadius, color: C.soft } : null;
    ctx.fillStyle = t.lockedName ? C.orange : C.label;
    ctx.font = `400 ${h * 0.085}px ${FONT}`;
    ctx.fillText(lower ? fit(ctx, lower.label, textWidth) : "", left, h * 0.6);
    ctx.fillStyle = lower?.color ?? C.soft;
    ctx.font = `600 ${h * 0.11}px ${MONO}`;
    if (lower) ctx.fillText(km(lower.value), left, h * 0.72);
  },
  Music(ctx, w, h, t) {
    frame(ctx, w, h, "음악");
    const music = t.music;
    ctx.fillStyle = C.dim;
    ctx.fillRect(w * 0.06, h * 0.28, h * 0.3, h * 0.3);
    // 8분음표 두 개(빔으로 이은 형태): 기둥, 위쪽 빔, 아래쪽 타원 머리
    ctx.strokeStyle = ctx.fillStyle = C.cyan;
    ctx.lineWidth = h * 0.018;
    const nx = w * 0.06 + h * 0.15;
    const ny = h * 0.43;
    const stemL = nx - h * 0.045, stemR = nx + h * 0.065;
    ctx.beginPath();
    ctx.moveTo(stemL, ny + h * 0.06);
    ctx.lineTo(stemL, ny - h * 0.09);
    ctx.lineTo(stemR, ny - h * 0.11);
    ctx.lineTo(stemR, ny + h * 0.04);
    ctx.stroke();
    for (const [x, y] of [[stemL, ny + h * 0.06], [stemR, ny + h * 0.04]]) {
      ctx.beginPath();
      ctx.ellipse(x - h * 0.025, y, h * 0.03, h * 0.022, -0.4, 0, Math.PI * 2);
      ctx.fill();
    }
    const textX = w * 0.06 + h * 0.38;
    ctx.fillStyle = C.text;
    ctx.font = `600 ${h * 0.11}px ${FONT}`;
    ctx.fillText(fit(ctx, music.title || "재생 대기", w * 0.94 - textX), textX, h * 0.29);
    ctx.fillStyle = C.label;
    ctx.font = `400 ${h * 0.08}px ${FONT}`;
    ctx.fillText(fit(ctx, music.artist || "", w * 0.94 - textX), textX, h * 0.45);
    bar(ctx, w * 0.06, h * 0.7, w * 0.88, h * 0.035, music.progress, C.cyan);
    ctx.fillStyle = C.cyan;
    ctx.font = `600 ${h * 0.09}px ${FONT}`;
    ctx.fillText(music.playing ? "❚❚  재생 중" : "▶  일시정지", w * 0.06, h * 0.8);
  },
  GaugeL(ctx, w, h, t) {
    gauge(ctx, w, h, "스로틀", t.throttle, `${Math.round(t.throttle * 100)}%`, C.cyan, true);
  },
  GaugeR(ctx, w, h, t) {
    const label = t.warping ? "워프" : t.boostReady ? "준비" : `${t.boostProgress}%`;
    gauge(ctx, w, h, "부스터", t.boostProgress / 100, label, t.boostReady || t.warping ? C.accent : C.orange, false);
  },
};

// KSP식 고도계를 세로로 (모니터 오른쪽 모서리). 아래는 발밑 지표면(0%), 위는 중력장 끝. 반환값은 왼쪽 글자가 끝날 x.
// 눈금은 높이가 아니라 "지면까지 내려가는 데 걸리는 시간": 중력장 안 속도 제한 v(h) = max(100 km/h, h/τ)를 따르면
// 높은 곳은 빨리 지나가므로 좁게, 지면 가까이는 넓게 보인다. 대기가 있으면 대기 꼭대기를 90%에 맞춘다.
const ATMOSPHERE_MARK = 0.9;
const WELL_MIN_SPEED = 100 / 3.6; // m/s, flightSpace와 같은 값
function descentSeconds(km, tau) {
  const metres = Math.max(0, km) * 1000;
  const knee = WELL_MIN_SPEED * tau;
  return metres <= knee ? metres / WELL_MIN_SPEED : tau * (Math.log(metres / knee) + 1);
}
function altimeter(ctx, w, h, well) {
  const width = w * 0.06, x = w * 0.955 - width - w * 0.05, top = h * 0.24, bottom = h * 0.92;
  const span = bottom - top;
  const air = well.atmosphereTop > 0;
  const tau = well.tau || 2;
  const time = (km) => descentSeconds(km, tau);
  const total = time(well.reach);
  const airTime = air ? time(well.atmosphereTop) : 0;
  const scale = (km) => {
    if (!air) return time(km) / total;
    if (km <= well.atmosphereTop) return ATMOSPHERE_MARK * time(km) / airTime;
    return ATMOSPHERE_MARK + (1 - ATMOSPHERE_MARK) * (time(km) - airTime) / Math.max(1e-6, total - airTime);
  };
  const y = (km) => bottom - Math.min(1, Math.max(0, scale(km))) * span;
  const space = ctx.createLinearGradient(0, top, 0, bottom);
  space.addColorStop(0, "#03060c");
  space.addColorStop(1, "#0b1a2a");
  ctx.fillStyle = space;
  ctx.fillRect(x, top, width, span);
  if (air) {
    const atmosphereTop = y(well.atmosphereTop);
    // 대기 끝(옅은 남색) → 지표면(밝은 하늘색)까지 끊김 없는 그라데이션
    const gradient = ctx.createLinearGradient(0, atmosphereTop, 0, bottom);
    for (let i = 0; i <= 24; i++) {
      const k = i / 24; // 0 = 대기 끝, 1 = 지표면
      const e = k * k * (3 - 2 * k) * 0.35 + k * 0.65;
      const r = Math.round(40 + 90 * e), g = Math.round(80 + 125 * e), b = Math.round(150 + 105 * e);
      gradient.addColorStop(k, `rgba(${r}, ${g}, ${b}, ${(0.12 + 0.8 * e).toFixed(3)})`);
    }
    ctx.fillStyle = gradient;
    ctx.fillRect(x, atmosphereTop, width, bottom - atmosphereTop);
    ctx.fillStyle = "#cfe9ff";
    ctx.fillRect(x - 2, atmosphereTop - 1, width + 4, 2);
    // 오른쪽 바깥에 세로 글자 (시계 방향 90°, 위에서 아래로 읽힘)
    ctx.save();
    ctx.translate(x + width + w * 0.025, (atmosphereTop + bottom) / 2);
    ctx.rotate(Math.PI / 2);
    ctx.fillStyle = "#cfe9ff";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = `600 ${Math.min(w * 0.032, h * 0.05)}px ${FONT}`;
    ctx.fillText(fit(ctx, "ATMOSPHERE", bottom - atmosphereTop), 0, 0);
    ctx.restore();
  }
  ctx.fillStyle = "#5a3a22";
  ctx.fillRect(x, bottom - 3, width, 3);
  ctx.strokeStyle = "#3a5068";
  ctx.lineWidth = 2;
  ctx.strokeRect(x, top, width, span);
  // 눈금
  ctx.fillStyle = "#7fb6cc";
  // 눈금: 1·10·100·1000 km (시간 눈금이라 간격이 고르지 않다)
  for (const mark of [1, 10, 100, 1000, 10000]) {
    if (mark > well.reach) break;
    ctx.fillRect(x, y(mark) - 1, width * 0.3, 2);
  }
  // 바늘: 현재 고도 (왼쪽에서 가리킴, 대기 안이면 주황빛)
  // 바늘: 발밑 지표면이 항상 0%
  const needle = y(Math.max(0, well.ground));
  ctx.fillStyle = well.density > 0.001 ? "#ffb877" : "#ffffff";
  ctx.beginPath();
  ctx.moveTo(x - 2, needle);
  ctx.lineTo(x - width * 0.55, needle - h * 0.03);
  ctx.lineTo(x - width * 0.55, needle + h * 0.03);
  ctx.closePath();
  ctx.fill();
  ctx.fillRect(x, needle - 1.5, width, 3);
  return x - width * 0.9;
}

// 중앙 모니터: 중력장 안이면 아래쪽 띠에 진입 안내가 부드럽게 깜빡인다
// 상황별 문구: 착륙함 > 대기 재진입 중 > 중력장 안 진입
function wellMessage(t) {
  const well = t.well;
  if (t.landing?.phase === "landed") return `◉ ${t.landing.name || well.name}에 착륙함`;
  if (well.atmosphereTop > 0 && well.altitude < well.atmosphereTop) return "◉ 대기 재진입 중...";
  return `◉ ${well.name} 중력장 안 진입`;
}
function wellBanner(ctx, w, h, well, message) {
  const pulse = 0.55 + 0.45 * Math.sin(performance.now() / 1000 * Math.PI * 1.2);
  ctx.save();
  ctx.globalAlpha = pulse;
  ctx.fillStyle = "rgba(95, 212, 240, 0.12)";
  ctx.fillRect(w * 0.04, h * 0.6, w * 0.92, h * 0.13);
  ctx.strokeStyle = "#5fd4f0";
  ctx.lineWidth = 2;
  ctx.strokeRect(w * 0.04, h * 0.6, w * 0.92, h * 0.13);
  ctx.fillStyle = "#9fe6f7";
  ctx.font = `600 ${h * 0.075}px ${FONT}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(fit(ctx, message, w * 0.88), w / 2, h * 0.665);
  ctx.restore();
}

function gauge(ctx, w, h, title, value, label, color, signed) {
  ctx.fillStyle = C.bg;
  ctx.fillRect(0, 0, w, h);
  const cx = w / 2;
  const cy = h / 2;
  const segments = 16;
  for (let i = 0; i < segments; i++) {
    const a0 = Math.PI * 0.75 + (Math.PI * 1.5 * i) / segments;
    const a1 = a0 + Math.PI * 1.5 / segments * 0.7;
    const position = i / (segments - 1);
    const lit = signed ? (value >= 0 ? position >= 0.5 && position <= 0.5 + value / 2 : position <= 0.5 && position >= 0.5 + value / 2) : position <= value;
    ctx.strokeStyle = lit ? color : C.dim;
    ctx.lineWidth = w * 0.07;
    ctx.beginPath();
    ctx.arc(cx, cy, w * 0.34, a0, a1);
    ctx.stroke();
  }
  ctx.fillStyle = C.text;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = `600 ${w * 0.15}px ${MONO}`;
  ctx.fillText(label, cx, cy);
  ctx.fillStyle = C.label;
  ctx.font = `500 ${w * 0.09}px ${FONT}`;
  ctx.fillText(title, cx, cy + w * 0.3);
  ctx.textAlign = "left";
}

function createHologram() {
  const group = new Group();
  const lineMaterial = new LineBasicMaterial({ color: 0xff9a4a, transparent: true, opacity: 0.55, blending: AdditiveBlending, depthWrite: false });
  const ring = (radius, y) => {
    const points = [];
    for (let i = 0; i < 64; i++) {
      const a = (i / 64) * Math.PI * 2;
      points.push(Math.cos(a) * radius, y, Math.sin(a) * radius);
    }
    const geometry = new BufferGeometry();
    geometry.setAttribute("position", new Float32BufferAttribute(points, 3));
    return new LineLoop(geometry, lineMaterial);
  };
  const meridian = (angle) => {
    const points = [];
    for (let i = 0; i <= 32; i++) {
      const a = (i / 32) * Math.PI;
      points.push(Math.cos(a) * HOLO_RADIUS * Math.cos(angle), Math.sin(a) * HOLO_RADIUS, Math.cos(a) * HOLO_RADIUS * Math.sin(angle));
    }
    const geometry = new BufferGeometry();
    geometry.setAttribute("position", new Float32BufferAttribute(points, 3));
    return new Line(geometry, lineMaterial);
  };
  // 남반구는 잘라낸 돔. 바닥면에는 거리 눈금 원을 둔다.
  for (const lat of [0, 0.35, 0.7]) group.add(ring(HOLO_RADIUS * Math.cos(Math.asin(lat)), HOLO_RADIUS * lat));
  for (const scale of [0.33, 0.66]) group.add(ring(HOLO_RADIUS * scale, 0));
  for (let i = 0; i < 4; i++) group.add(meridian((i * Math.PI) / 4));

  const ship = new Mesh(new ConeGeometry(0.006, 0.016, 3), new MeshBasicMaterial({ color: 0xffffff }));
  ship.rotation.x = -Math.PI / 2;
  group.add(ship);

  const dotGeometry = new SphereGeometry(0.0038, 10, 8);
  const stemGeometry = new BufferGeometry();
  stemGeometry.setAttribute("position", new Float32BufferAttribute(new Array(8 * 6).fill(0), 3));
  const stems = new LineSegments(stemGeometry, new LineBasicMaterial({ color: 0xffd2a6, transparent: true, opacity: 0.5, depthWrite: false }));
  group.add(stems);
  const dots = Array.from({ length: 8 }, () => {
    const dot = new Mesh(dotGeometry, new MeshBasicMaterial({ color: 0xffd2a6 }));
    dot.visible = false;
    group.add(dot);
    return dot;
  });
  const point = new Vector3();

  return {
    group,
    update(contacts = []) {
      const stem = stemGeometry.attributes.position;
      dots.forEach((dot, index) => {
        const contact = contacts[index];
        dot.visible = Boolean(contact);
        if (!contact) {
          stem.setXYZ(index * 2, 0, 0, 0);
          stem.setXYZ(index * 2 + 1, 0, 0, 0);
          return;
        }
        point.fromArray(contact.dir).multiplyScalar(HOLO_RADIUS * Math.min(1, Math.max(0.18, contact.reach)));
        // 아래쪽 천체는 바닥면에 눌러 표시하고 흐리게 칠한다
        const below = point.y < 0;
        if (below) point.y = 0;
        dot.position.copy(point);
        dot.scale.setScalar(contact.targeted ? 1.7 : index === 0 ? 1.3 : 1);
        dot.material.color.setHex(contact.targeted ? 0xfff4c1 : index === 0 ? 0x5fd4f0 : below ? 0x8a6a50 : 0xffd2a6);
        stem.setXYZ(index * 2, point.x, point.y, point.z);
        stem.setXYZ(index * 2 + 1, point.x, 0, point.z);
      });
      stem.needsUpdate = true;
    },
    spin(time) {
      lineMaterial.opacity = 0.45 + Math.sin(time * 2.1) * 0.08;
    },
    dispose() {
      group.traverse(object => {
        object.geometry?.dispose();
        object.material?.dispose();
      });
    },
  };
}

// 행성 안(중력장 안)에서 홀로그램 대신 띄우는 항법구: 위 반구 = 하늘, 아래 = 지면, 적도 = 수평선과 방위
function navballTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = 1024;
  canvas.height = 512;
  const ctx = canvas.getContext("2d");
  const sky = ctx.createLinearGradient(0, 0, 0, 256);
  sky.addColorStop(0, "#0d3c66");
  sky.addColorStop(1, "#3f9ad8");
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, 1024, 256);
  const ground = ctx.createLinearGradient(0, 256, 0, 512);
  ground.addColorStop(0, "#9a5a2c");
  ground.addColorStop(1, "#3a2010");
  ctx.fillStyle = ground;
  ctx.fillRect(0, 256, 1024, 256);
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 254, 1024, 4);
  // 피치 눈금 (30°마다)
  ctx.fillStyle = "rgba(255,255,255,0.5)";
  for (const lat of [-60, -30, 30, 60]) ctx.fillRect(0, 256 - lat / 90 * 256 - 1, 1024, 2);
  // 방위 눈금 (15°마다)
  ctx.fillStyle = "rgba(255,255,255,0.7)";
  for (let i = 0; i < 24; i++) ctx.fillRect(i / 24 * 1024 - 1, 240, 2, 32);
  // 방위: 구에서 북 = u 0.75, 동 = 0.5, 남 = 0.25, 서 = 0. 구를 Z로 뒤집어 그리므로 글자도 좌우를 뒤집는다
  const headings = [["서", 0], ["남", 0.25], ["동", 0.5], ["북", 0.75], ["서", 1]];
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  for (const [label, u] of headings) {
    for (const yy of [215, 297]) {
      ctx.save();
      ctx.translate(u * 1024, yy);
      ctx.scale(-1, 1);
      ctx.fillStyle = label === "북" ? "#ff8a5c" : "#ffffff";
      ctx.font = "700 44px Pretendard, 'Segoe UI', sans-serif";
      ctx.fillText(label, 0, 0);
      ctx.restore();
    }
  }
  const texture = new CanvasTexture(canvas);
  texture.encoding = sRGBEncoding;
  return texture;
}

// 천체 가까이에서만 쓰는 항법구. 중심을 홀로그램 받침면에 두고 아래 반을 잘라, 반쯤 조종석에 박힌 것처럼 보인다.
// 위쪽 끝이 중앙 모니터의 안내 띠를 가리지 않는 크기.
const NAVBALL_RADIUS = HOLO_RADIUS * 0.7;
function createNavball() {
  const group = new Group();
  // 받침면(조종석 장면의 세계 좌표 y) 아래는 잘라낸다. 흔들림으로 조종석이 움직이므로 매 프레임 맞춘다.
  const cut = new Plane(new Vector3(0, 1, 0), 0);
  const ball = new Mesh(new SphereGeometry(NAVBALL_RADIUS, 64, 32), new MeshBasicMaterial({
    map: navballTexture(), transparent: true, opacity: 0.95, depthWrite: false, clippingPlanes: [cut],
  }));
  const base = new Vector3();
  // 세계(동·위·남) 자세를 조종석 자세로 옮긴 뒤 Z로 뒤집어, 조종사 쪽 면에 기수 방위가 오게 한다
  // (three는 크기 → 회전 순으로 적용하므로 뒤집기는 부모에 둔다)
  const flip = new Group();
  flip.scale.set(1, 1, -1);
  flip.add(ball);
  group.add(flip);
  // 가운데 기수 표시
  const marker = new Mesh(new ConeGeometry(0.005, 0.012, 3), new MeshBasicMaterial({ color: 0xffd27a, depthTest: false }));
  marker.rotation.x = Math.PI / 2;
  marker.position.set(0, 0.004, NAVBALL_RADIUS * 1.04);
  marker.renderOrder = 5;
  group.add(marker);
  group.visible = false;
  return {
    group,
    update(quaternion) {
      if (quaternion) ball.quaternion.fromArray(quaternion);
    },
    clip() {
      group.getWorldPosition(base);
      cut.constant = -base.y;
    },
    dispose() {
      ball.material.map.dispose();
      ball.material.dispose();
      ball.geometry.dispose();
      marker.geometry.dispose();
      marker.material.dispose();
    },
  };
}

// Atlas V의 훈련용 밀폐 객실을 함선의 캐노피와 이어지는 후방·측면 창으로 바꾼다.
function fitCabinWindows(model) {
  const bulkhead = model.getObjectByName("Cabin_Bulkhead");
  if (!bulkhead?.parent) return;

  const makeFrame = (w, h, d, x, y, z) => {
    const bar = new Mesh(new BoxGeometry(w, h, d), bulkhead.material);
    bar.name = "Cabin_WindowFrame";
    bar.position.set(x, y, z);
    bulkhead.parent.add(bar);
  };
  for (const x of [-1, 1]) makeFrame(.30, 1.5, .08, x, -.03, 1.90);
  makeFrame(1.7, .16, .08, 0, .64, 1.90);
  makeFrame(1.7, .34, .08, 0, -.61, 1.90);

  const removed = [];
  model.traverse(node => {
    if (/^(Cabin_Bulkhead|Hatch_|Glow_HatchFrame|Hazard_Hatch|Seat_Head)/.test(node.name)) removed.push(node);
    if (/^Cabin_Wall[LR]$/.test(node.name)) {
      node.scale.y *= .36;
      node.position.y -= .48;
    }
    if (node.name === "Seat_Back") {
      node.scale.y *= .76;
      node.position.y -= .10;
    }
  });
  for (const node of removed) {
    node.removeFromParent();
    node.geometry?.dispose();
  }
}

export function createCockpit(fov, { connected = false } = {}) {
  const scene = new Scene();
  const camera = new PerspectiveCamera(fov, 1, 0.01, 12);
  camera.layers.set(CABIN_VIEW);
  const rig = new Group();
  scene.add(rig);
  // 성능: 조종석은 화면 대부분을 덮어 픽셀마다 조명 계산이 돈다. 반구광·점광원을 빼고 주변광 하나 + 방향광 하나로 줄였다.
  const ambient = new AmbientLight(0x93a8c8, 0.8);
  ambient.layers.enable(CABIN_VIEW);
  scene.add(ambient);
  const key = new DirectionalLight(0xcfe0ff, 0.9);
  key.layers.enable(CABIN_VIEW);
  key.position.set(-0.4, 1, 0.6);
  scene.add(key);
  const holoLight = { position: new Vector3() }; // 예전 점광원 자리(위치 계산만 남김)

  const screens = new Map();
  const hybridScreens = new Map();
  const glowMaterials = [];
  const hologram = createHologram();
  const navball = createNavball();
  // 가운데 받침에 지금 떠 있는 것과 띄워야 할 것. 바뀌면 지금 것이 접혀 들어간 뒤 새 것이 펼쳐진다.
  let shownDisplay = "hologram";
  let wantedDisplay = "hologram";
  let foldAt = null; // 접기 시작 시각(ms)
  const FOLD_MS = 380;
  // 전원 켜짐 연출: 홀로그램이 튀어 오르며 펼쳐지고, 화면들이 주사선과 함께 켜진다
  let bootAt = -Infinity;
  let disposed = false;
  let loaded = false;
  let model = null;
  const raycaster = new Raycaster();
  const pointer = new Vector2();
  raycaster.layers.set(CABIN_VIEW);
  rig.layers.set(CABIN_VIEW);

  new GLTFLoader().load(assetUrl(MODEL), (gltf) => {
    if (disposed) return;
    model = gltf.scene;
    if (connected) fitCabinWindows(model);
    rig.add(model);
    model.updateWorldMatrix(true, true);
    model.traverse((object) => {
      if (object.name === "Glow_HoloEmitter") {
        // 돔 바닥을 프로젝터 발광 링 바로 위에 둔다
        hologram.group.position.setFromMatrixPosition(object.matrixWorld);
        rig.worldToLocal(hologram.group.position);
        hologram.group.position.y += 0.006;
        holoLight.position.copy(hologram.group.position).y += HOLO_RADIUS * 0.5;
        rig.add(hologram.group);
        navball.group.position.copy(hologram.group.position);
        rig.add(navball.group);
      }
      if (!object.isMesh) return;
      const name = object.name.replace(/_\d+$/, "");
      const kind = name.startsWith("Screen_") ? name.slice(7) : null;
      if (kind && DRAW[kind]) {
        object.geometry.computeBoundingBox();
        const size = object.geometry.boundingBox.getSize(new Vector3());
        // glTF 내보내기에서 블렌더의 XY 평면이 XZ 평면이 되므로 두 축 중 큰 쪽을 높이로 본다
        const aspect = size.x / Math.max(size.y, size.z, 1e-6);
        if (HYBRID_SCREENS.has(kind)) {
          const corners = extractUvCorners(object.geometry, 0.015);
          if (corners) {
            // HTML 오버레이가 덮는 자리는 어두운 단색 바탕으로 두어 매 프레임 캔버스 업로드를 완전히 제거한다.
            // 중앙 Destination은 3D 홀로그램/항법구 돔 뒤에 깊이 테스트로 가려지도록 짙은 슬레이트 배경을 WebGL에 맡긴다.
            object.material = new MeshBasicMaterial({
              color: kind === "Destination" ? 0x091926 : 0x061420,
              toneMapped: false,
            });
            hybridScreens.set(kind, {
              kind,
              mesh: object,
              corners,
              width: 360,
              height: Math.round(360 / aspect),
            });
            return;
          }
        }
        const canvas = document.createElement("canvas");
        // 원형 게이지(GaugeL/GaugeR) 및 폴백 스크린은 밉맵 블러를 끄고 LinearFilter로 또렷하게 유지한다.
        const screenWidth = isSuperLowQuality() ? 256 : 384;
        canvas.width = screenWidth;
        canvas.height = Math.round(screenWidth / aspect);
        const texture = new CanvasTexture(canvas);
        texture.encoding = sRGBEncoding;
        texture.generateMipmaps = false;
        texture.minFilter = LinearFilter;
        texture.magFilter = LinearFilter;
        texture.anisotropy = 1;
        texture.flipY = false; // glTF UV 규약
        object.material = new MeshBasicMaterial({ map: texture, toneMapped: false });
        screens.set(kind, { canvas, ctx: canvas.getContext("2d"), texture });
        return;
      }
      const material = object.material;
      if (material?.emissiveIntensity !== undefined && material.emissive?.getHex() && !glowMaterials.includes(material)) {
        // 블렌더 렌더용 발광 세기는 블룸이 없는 화면에서 과하게 번져 보여 절반으로 시작한다
        material.userData.baseEmissive = Math.min(material.emissiveIntensity, 3) * 0.35;
        glowMaterials.push(material);
      }
    });
    mergeStaticMeshes(model);
    for (const part of [model, hologram.group, navball.group]) {
      part.traverse(object => object.layers.set(CABIN_VIEW));
    }
    loaded = true;
  }, undefined, (error) => console.error("Atlas V cockpit failed to load", error));

  return {
    get loaded() { return loaded; },
    get rig() { return rig; },
    // 화면 좌표(NDC)가 조종석 모델에 가려지는지. 라벨을 계기판 위에 띄우지 않기 위해 쓴다.
    occludes(x, y) {
      if (!model) return false;
      // 초저사양에서는 라벨마다 조종석 GLTF 메시 레이캐스트를 수행하지 않고 하단 영역(y < -0.35)으로 근사 가림 처리한다.
      if (isSuperLowQuality()) return y < -0.35;
      pointer.set(x, y);
      raycaster.setFromCamera(pointer, camera);
      return raycaster.intersectObject(model, true).length > 0;
    },
    resize(aspect) {
      camera.aspect = aspect;
      camera.updateProjectionMatrix();
    },
    // delayMs 뒤에 켜지기 시작한다 (캐노피가 열리는 동안 기다림)
    bootUp(delayMs = 0) {
      bootAt = performance.now() + delayMs;
    },
    // 사각형 계기판 5종의 화면 투영 행렬(CSS matrix3d)을 계산한다.
    projectScreens(projCamera, viewportWidth, viewportHeight) {
      const result = {};
      for (const [kind, entry] of hybridScreens) {
        const pts = [];
        let valid = true;
        for (let i = 0; i < 4; i++) {
          _projWorld.copy(entry.corners[i]).applyMatrix4(entry.mesh.matrixWorld);
          _projView.copy(_projWorld).applyMatrix4(projCamera.matrixWorldInverse);
          if (_projView.z >= -0.02) {
            valid = false;
            break;
          }
          _projWorld.project(projCamera);
          pts.push([
            (_projWorld.x * 0.5 + 0.5) * viewportWidth,
            (-_projWorld.y * 0.5 + 0.5) * viewportHeight,
          ]);
        }
        const transform = valid ? computeQuadMatrix3d(entry.width, entry.height, pts) : null;
        result[kind] = {
          visible: Boolean(transform),
          width: entry.width,
          height: entry.height,
          transform,
        };
      }
      return result;
    },
    updateDisplays(telemetry) {
      // 홀로그램이 펼쳐진 뒤 화면이 차례로 켜진다
      const wipe = Math.min(1, Math.max(0, (performance.now() - bootAt - 350) / 650));
      for (const [kind, screen] of screens) {
        const { ctx, canvas } = screen;
        ctx.save();
        ctx.textBaseline = "top";
        DRAW[kind](ctx, canvas.width, canvas.height, telemetry);
        if (kind === "Destination" && telemetry.well) wellBanner(ctx, canvas.width, canvas.height, telemetry.well, wellMessage(telemetry));
        ctx.restore();
        if (wipe < 1) {
          // 화면 전환: 위에서 아래로 훑는 주사선과 아직 바뀌지 않은 부분의 잔상
          const y = canvas.height * wipe;
          ctx.fillStyle = "rgba(6, 20, 32, 0.92)";
          ctx.fillRect(0, y, canvas.width, canvas.height - y);
          ctx.fillStyle = "#ff9a4a";
          ctx.fillRect(0, y - 3, canvas.width, 3);
          ctx.globalAlpha = 0.25;
          ctx.fillRect(0, y - 14, canvas.width, 11);
          ctx.globalAlpha = 1;
        }
        screen.texture.needsUpdate = true;
      }
      hologram.update(telemetry.radarContacts);
      // 중력장 안: 홀로그램 대신 항법구
      navball.update(telemetry.navball || null);
      wantedDisplay = telemetry.navball ? "navball" : "hologram";
    },
    render(renderer, boostProgress, shakeTime, shakeStrength = 1, time = 0, look = null, renderShip = null) {
      // 둘러보기: 조종석 안에서 고개를 돌린 만큼 조종석 카메라도 돈다
      if (look) camera.quaternion.copy(look);
      camera.updateMatrixWorld();
      rig.position.x = shakeTime ? Math.sin(shakeTime * 79) * 0.0018 * shakeStrength : 0;
      rig.position.y = shakeTime ? Math.sin(shakeTime * 93) * 0.0014 * shakeStrength : 0;
      const glow = 1 + boostProgress * 0.6 + (shakeTime ? 0.5 : 0);
      for (const material of glowMaterials) material.emissiveIntensity = material.userData.baseEmissive * glow;
      hologram.spin(time);
      navball.clip();
      // 전원 켜짐: 납작하게 접힌 홀로그램이 회전하며 튀어 올라 펼쳐진다 (back-out 이징)
      // 홀로그램 ↔ 항법구 전환도 같은 연출: 지금 것이 거꾸로 접혀 들어간 뒤 새 것이 펼쳐진다
      const now = performance.now();
      if (wantedDisplay !== shownDisplay && foldAt === null) foldAt = now;
      let phase = bootAt === -Infinity ? 1 : Math.min(1, Math.max(0, (now - bootAt) / 900));
      if (foldAt !== null) {
        const fold = Math.min(1, (now - foldAt) / FOLD_MS);
        phase = Math.min(phase, (1 - fold) ** 2);
        if (fold >= 1) {
          shownDisplay = wantedDisplay;
          foldAt = null;
          bootAt = now; // 새 것을 처음 켜질 때처럼 펼친다
          phase = 0;
        }
      }
      const backOut = (x) => 1 + 2.2 * (x - 1) ** 3 + 1.2 * (x - 1) ** 2;
      const grow = Math.max(0.001, backOut(phase));
      for (const [name, group] of [["hologram", hologram.group], ["navball", navball.group]]) {
        group.visible = name === shownDisplay && phase > 0.001;
        if (!group.visible) continue;
        group.scale.set(grow, Math.max(0.001, phase), grow);
        group.rotation.y = (1 - phase) * Math.PI * 1.5;
      }
      if (renderShip) { renderShip(); return; }
      renderer.clearDepth();
      // 조종석은 예전 톤(선형 출력)으로 그린다. 바깥 장면만 sRGB로 출력해 천체 낮쪽이 밝게 보인다.
      const encoding = renderer.outputEncoding;
      renderer.outputEncoding = LinearEncoding;
      renderer.render(scene, camera);
      renderer.outputEncoding = encoding;
    },
    dispose() {
      disposed = true;
      bgCache.clear();
      for (const { texture } of screens.values()) texture.dispose();
      hologram.dispose();
      navball.dispose();
      rig.traverse((object) => {
        if (!object.isMesh) return;
        object.geometry.dispose();
        object.material.map?.dispose();
        object.material.dispose();
      });
    },
  };
}
