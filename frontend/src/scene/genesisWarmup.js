import * as THREE from "three";

// 장면 예열: 처음 보이는 순간에 셰이더를 컴파일하고 버퍼·텍스처를 올리느라 화면이 멈추지 않게, 보여 주기 전에 끝내 둔다.
//
// three.js r140은 셰이더를 만들자마자 유니폼 목록을 물어, 링크가 끝날 때까지 하나씩 멈춰 기다린다(장면 하나에 수백 ms).
// 그래서 두 번에 나눈다.
//   1) 헛그리기: 유니폼 질문에 "0개"라고 답하고 그리기 명령은 버리면서 한 번 그린다. 셰이더 소스만 모두 드라이버에 넘어가 병렬로 컴파일된다
//   2) 다 끝나면 진짜로 그리기: 같은 소스라 브라우저의 프로그램 캐시에서 바로 나온다. 아주 작은 화면에 물체를 하나씩 그려 버퍼와 텍스처까지 올린다
const wait = ms => new Promise(done => setTimeout(done, ms));
const materialsOf = list => [...new Set(list.flatMap(o => [o.material, o.userData.innerMaterials ?? []].flat()))];

// variants: 같은 재질을 다른 상태(단면 자르기 등)로도 쓰는 경우, 그 상태로 바꿨다가 되돌리는 함수들 [[켜기, 끄기], …]
export async function warmScene(renderer, scene, camera, { cancelled = () => false, slice = 10, variants = [] } = {}) {
  const gl = renderer.getContext();
  const parallel = gl.getExtension("KHR_parallel_shader_compile");
  const states = [[() => {}, () => {}], ...variants];
  const list = [];
  scene.traverse(o => { if (o.material) list.push(o); });
  const target = new THREE.WebGLRenderTarget(4, 4);
  let kept = [];
  try {
    if (parallel) {
      kept = kickOff(renderer, gl, scene, camera, list, target, states);
      while (!cancelled() && !gl.isContextLost() && kept.some(p => !gl.getProgramParameter(p, parallel.COMPLETION_STATUS_KHR))) await wait(8);
      if (!cancelled()) kept.forEach(p => gl.getProgramParameter(p, gl.LINK_STATUS)); // 결과를 프로그램 캐시에 담게 한다
    }
    for (const [on, off] of states) await drawEach(renderer, scene, camera, list, target, cancelled, slice, on, off);
  } finally {
    kept.forEach(p => gl.deleteProgram(p));
    target.dispose();
  }
}

// 목록의 물체 중 only(없으면 전부)만 보이게 하고 fn을 부른 뒤 되돌린다
function showing(list, only, fn) {
  const saved = new Map();
  const set = (o, visible) => { if (!saved.has(o)) saved.set(o, [o.visible, o.frustumCulled]); o.visible = visible; o.frustumCulled = false; };
  list.forEach(o => set(o, false));
  for (const o of only ?? list) for (let q = o; q; q = q.parent) set(q, true);
  try { fn(); } finally { saved.forEach(([visible, culled], o) => { o.visible = visible; o.frustumCulled = culled; }); }
}

function drawTo(renderer, target, scene, camera) {
  const before = renderer.getRenderTarget();
  renderer.setRenderTarget(target);
  try { renderer.render(scene, camera); } finally { renderer.setRenderTarget(before); }
}

function kickOff(renderer, gl, scene, camera, list, target, states) {
  const kept = [], check = renderer.debug.checkShaderErrors, saved = {};
  const ask = gl.getProgramParameter;
  const stand = {
    getProgramParameter(p, name) { return name === gl.ACTIVE_UNIFORMS || name === gl.ACTIVE_ATTRIBUTES ? 0 : ask.call(gl, p, name); },
    deleteProgram(p) { kept.push(p); },
    useProgram() {}, drawArrays() {}, drawElements() {}, drawArraysInstanced() {}, drawElementsInstanced() {},
  };
  for (const k in stand) { saved[k] = Object.getOwnPropertyDescriptor(gl, k); gl[k] = stand[k]; }
  renderer.debug.checkShaderErrors = false;
  try {
    for (const [on, off] of states) { on(); try { showing(list, null, () => drawTo(renderer, target, scene, camera)); } finally { off(); } }
    materialsOf(list).forEach(m => m.dispose()); // 유니폼이 빈 기록은 버린다. 다음에 쓸 때 다시 만든다
  } finally {
    for (const k in stand) { if (saved[k]) Object.defineProperty(gl, k, saved[k]); else delete gl[k]; }
    renderer.debug.checkShaderErrors = check;
  }
  return kept;
}

// slice ms마다 브라우저에 차례를 넘긴다. 상태(variants)는 그리는 동안에만 켠다
async function drawEach(renderer, scene, camera, list, target, cancelled, slice, on, off) {
  const seen = new Set();
  let t0 = performance.now();
  for (const o of list) {
    if (cancelled()) return;
    const key = `${[].concat(o.material).map(m => m.uuid)}|${o.geometry?.uuid}|${o.type}`;
    if (seen.has(key)) continue; // 같은 재질·모양은 한 번이면 된다
    seen.add(key);
    on();
    try { showing(list, [o], () => drawTo(renderer, target, scene, camera)); } finally { off(); }
    if (performance.now() - t0 > slice) { await wait(0); t0 = performance.now(); }
  }
}
