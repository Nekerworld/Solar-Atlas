<script setup>
import { trackDebugRenderer } from "../data/debugMetrics";

import { onBeforeUnmount, onMounted, ref } from "vue";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { isLowQuality, renderPixelRatio } from "../data/preferences";
import { textureImage } from "../scene/textureBitmaps";
import { createPlanetaryRings, updatePlanetaryRings } from "../scene/planetaryRings";
import { reducedMotion } from "../scene/viewTransitions";

const props = defineProps({ entry: { type: Object, required: true } });
const host = ref(null);
const failed = ref(false);
let dispose;

onMounted(() => {
  let renderer;
  try {
    renderer = trackDebugRenderer(new THREE.WebGLRenderer({ alpha: true, antialias: true }), "코덱스");
  } catch {
    failed.value = true;
    return;
  }
  let removed = false;
  const maps = [];
  async function loadMap(path, width) {
    const image = await textureImage(path, width);
    if (!image || removed) return null;
    const map = new THREE.Texture(image);
    map.flipY = !(image instanceof ImageBitmap);
    map.encoding = THREE.sRGBEncoding;
    map.anisotropy = 4;
    map.needsUpdate = true;
    maps.push(map);
    return map;
  }
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 20);
  const data = props.entry.record;
  const rings = createPlanetaryRings(data.name);
  const ringRadius = data.ring ? data.ring.outerRadius * 2 / data.radius : 0;
  // 고리가 있으면 고리까지 들어오도록 물러선다
  camera.position.set(0, ringRadius ? 1.7 : .5, ringRadius ? 6.6 : 3.75);
  renderer.setPixelRatio(renderPixelRatio(2));
  renderer.outputEncoding = THREE.sRGBEncoding;
  host.value.append(renderer.domElement);
  const geometry = new THREE.SphereGeometry(1, 48, 32);
  // 태양은 스스로 빛나고, 나머지는 왼쪽 위에서 햇빛을 받는다
  const material = data.isLight || data.name === "Sun"
    ? new THREE.MeshBasicMaterial({ color: data.color ?? 0x8b97ad }) : new THREE.MeshLambertMaterial({ color: data.color ?? 0x8b97ad });
  const globe = new THREE.Mesh(geometry, material);
  globe.rotation.y = -Math.PI / 2; // 경도 0도(달은 앞면)가 먼저 보이게
  const tilted = new THREE.Group();
  tilted.rotation.z = -Math.min(data.axialTilt || 0, 1.71);
  tilted.add(globe);
  const sunlight = new THREE.DirectionalLight(0xffffff, 1.25);
  sunlight.position.set(-3.2, 1.6, 2.6);
  scene.add(tilted, sunlight, new THREE.AmbientLight(0x8fa6d0, .1));
  const extras = [];
  if (ringRadius) {
    const inner = data.ring.innerRadius * 2 / data.radius;
    const ringGeometry = new THREE.RingGeometry(inner, ringRadius, 96);
    const { position, uv } = ringGeometry.attributes;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, (Math.hypot(position.getX(i), position.getY(i)) - inner) / (ringRadius - inner), .5);
    const ringMaterial = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, side: THREE.DoubleSide, color: 0xd8d4c8 });
    // 행성 그림자가 고리에 진다: 햇빛 반대편에서 행성 원통 안에 드는 부분을 어둡게 한다
    const toward = sunlight.position.clone().normalize();
    ringMaterial.onBeforeCompile = shader => {
      shader.uniforms.uToward = { value: toward };
      shader.vertexShader = "varying vec3 vWorld;\n" + shader.vertexShader.replace("#include <project_vertex>", "vWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;\n#include <project_vertex>");
      shader.fragmentShader = "uniform vec3 uToward;\nvarying vec3 vWorld;\n" + shader.fragmentShader.replace("#include <tonemapping_fragment>",
        "float along = dot(vWorld, uToward);\nfloat shade = along < 0.0 ? smoothstep(0.96, 1.03, length(vWorld - uToward * along)) : 1.0;\ngl_FragColor.rgb *= mix(0.06, 1.0, shade);\n#include <tonemapping_fragment>");
    };
    const ring = new THREE.Mesh(ringGeometry, ringMaterial);
    ring.rotation.x = Math.PI / 2;
    tilted.add(ring);
    extras.push(ringGeometry, ringMaterial);
    void loadMap(data.ring.textureSrc, 1024).then(map => { if (map) { ringMaterial.map = map; ringMaterial.opacity = 1; ringMaterial.needsUpdate = true; render(); } });
  } else if (rings) {
    updatePlanetaryRings(rings, 1, true);
    rings.material.opacity = .3; // 유니버스보다 가까이서 보므로 조금 더 드러낸다
    tilted.add(rings);
    extras.push(rings.geometry, rings.material);
  }
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enablePan = false;
  controls.enableZoom = false;
  function render() {
    renderer.render(scene, camera);
  }
  controls.addEventListener("change", render);
  // 천천히 도는 자전: 초당 30장이면 충분하고, 화면 밖이거나 탭이 가려지면 그리지 않는다
  let frame = 0, last = 0, onScreen = true;
  const spin = data.rotationPeriod < 0 ? -.12 : .12;
  function animate(now) {
    frame = requestAnimationFrame(animate);
    if (!onScreen || now - last < 32) return;
    globe.rotation.y += spin * Math.min(.1, (now - last) / 1000);
    last = now;
    render();
  }
  const visibility = new IntersectionObserver(([entry]) => { onScreen = entry.isIntersecting; });
  visibility.observe(host.value);
  if (!reducedMotion()) frame = requestAnimationFrame(animate);
  const observer = new ResizeObserver(() => {
    const { clientWidth, clientHeight } = host.value;
    if (!clientWidth || !clientHeight) return;
    camera.aspect = clientWidth / clientHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(clientWidth, clientHeight, false);
    render();
  });
  observer.observe(host.value);
  // 화면에 보이는 크기면 2K로 충분하다(저사양은 1K). 디코딩은 워커가 한다
  void loadMap(data.textureSrc, isLowQuality() ? 1024 : 2048).then(map => {
    if (removed) return;
    if (!map) { failed.value = true; return; }
    material.color.set(0xffffff);
    material.map = map;
    material.needsUpdate = true;
    render();
  });
  dispose = () => {
    removed = true;
    cancelAnimationFrame(frame);
    visibility.disconnect();
    observer.disconnect();
    controls.dispose();
    geometry.dispose();
    material.dispose();
    for (const item of [...maps, ...extras]) item.dispose();
    renderer.dispose();
  };
});

onBeforeUnmount(() => dispose?.());
</script>

<template>
  <div class="codex-model">
    <div ref="host" class="codex-model-canvas" v-show="!failed" aria-label="천체 표면 3D 미리보기"></div>
    <p v-if="failed" role="status">3D 미리보기를 표시할 수 없습니다.</p>
    <p v-else>드래그해서 돌려 볼 수 있다 · Solar Atlas 표면 지도로 그린 모형</p>
  </div>
</template>

<style scoped>
.codex-model-canvas { aspect-ratio: 1.25; min-height: 140px; cursor: grab; }
.codex-model-canvas:active { cursor: grabbing; }
.codex-model-canvas :deep(canvas) { display: block; width: 100%; height: 100%; }
.codex-model p { margin: 5px 0 0; color: #b6c2d5; font-size: 12px; }
</style>

