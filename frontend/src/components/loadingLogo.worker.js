const holdDuration = 1000; // 각 형상을 눈에 남길 만큼 멈춘다
const morphDuration = 700;
const firstHold = 260;
const poseDuration = holdDuration + morphDuration;
const pathKeys = ["left", "right", "accent"];
const colorKeys = ["rightColor", "accentColor"];
const numberKeys = ["accentWidth", "ringRadius", "ringOpacity", "dotX", "dotY", "dotRadius"];

const mix = (from, to, t) => from + (to - from) * t;

// 두 포즈 사이 변형의 "어색함": 경로 좌표가 많이 움직일수록 중간 모양이 납작해지거나 꼬인다
function morphCost(a, b) {
  const diff = key => a.coordinates[key].reduce((sum, v, i) => sum + Math.abs(v - b.coordinates[key][i]), 0) / a.coordinates[key].length;
  return diff("accent") * 1.5 + diff("left") + diff("right") + Math.hypot(a.dotX - b.dotX, a.dotY - b.dotY) * 0.3;
}

// 무작위로 섞되, 여러 후보 중 가장 어색한 전환이 가장 덜한 순서를 고른다.
// 이전 묶음의 마지막 포즈와 같은 포즈로 시작하지 않는다.
function shuffledPoses(poses, previous) {
  let best = null;
  let bestCost = Infinity;
  for (let attempt = 0; attempt < 80; attempt += 1) {
    const order = [...poses];
    for (let i = order.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      [order[i], order[j]] = [order[j], order[i]];
    }
    if (order[0] === previous) continue;
    let worst = previous ? morphCost(previous, order[0]) : 0;
    for (let i = 1; i < order.length; i += 1) worst = Math.max(worst, morphCost(order[i - 1], order[i]));
    if (worst < bestCost) { best = order; bestCost = worst; }
  }
  return best ?? [...poses];
}

self.onmessage = ({ data: { canvas, poses } }) => {
  if (typeof self.requestAnimationFrame !== "function") {
    throw new Error("Loading logo worker requires requestAnimationFrame");
  }

  const context = canvas.getContext("2d", { desynchronized: true });
  if (!context) throw new Error("Loading logo worker requires a 2D context");
  context.scale(canvas.width / 160, canvas.height / 160);
  context.lineCap = "round";

  const prepared = poses.map(pose => ({
    ...pose,
    paths: Object.fromEntries(pathKeys.map(key => [key, new Path2D(pose[key])])),
    coordinates: Object.fromEntries(pathKeys.map(key => [key, pose[key].match(/\d+/g).map(Number)])),
    colors: Object.fromEntries(colorKeys.map(key => [key, pose[key].slice(1).match(/../g).map(channel => parseInt(channel, 16))])),
  }));

  // Match the static logo on entry, then show the nine other poses in random order.
  let order = [prepared[0], ...shuffledPoses(prepared.slice(1), prepared[0])];
  let nextOrder = shuffledPoses(prepared, order.at(-1));
  const setDuration = poseDuration * prepared.length;
  let setStart = 0;

  // 한 순간의 로고 상태(경로 좌표·색·수치)를 두 포즈 사이 보간으로 만든다
  // 위성 점은 직선이 아니라 로고 중심을 도는 호를 따라 옮긴다(짧은 쪽으로 돈다)
  const ORBIT_CENTER = [80, 80];
  const dotOnArc = (a, b, t) => {
    const [cx, cy] = ORBIT_CENTER;
    const ra = Math.hypot(a.dotX - cx, a.dotY - cy);
    const rb = Math.hypot(b.dotX - cx, b.dotY - cy);
    if (ra < 4 || rb < 4) return { dotX: mix(a.dotX, b.dotX, t), dotY: mix(a.dotY, b.dotY, t) };
    const aa = Math.atan2(a.dotY - cy, a.dotX - cx);
    let delta = Math.atan2(b.dotY - cy, b.dotX - cx) - aa;
    delta = ((delta + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
    const angle = aa + delta * t;
    const radius = mix(ra, rb, t) + Math.sin(Math.PI * t) * 6; // 살짝 바깥으로 부풀어 궤도처럼
    return { dotX: cx + Math.cos(angle) * radius, dotY: cy + Math.sin(angle) * radius };
  };
  const lerpState = (a, b, t) => ({
    coordinates: Object.fromEntries(pathKeys.map(key => [key, a.coordinates[key].map((v, i) => mix(v, b.coordinates[key][i], t))])),
    colors: Object.fromEntries(colorKeys.map(key => [key, a.colors[key].map((v, i) => mix(v, b.colors[key][i], t))])),
    ...Object.fromEntries(numberKeys.map(key => [key, mix(a[key], b[key], t)])),
    ...dotOnArc(a, b, t),
  });
  const template = prepared[0];
  const toPath = (state, key) => {
    let i = 0;
    return new Path2D(template[key].replace(/\d+/g, () => state.coordinates[key][i++].toFixed(2)));
  };
  const rgb = values => `rgb(${values.map(Math.round).join(" ")})`;

  function cycleState(elapsed) {
    if (elapsed - setStart >= setDuration) {
      order = nextOrder;
      nextOrder = shuffledPoses(prepared, order.at(-1));
      setStart = elapsed - ((elapsed - setStart) % setDuration);
    }
    const inSet = elapsed - setStart;
    const index = Math.floor(inSet / poseDuration);
    const from = order[index];
    const to = order[index + 1] ?? nextOrder[0];
    // 맨 처음 포즈는 짧게 멈추고 바로 변하기 시작한다
    const hold = setStart === 0 && index === 0 ? firstHold : holdDuration;
    const t = Math.min(1, Math.max(0, (inSet % poseDuration - hold) / (poseDuration - hold)));
    return lerpState(from, to, t * t * (3 - 2 * t));
  }

  // 끝내기: 지금 모양에서 기본 로고(주황 궤도)로 보간한 뒤 멈춘다. 위성 점은 화면 쪽이 넘겨받는다
  let exit = null;
  let current = null;
  self.onmessage = ({ data }) => {
    if (data?.type === "exit" && current && !exit) exit = { from: current, start: null, duration: data.duration ?? 600 };
    if (data?.type === "hideDot" && exit) exit.hideDot = true;
  };

  function render(state) {
    context.clearRect(0, 0, 160, 160);
    context.globalAlpha = state.ringOpacity;
    context.beginPath();
    context.arc(80, 75, state.ringRadius, 0, Math.PI * 2);
    context.strokeStyle = "#edf0f6";
    context.lineWidth = 4;
    context.stroke();
    context.globalAlpha = 1;

    context.fillStyle = "#edf0f6";
    context.fill(toPath(state, "left"));
    context.fillStyle = rgb(state.colors.rightColor);
    context.fill(toPath(state, "right"));

    const accent = toPath(state, "accent");
    context.strokeStyle = "#0c0c15";
    context.lineWidth = 11;
    context.stroke(accent);
    context.strokeStyle = rgb(state.colors.accentColor);
    context.lineWidth = state.accentWidth;
    context.stroke(accent);

    if (exit?.hideDot) return;
    context.beginPath();
    context.arc(state.dotX, state.dotY, state.dotRadius, 0, Math.PI * 2);
    context.fillStyle = "#ffac79";
    context.fill();
  }

  function draw(elapsed) {
    if (exit) {
      exit.start ??= elapsed;
      const t = Math.min(1, (elapsed - exit.start) / exit.duration);
      current = lerpState(exit.from, template, t * t * (3 - 2 * t));
      if (t === 1 && !exit.done) { exit.done = true; self.postMessage("settled"); }
    } else current = cycleState(elapsed);
    render(current);
  }

  draw(0);
  self.postMessage("ready");
  const start = performance.now();
  function frame(now) {
    draw(Math.max(0, now - start));
    self.requestAnimationFrame(frame);
  }
  self.requestAnimationFrame(frame);
};
