import * as THREE from "three";

// 평면 이미지로 굽기: 늘 같은 무늬인데 픽셀마다 잡음을 다시 계산하던 것(가스 안개·배경복사 얼룩·먼 은하)을
// GPU로 한 번만 그려 텍스처로 만들어 두고, 장면에서는 그 그림을 붙이기만 한다.
// createBaked로 자리를 만들어 두면 다음 flushBakes(renderer) 때 그려진다. 그래픽 장치를 잃었다 되찾으면 다시 굽는다.
const jobs = new Set();

// fragment: vec4 bake(vec2 uv) 를 정의한 GLSL. uv는 0–1
export function createBaked(fragment, width, height, { mipmaps = true, repeatX = false } = {}) {
  const target = new THREE.WebGLRenderTarget(width, height, {
    depthBuffer: false, generateMipmaps: mipmaps, magFilter: THREE.LinearFilter, minFilter: mipmaps ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter,
    wrapS: repeatX ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping,
  });
  const job = { target, fragment, done: false };
  jobs.add(job);
  return { texture: target.texture, dispose() { jobs.delete(job); target.dispose(); } };
}

// 여러 장면이 같이 쓰는 그림: 처음 쓸 때 한 번 만들고, 쓰는 곳이 모두 없어지면 지운다
export function sharedBake(make) {
  let baked = null, users = 0;
  return () => {
    baked ??= make(); users++;
    const mine = baked; let released = false;
    return { texture: mine.texture, dispose() { if (released) return; released = true; if (--users === 0) { mine.dispose(); baked = null; } } };
  };
}

export function flushBakes(renderer) {
  let quad = null;
  for (const job of jobs) {
    if (job.done) continue;
    quad ??= { scene: new THREE.Scene(), camera: new THREE.Camera(), geometry: new THREE.PlaneGeometry(2, 2), before: renderer.getRenderTarget() };
    const material = new THREE.ShaderMaterial({
      blending: THREE.NoBlending, depthTest: false, depthWrite: false,
      vertexShader: "varying vec2 vB; void main(){ vB = uv; gl_Position = vec4(position.xy, 0., 1.); }",
      fragmentShader: `varying vec2 vB; ${job.fragment}\nvoid main(){ gl_FragColor = bake(vB); }`,
    });
    const mesh = new THREE.Mesh(quad.geometry, material);
    mesh.frustumCulled = false;
    quad.scene.add(mesh);
    renderer.setRenderTarget(job.target);
    renderer.render(quad.scene, quad.camera);
    quad.scene.remove(mesh);
    material.dispose();
    job.done = true;
  }
  if (quad) { renderer.setRenderTarget(quad.before); quad.geometry.dispose(); }
}

export function rebakeAll() { for (const job of jobs) job.done = false; }

// 부드러운 기체처럼 광선을 여러 번 따라가는 무거운 물체를 낮은 해상도 이미지로 먼저 그리고, 화면에는 그 이미지를 늘려 붙인다.
// 무거운 계산을 하는 픽셀 수가 scale²로 준다. 빛을 더하기만 하는(가산 혼합) 재질에 쓴다
export function drawAtLowRes(mesh, scale = 0.5) {
  const heavy = mesh.material;
  const target = new THREE.WebGLRenderTarget(4, 4, { depthBuffer: false, type: THREE.HalfFloatType });
  const flat = new THREE.ShaderMaterial({
    uniforms: { map: { value: target.texture } }, transparent: true, depthWrite: false, side: heavy.side,
    blending: heavy.blending, blendEquation: heavy.blendEquation, blendSrc: heavy.blendSrc, blendDst: heavy.blendDst, blendSrcAlpha: heavy.blendSrcAlpha, blendDstAlpha: heavy.blendDstAlpha,
    vertexShader: "varying vec4 vC; void main(){ vC = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_Position = vC; }",
    fragmentShader: "uniform sampler2D map; varying vec4 vC; void main(){ gl_FragColor = vec4(texture2D(map, vC.xy / vC.w * 0.5 + 0.5).rgb, 0.0); }",
  });
  const scene = new THREE.Scene(), copy = new THREE.Mesh(mesh.geometry, heavy);
  scene.autoUpdate = false; copy.matrixAutoUpdate = false; copy.frustumCulled = false; scene.add(copy);
  const size = new THREE.Vector2(), clear = new THREE.Color();
  mesh.material = flat;
  mesh.userData.innerMaterials = [heavy]; // 예열(genesisWarmup)이 안쪽 재질까지 챙기게 한다
  mesh.onBeforeRender = (renderer, _, camera) => {
    renderer.getDrawingBufferSize(size).multiplyScalar(scale).floor();
    target.setSize(Math.max(4, size.x), Math.max(4, size.y));
    copy.matrixWorld.copy(mesh.matrixWorld);
    const before = renderer.getRenderTarget(), alpha = renderer.getClearAlpha(), auto = renderer.autoClear;
    renderer.getClearColor(clear);
    renderer.setRenderTarget(target); renderer.setClearColor(0x000000, 0); renderer.autoClear = true;
    renderer.render(scene, camera);
    renderer.setRenderTarget(before); renderer.setClearColor(clear, alpha); renderer.autoClear = auto;
  };
  return { dispose() { target.dispose(); flat.dispose(); heavy.dispose(); } };
}
