// 지구가 아닌 천체에서 노출(측광)을 땅 기준으로 맞춘다.
// 엔진은 화면 전체를 작은 격자로 줄여 밝기를 재고 노출을 정한다. 그래서 하늘이 많이 보이면(검은 하늘)
// 노출이 오르고 땅만 보이면 내려가, 같은 땅이 시선에 따라 밝아졌다 어두워졌다 했다.
// 측광 격자에서 지평선 위(하늘) 칸을 땅 칸의 평균으로 바꿔 '땅만 본 것처럼' 잰다. 그러면 땅이 보이는 동안은
// 어디를 보든 땅 밝기가 같다. 땅이 거의 안 보이면 엔진 측광을 그대로 쓴다(맞출 땅이 없다).

/** 땅 칸이 이 비율보다 적으면 땅 기준으로 재지 않는다 */
export const GROUND_METER_MIN_FRACTION = 0.05;

/**
 * 측광 격자의 하늘 칸을 땅 칸 평균으로 채운다.
 *
 * @param {ArrayLike<number>} pixels RGBA 격자(엔진 측광 버퍼)
 * @param {(index: number) => boolean} isGround 칸 번호(픽셀 순서)가 땅인지
 * @returns {Float32Array|Uint8Array|null} 바꾼 격자. 땅이 너무 적으면 null(엔진 측광 그대로)
 */
export function groundMeterPixels(pixels, isGround) {
  const count = Math.floor(pixels.length / 4);
  if (!count) return null;
  const sum = [0, 0, 0, 0];
  const ground = new Uint8Array(count);
  let grounds = 0;
  for (let i = 0; i < count; i++) {
    if (!isGround(i)) continue;
    ground[i] = 1;
    grounds += 1;
    for (let c = 0; c < 4; c++) sum[c] += pixels[i * 4 + c];
  }
  if (grounds < Math.max(1, GROUND_METER_MIN_FRACTION * count)) return null;
  const mean = sum.map(value => value / grounds);
  const result = new pixels.constructor(pixels.length);
  for (let i = 0; i < count; i++) {
    for (let c = 0; c < 4; c++) result[i * 4 + c] = ground[i] ? pixels[i * 4 + c] : mean[c];
  }
  return result;
}

/**
 * 측광 격자 한 칸(아래 줄부터, readPixels 순서)의 시선이 지평선 아래인지 판정하는 함수를 만든다.
 *
 * @param {object} three 엔진의 three 모듈
 * @param {object} camera 천구 카메라
 * @param {{x:number,y:number,z:number}} up 관측 지점의 위쪽(세계 좌표, 단위 벡터)
 * @param {number} side 격자 한 변 칸 수
 */
export function groundClassifier(three, camera, up, side) {
  camera.updateMatrixWorld();
  const inverse = new three.Matrix4().multiplyMatrices(camera.matrixWorld, camera.projectionMatrixInverse);
  const origin = new three.Vector3().setFromMatrixPosition(camera.matrixWorld);
  const point = new three.Vector3();
  return (index) => {
    const x = index % side;
    const y = Math.floor(index / side);
    point.set(((x + 0.5) / side) * 2 - 1, ((y + 0.5) / side) * 2 - 1, 0.5).applyMatrix4(inverse).sub(origin);
    return point.dot(up) < 0;
  };
}
