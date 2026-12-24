// 금성·타이탄처럼 대기가 아주 두꺼운 곳에 서면 하늘(별·행성·태양 원반)이 보이지 않는다.
// 천구 위에 화면 전체를 덮는 막을 그려, 지평선 위는 대기로 완전히 가리고 땅은 안개 너머로 보이게 한다.
// 땅은 시선이 지나는 안개의 양(광학 깊이)만큼 가려진다: 발밑은 또렷하고, 먼 곳(지평선 쪽)과
// 높은 곳에서 내려다본 땅은 흐리다. 밝기와 색은 태양 고도로 정한다.

/** 하늘을 가리는 대기. 화성처럼 얇은 대기는 넣지 않는다(그곳은 예전처럼 '구름' 버튼). */
export const THICK_ATMOSPHERES = Object.freeze({
  // 금성 지표: 햇빛의 몇 %만 구름을 지나 오고, 짧은 파장이 먼저 흡수되어 누런 주황빛이 된다
  // visibility: 지표에서 빛이 1/e로 줄어드는 거리(m), hazeHeight: 안개 밀도가 1/e로 줄어드는 높이(m),
  // groundLight: 한낮에 땅에 닿는 빛(구름에 걸러진 확산광)의 상대 밝기
  venus: Object.freeze({ day: [0.62, 0.4, 0.17], twilight: [0.2, 0.09, 0.035], night: [0.012, 0.006, 0.003], sunGlow: 0.35,
    visibility: 2750, hazeHeight: 15800, groundLight: 0.6 }),
  // 타이탄 지표: 햇빛 자체가 지구의 1%이고 메테인 안개가 더 걸러 어두운 주황빛이 된다
  titan: Object.freeze({ day: [0.3, 0.18, 0.075], twilight: [0.09, 0.05, 0.02], night: [0.006, 0.004, 0.003], sunGlow: 0.25,
    visibility: 3600, hazeHeight: 20000, groundLight: 0.45 }),
});

export function hasThickAtmosphere(body) {
  return Object.hasOwn(THICK_ATMOSPHERES, String(body ?? "").toLowerCase());
}

const smoothstep = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

// 매끈한 구에서는 지표의 눈높이로 본 지평선이 수십~수백 m 앞이라 안개가 거의 끼지 않는다.
// 실제 지형의 기복을 대신해 시선 거리를 이 높이만큼 더 높은 데서 본 것처럼 늘린다.
export const TERRAIN_RELIEF_M = 25;

/**
 * 땅으로 향한 시선이 지나는 안개의 투과율(0 가림 ~ 1 또렷).
 *
 * @param {string} body
 * @param {number} height 관측 고도(m)
 * @param {number} depression 기하학적 지평선 아래로 내려다본 각의 사인값(0 지평선 ~ 1 발밑)
 */
export function groundTransmittance(body, height, depression) {
  const air = THICK_ATMOSPHERES[String(body ?? "").toLowerCase()];
  if (!air) return 1;
  const h = Math.max(0, height);
  const distance = (h + TERRAIN_RELIEF_M) / Math.max(depression, 1e-4);
  // 지수 분포 안개를 관측 고도에서 땅까지 지나며 만나는 평균 밀도
  const density = h < 1 ? 1 : air.hazeHeight * (1 - Math.exp(-h / air.hazeHeight)) / h;
  return Math.exp(-distance * density / air.visibility);
}

/**
 * 태양 고도(도)에서 대기 막의 바탕색(sRGB 0~1)과 해 쪽 밝음의 세기.
 *
 * @param {string} body
 * @param {number} sunAltitude 도
 * @returns {{color: number[], glow: number}|null}
 */
export function atmosphereVeilColor(body, sunAltitude) {
  const air = THICK_ATMOSPHERES[String(body ?? "").toLowerCase()];
  if (!air) return null;
  // 해가 지평선 아래 12°부터 박명, 지평선 위 20°쯤이면 한낮 밝기
  const dusk = smoothstep(-12, 0, sunAltitude);
  const day = smoothstep(0, 20, sunAltitude);
  const color = air.night.map((night, i) => {
    const twilight = night + (air.twilight[i] - night) * dusk;
    return twilight + (air.day[i] - twilight) * day;
  });
  // 땅에 닿는 빛: 하늘 밝기를 따르고, 한낮에 groundLight
  const luma = c => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  const ground = air.groundLight * Math.min(1, luma(color) / luma(air.day));
  return { color, glow: air.sunGlow * dusk, ground };
}

const VERTEX = /* glsl */ `
varying vec2 vNdc;
void main() {
  vNdc = position.xy;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}`;

const FRAGMENT = /* glsl */ `
uniform vec2 uTanHalf;   // 화면 가장자리까지의 tan(가로·세로 반화각)
uniform mat4 uCameraWorld;
uniform vec3 uUp;
uniform vec3 uSun;
uniform vec3 uColor;
uniform float uGlow;
uniform float uHorizon;   // 기하학적 지평선 방향의 (시선·위쪽) 값(높을수록 음수)
uniform float uHeight;    // 관측 고도(m)
uniform float uDensity;   // 관측 고도에서 땅까지의 평균 안개 밀도 / 가시거리(1/m)
uniform float uGroundLight;
uniform vec3 uEast;
uniform vec3 uNorth;
uniform sampler2D uSilhouette; // 방위마다 능선 실루엣: r = 땅에서 솟은 높이(m), g = 능선까지 거리(m)
uniform float uHasSilhouette;
uniform float uRadius;
varying vec2 vNdc;
void main() {
  // 투영 역행렬은 엔진의 아주 먼 far 평면에서 정밀도가 무너지므로 화각으로 시선을 만든다
  vec3 dir = normalize(mat3(uCameraWorld) * vec3(vNdc * uTanHalf, -1.0));
  float altitude = dot(dir, uUp);
  // 안개 빛: 지평선 쪽이 약간 밝고, 해가 있는 쪽이 넓게 밝다(원반은 보이지 않는다)
  float horizon = 1.0 + 0.18 * (1.0 - smoothstep(0.0, 0.5, abs(altitude)));
  float sunward = pow(max(dot(dir, uSun), 0.0), 3.0);
  vec3 fog = min(uColor * horizon * (1.0 + uGlow * sunward * 2.0), vec3(1.0));
  float depression = uHorizon - altitude;
  float distance = (uHeight + ${TERRAIN_RELIEF_M.toFixed(1)}) / max(depression, 1e-4);
  if (depression <= 0.0 && uHasSilhouette > 0.5) {
    // 지평선 위로 솟은 능선(skyHorizonTerrain)은 땅으로 본다
    float azimuth = atan(dot(dir, uEast), dot(dir, uNorth)) / 6.28318530718;
    vec4 ridge = texture2D(uSilhouette, vec2(fract(azimuth), 0.5));
    // 지금 관측 고도에서 본 능선 꼭대기의 고도각(구의 휨 포함)
    float rise = ridge.r - uHeight - ridge.g * ridge.g / (2.0 * uRadius);
    if (asin(clamp(altitude, -1.0, 1.0)) < atan(rise, ridge.g)) {
      depression = 1e-4;
      distance = max(ridge.g, 100.0);
    }
  }
  if (depression <= 0.0) {
    // 지평선 위: 하늘은 대기에 완전히 가려진다
    gl_FragColor = vec4(fog, 1.0);
    return;
  }
  // 땅: 시선 거리만큼 안개에 가리고(투과율 t), 땅 자체는 구름에 걸러진 확산광(uGroundLight)만 받는다.
  // 결과 = 안개·(1 − t) + 땅·t·빛 → 보통 알파 섞기로 쓰면 a = 1 − t·빛, 색 = 안개·(1 − t)/a
  float t = exp(-distance * uDensity);
  float a = 1.0 - t * uGroundLight;
  gl_FragColor = vec4(fog * (1.0 - t) / max(a, 1e-3), a);
}`;

/**
 * 천구 엔진 장면에 넣는 대기 막.
 *
 * @param {object} three 엔진의 three 모듈
 * @param {object} scene 엔진 장면
 */
export function createAtmosphereVeil(three, scene) {
  const geometry = new three.PlaneGeometry(2, 2);
  const material = new three.ShaderMaterial({
    vertexShader: VERTEX,
    fragmentShader: FRAGMENT,
    uniforms: {
      uTanHalf: { value: new three.Vector2(1, 1) },
      uCameraWorld: { value: new three.Matrix4() },
      uUp: { value: new three.Vector3(0, 1, 0) },
      uSun: { value: new three.Vector3(0, 1, 0) },
      uColor: { value: new three.Vector3() },
      uGlow: { value: 0 },
      uHorizon: { value: 0 },
      uHeight: { value: 0 },
      uDensity: { value: 0 },
      uGroundLight: { value: 1 },
      uEast: { value: new three.Vector3(1, 0, 0) },
      uNorth: { value: new three.Vector3(0, 0, 1) },
      uSilhouette: { value: null },
      uHasSilhouette: { value: 0 },
      uRadius: { value: 1 },
    },
    transparent: true,
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
  });
  const mesh = new three.Mesh(geometry, material);
  mesh.frustumCulled = false;
  mesh.renderOrder = 1e9;
  mesh.visible = false;
  mesh.name = "atlas-thick-atmosphere";
  scene.add(mesh);
  let silhouetteSource = null;
  let silhouetteTexture = null;
  const observerPosition = new three.Vector3();
  const centerPosition = new three.Vector3();
  const sunPosition = new three.Vector3();

  return {
    /**
     * @param {{camera: object, observer: object|null, sun: object|null, body: string, latitude: number,
     *   longitude: number, active: boolean}} options
     */
    update({ camera, observer, sun, body, latitude, longitude, active, silhouette = null }) {
      const on = Boolean(active && observer && sun && camera.platform?.parent === observer
        && Number.isFinite(latitude) && Number.isFinite(longitude));
      mesh.visible = on;
      if (!on) return;
      const uniforms = material.uniforms;
      const d = Math.PI / 180, p = latitude * d, l = longitude * d;
      // atlasSurfacePosition과 같은 천체 고정 좌표: y = 극, x = cos l, z = −sin l
      uniforms.uUp.value.set(Math.cos(p) * Math.cos(l), Math.sin(p), -Math.cos(p) * Math.sin(l))
        .transformDirection(observer.matrixWorld);
      uniforms.uEast.value.set(-Math.sin(l), 0, -Math.cos(l)).transformDirection(observer.matrixWorld);
      uniforms.uNorth.value.set(-Math.sin(p) * Math.cos(l), Math.cos(p), Math.sin(p) * Math.sin(l))
        .transformDirection(observer.matrixWorld);
      if (silhouette !== silhouetteSource) {
        silhouetteSource = silhouette;
        silhouetteTexture?.dispose();
        silhouetteTexture = null;
        if (silhouette) {
          const size = silhouette.heights.length;
          const data = new Float32Array(size * 4);
          for (let i = 0; i < size; i++) {
            data[i * 4] = silhouette.heights[i];
            data[i * 4 + 1] = silhouette.distances[i];
          }
          silhouetteTexture = new three.DataTexture(data, size, 1, three.RGBAFormat, three.FloatType);
          silhouetteTexture.wrapS = three.RepeatWrapping;
          // 실수 텍스처의 선형 보간은 지원되지 않는 기기가 있어(그러면 0을 읽는다) 가장 가까운 칸을 읽는다
          silhouetteTexture.magFilter = three.NearestFilter;
          silhouetteTexture.minFilter = three.NearestFilter;
          silhouetteTexture.generateMipmaps = false;
          silhouetteTexture.needsUpdate = true;
        }
        uniforms.uSilhouette.value = silhouetteTexture;
        uniforms.uHasSilhouette.value = silhouetteTexture ? 1 : 0;
      }
      uniforms.uRadius.value = observer.props?.radius?.scalar || 1;
      camera.getWorldPosition(observerPosition);
      sun.getWorldPosition(sunPosition);
      uniforms.uSun.value.copy(sunPosition).sub(observerPosition).normalize();
      const sunAltitude = Math.asin(Math.max(-1, Math.min(1, uniforms.uSun.value.dot(uniforms.uUp.value)))) / d;
      const tone = atmosphereVeilColor(body, sunAltitude);
      uniforms.uColor.value.set(...tone.color);
      uniforms.uGlow.value = tone.glow;
      uniforms.uGroundLight.value = tone.ground;
      // 관측 고도는 카메라가 천체 중심에서 떨어진 거리로 잰다(관측 고도 설정·눈높이가 모두 들어간다)
      const radius = observer.props?.radius?.scalar;
      const air = THICK_ATMOSPHERES[String(body).toLowerCase()];
      const height = radius > 0 ? Math.max(0, observerPosition.distanceTo(observer.getWorldPosition(centerPosition)) - radius) : 0;
      uniforms.uHeight.value = height;
      uniforms.uHorizon.value = radius > 0 ? -Math.sqrt(height * (2 * radius + height)) / (radius + height) : 0;
      // groundTransmittance와 같은 밀도: exp(-거리·밀도/가시거리)
      uniforms.uDensity.value = (height < 1 ? 1 : air.hazeHeight * (1 - Math.exp(-height / air.hazeHeight)) / height) / air.visibility;
      camera.updateMatrixWorld();
      const tanHalf = Math.tan((camera.fov * Math.PI) / 360) / (camera.zoom || 1);
      uniforms.uTanHalf.value.set(tanHalf * camera.aspect, tanHalf);
      uniforms.uCameraWorld.value.copy(camera.matrixWorld);
    },
    /** 지금 막이 하늘을 가리고 있는지 */
    get active() {
      return mesh.visible;
    },
    dispose() {
      silhouetteTexture?.dispose();
      mesh.removeFromParent();
      geometry.dispose();
      material.dispose();
    },
  };
}
