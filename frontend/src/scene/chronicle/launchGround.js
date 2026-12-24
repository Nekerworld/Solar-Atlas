// 발사장 주변 평지: 지역마다 다른 흙과 풀 색에 얼룩을 더하고, 멀리서는 지구 표면으로 자연스럽게 이어진다.
import * as THREE from "three";
import { horizonHaze } from "./skyDome";

// [위도, 경도, 반경(도), 바탕색, 얼룩색]
const REGIONS = [
  [28.5, -80.6, 1, "#5f6a49", "#8b8663"],    // 케이프커내버럴: 덤불과 모래
  [34.7, -120.6, 1, "#7d7755", "#5d6545"],   // 밴던버그: 마른 풀 언덕
  [45.95, 63.4, 1.5, "#8d7d5b", "#6f6a48"],  // 바이코누르: 스텝
  [48.8, 66, 4.5, "#8b7f58", "#737048"],     // 카자흐 초원 착륙지
  [42.3, 111.4, 2, "#8a7c55", "#6d6c48"],    // 내몽골 초원 착륙지
  [34.93, -117.82, 1, "#a8926d", "#8c7a59"], // 에드워즈: 모하비 마른 호수
  [48.6, 46.2, 1.5, "#8f8260", "#6f6d4a"],   // 카푸스틴야르
  [40.96, 100.3, 2, "#a28d69", "#8a7657"],   // 주취안: 고비 사막
  [28.24, 102.03, 1, "#5c6a41", "#7f7350"],  // 시창: 산골짜기
  [19.6, 110.95, 1, "#4f6a3d", "#8d8258"],   // 원창
  [5.24, -52.77, 1, "#48613a", "#6d6b45"],   // 쿠루: 열대 초지
  [30.4, 130.97, 2, "#546b40", "#767150"],   // 다네가시마·우치노우라
  [34.43, 127.53, 1, "#566842", "#7a7354"],  // 나로
  [13.72, 80.23, 1, "#647049", "#96895f"],   // 스리하리코타
  [26, -97.16, 1, "#8c8563", "#6a6d4c"],     // 보카치카: 갯벌
  [30.88, -3.03, 2, "#b1935f", "#94784e"],   // 하마기르: 사하라
  [-30.95, 136.5, 2, "#a5714a", "#7e6446"],  // 우메라: 붉은 흙
  [35.23, 53.92, 2, "#a68d69", "#8a7759"],   // 셈난
  [31.88, 34.68, 1, "#a3946c", "#6f7049"],   // 팔마힘
  [9.05, 167.74, 1, "#1c5a72", "#2f8a94"],   // 오멜렉: 산호초 바다
  [-39.26, 177.86, 1, "#6d7a48", "#8d8558"], // 마히아: 목초지 반도
  [39.66, 124.7, 1, "#6f6f4d", "#87795a"],   // 서해 발사장
  [54.17, 13.8, 1, "#5f7048", "#7d7a56"],    // 페네뮌데: 해안 숲
  [32, -106, 2.5, "#9f8c69", "#75704f"],     // 뉴멕시코·서부 텍사스
];
const FALLBACK = ["#66704c", "#87805b"];

export function launchGroundColors([lat, lon] = []) {
  const region = REGIONS.find(([a, b, r]) => Math.abs(a - lat) < r && Math.abs(b - lon) < r);
  return region ? region.slice(3) : FALLBACK;
}

export function launchGroundMaterial(site) {
  const [base, patch] = launchGroundColors(site);
  const material = new THREE.MeshStandardMaterial({ color: base, roughness: 1, metalness: 0 });
  material.onBeforeCompile = shader => {
    shader.uniforms.uPatch = { value: new THREE.Color(patch) };
    shader.uniforms.uHaze = horizonHaze.color;
    shader.uniforms.uHazeAmount = horizonHaze.amount;
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec2 vField;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvField = position.xy;"); // 발사점 기준 미터
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `#include <common>
        varying vec2 vField;
        uniform vec3 uPatch, uHaze;
        uniform float uHazeAmount;
        float fieldHash(vec2 p) { p = fract(p * vec2(0.1031, 0.1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
        float fieldNoise(vec2 p) {
          vec2 i = floor(p), f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          return mix(mix(fieldHash(i), fieldHash(i + vec2(1.0, 0.0)), f.x), mix(fieldHash(i + vec2(0.0, 1.0)), fieldHash(i + 1.0), f.x), f.y);
        }
        // 화면에서 한 픽셀보다 잘아지는 무늬는 평균값으로 지워 먼 곳이 지글거리지 않게 한다
        float fieldLayer(float size) {
          float px = max(length(dFdx(vField)), length(dFdy(vField)));
          return mix(fieldNoise(vField / size), 0.5, smoothstep(0.25, 1.0, px / size));
        }`)
      .replace("#include <color_fragment>", `#include <color_fragment>
        float reach = length(vField);
        float wide = fieldLayer(420.0) * 0.6 + fieldLayer(130.0) * 0.4;
        float fine = fieldLayer(28.0) * 0.55 + fieldLayer(7.0) * 0.45;
        diffuseColor.rgb = mix(diffuseColor.rgb, uPatch, smoothstep(0.38, 0.7, wide * 0.7 + fine * 0.3));
        diffuseColor.rgb *= 0.84 + 0.32 * fine;
        diffuseColor.a *= 1.0 - smoothstep(45000.0, 110000.0, reach);`)
      // 멀수록 지평선의 하늘색에 묻힌다
      .replace("#include <output_fragment>", `outgoingLight += diffuseColor.rgb * uHaze * 0.5; // 하늘빛
        outgoingLight = mix(outgoingLight, uHaze, (1.0 - exp(-reach / 7000.0)) * uHazeAmount);
        #include <output_fragment>`);
  };
  material.customProgramCacheKey = () => "launch-ground";
  return material;
}

// 지구본 위, 가까운 모형 아래에 그리는 넓은 평지. 단위 m, +Z가 하늘 쪽(먼 장면에 넣는다)
export function buildGroundField(material) {
  const field = new THREE.Mesh(new THREE.PlaneGeometry(240000, 240000), material);
  Object.assign(material, { transparent: true, depthTest: false, depthWrite: false });
  field.renderOrder = 2;
  field.name = "launch_ground";
  return field;
}
