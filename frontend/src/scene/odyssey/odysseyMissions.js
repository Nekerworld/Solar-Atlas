import { Vector3 } from "three";

// 오디세이 탐사 콘텐츠: 명소 착륙 미션, 현상 관측 지점, 천체 스캔 자료.
// 위경도는 유니버스 모드의 지표 지명(catalog/sqlite/surface.json)과 같은 값이다.

// ---------------------------------------------------------------- 명소 착륙 미션
// 착륙 지점에서 LAND_RADIUS_KM 안에 착륙하면 완료
export const LAND_RADIUS_KM = 8;
export const LANDING_MISSIONS = [
  { id: "land:apollo11", body: "Moon", name: "아폴로 11호 착륙지", lat: 0.674, lon: 23.473,
    text: "1969년 7월 20일, 닐 암스트롱과 버즈 올드린이 인류 최초로 달에 발을 디딘 고요의 바다 남서쪽 평지예요." },
  { id: "land:apollo17", body: "Moon", name: "아폴로 17호 착륙지", lat: 20.19, lon: 30.772,
    text: "1972년, 마지막 유인 달 탐사가 내린 타우루스-리트로 계곡이에요. 지질학자 해리슨 슈미트가 처음으로 달을 걸었어요." },
  { id: "land:change4", body: "Moon", name: "창어 4호 착륙지", lat: -45.444, lon: 177.601,
    text: "2019년 중국 창어 4호가 인류 최초로 달 뒷면에 내린 폰 카르만 크레이터예요. 지구가 보이지 않는 곳이라 중계 위성을 썼어요." },
  { id: "land:tycho", body: "Moon", name: "티코 크레이터", lat: -43.2958, lon: -11.2153,
    text: "약 1억 년 전에 생긴 젊은 크레이터예요. 사방으로 뻗은 밝은 광조가 보름달에서도 맨눈으로 보여요." },
  { id: "land:curiosity", body: "Mars", name: "큐리오시티 착륙지", lat: -4.589, lon: 137.441,
    text: "2012년 큐리오시티가 내린 게일 크레이터예요. 한때 호수였던 흔적을 찾아 가운데의 샤프 산을 오르고 있어요." },
  { id: "land:perseverance", body: "Mars", name: "퍼서비어런스 착륙지", lat: 18.444, lon: 77.451,
    text: "2021년 퍼서비어런스가 내린 예제로 크레이터예요. 옛 강 삼각주에서 생명의 흔적을 담은 암석 표본을 모으고 있어요." },
  { id: "land:olympus", body: "Mars", name: "올림푸스산", lat: 18.6528, lon: -133.8025,
    text: "태양계에서 가장 높은 화산이에요. 높이는 약 22 km로 에베레스트의 2.5배, 지름은 한반도만 해요." },
  { id: "land:hellas", body: "Mars", name: "헬라스 분지", lat: -42.4301, lon: 70.5025,
    text: "지름 2,300 km, 깊이 7 km가 넘는 거대한 충돌 분지예요. 화성에서 기압이 가장 높은 곳이에요." },
  { id: "land:marineris", body: "Mars", name: "마리네리스 협곡", lat: -14.0059, lon: -58.5877,
    text: "길이 4,000 km, 깊이 최대 7 km의 협곡이에요. 지구에 있었다면 미국 대륙을 가로질렀을 거예요." },
  { id: "land:naro", body: "Earth", name: "나로우주센터", lat: 34.43, lon: 127.53,
    text: "전라남도 고흥의 한국 우주 발사장이에요. 2022년 누리호가 이곳에서 처음으로 위성을 궤도에 올렸어요." },
  { id: "land:ksc", body: "Earth", name: "케네디 우주센터", lat: 28.61, lon: -80.6,
    text: "아폴로 11호가 달로 떠난 발사장이에요. 지금도 유인 우주선과 대형 로켓이 이곳에서 발사돼요." },
  { id: "land:baikonur", body: "Earth", name: "바이코누르 우주기지", lat: 45.96, lon: 63.35,
    text: "1957년 스푸트니크 1호, 1961년 유리 가가린이 우주로 떠난 세계 최초이자 최대의 발사장이에요." },
];

// ---------------------------------------------------------------- 현상 관측 지점 (우주 공간의 한 점)
// position(bodies, sun): 비행 좌표(km). bodies[name] = { position, radius, up(자전축) }
export const VIEW_POINTS = [
  { id: "view:eclipse", body: "Moon", name: "개기일식 관측점", radiusKm: 4000,
    text: "달 그림자 속, 해 반대편 4만 km에 왔어요. 이 거리에서 달(약 5°)이 태양(약 0.5°)을 완전히 가리고 가장자리에 코로나 대신 빛 테두리가 보여요.",
    position: ({ Moon }, sun) => along(Moon.position, away(Moon.position, sun), 40000) },
  { id: "view:earthrise", body: "Moon", name: "지구돋이 명소", radiusKm: 600,
    text: "1968년 아폴로 8호가 찍은 「지구돋이」처럼, 달 가장자리 너머로 지구가 떠오르는 자리예요. 기수를 지구 쪽으로 돌려 보세요.",
    position: ({ Moon, Earth }) => {
      const toEarth = away(Earth.position, Moon.position).negate();
      const side = new Vector3(0, 1, 0).cross(toEarth).normalize();
      return along(Moon.position, side, Moon.radius + 110);
    } },
  { id: "view:earthmoon", body: "Moon", name: "지구와 달 한 화면", radiusKm: 8000,
    text: "달 뒤쪽 6만 km에서 지구와 달을 한눈에 담는 자리예요. 크기 차이(지름 약 3.7배)와 거리감을 비교해 보세요.",
    position: ({ Moon, Earth }) => along(Moon.position, away(Moon.position, Earth.position), 60000) },
  { id: "view:saturnrings", body: "Saturn", name: "토성 고리 전경", radiusKm: 40000,
    text: "고리면 위, 해가 비치는 쪽에서 내려다보는 자리예요. 카시니 간극(어두운 틈)과 고리에 드리운 토성의 그림자를 찾아보세요.",
    position: ({ Saturn }, sun) => along(along(Saturn.position, Saturn.up, Saturn.radius * 3.2), away(sun, Saturn.position), Saturn.radius * 1.4) },
  { id: "view:jupiternight", body: "Jupiter", name: "목성의 초승달", radiusKm: 60000,
    text: "목성 뒤편(해 반대쪽)이에요. 거대한 행성이 가느다란 초승달 모양으로 빛나요. 탐사선만 볼 수 있는 모습이에요.",
    position: ({ Jupiter }, sun) => along(Jupiter.position, away(Jupiter.position, sun), Jupiter.radius * 4) },
  { id: "view:io", body: "Io", name: "목성을 등진 이오", radiusKm: 8000,
    text: "이오 너머로 목성이 하늘을 가득 채우는 자리예요. 이오는 목성의 조석력 때문에 태양계에서 화산 활동이 가장 활발해요.",
    position: ({ Io, Jupiter }) => along(Io.position, away(Io.position, Jupiter.position), Io.radius * 4) },
];

const away = (from, to) => to.clone().sub(from).normalize(); // from → to 방향
const along = (origin, direction, km) => origin.clone().addScaledVector(direction, km);

// 위경도(°) → 천체 로컬 단위 방향. 지형·텍스처와 같은 배치(경도 -180° = 텍스처 왼쪽 끝).
export function latLonDirection(lat, lon) {
  const theta = (90 - lat) * Math.PI / 180;
  const phi = (lon + 180) * Math.PI / 180;
  return new Vector3(-Math.sin(theta) * Math.cos(phi), Math.cos(theta), Math.sin(theta) * Math.sin(phi));
}

// ---------------------------------------------------------------- 스캔 자료 (실제 값, 대략)
// gravity: 표면 중력(m/s²), temp: 평균 표면(또는 1기압 고도) 온도(°C), air: 대기 주성분, day: 하루 길이, note: 한 줄 특징
export const BODY_FACTS = {
  Sun: { gravity: 274, temp: 5500, air: "수소 73% · 헬륨 25% (플라스마)", day: "약 25일 (적도)", note: "태양계 질량의 99.86%" },
  Mercury: { gravity: 3.7, temp: 167, air: "거의 없음", day: "176일 (태양일)", note: "낮 430°C · 밤 −180°C" },
  Venus: { gravity: 8.87, temp: 464, air: "이산화탄소 96.5% · 질소 3.5%", day: "117일 (태양일, 역회전)", note: "지표 기압 92기압" },
  Earth: { gravity: 9.81, temp: 15, air: "질소 78% · 산소 21%", day: "24시간", note: "액체 물이 표면에 있는 유일한 행성" },
  Moon: { gravity: 1.62, temp: -20, air: "거의 없음", day: "29.5일", note: "늘 같은 면이 지구를 향함" },
  Mars: { gravity: 3.72, temp: -63, air: "이산화탄소 95% · 질소 2.8%", day: "24시간 40분", note: "지표 기압 지구의 0.6%" },
  Phobos: { gravity: 0.0057, temp: -40, air: "없음", day: "7시간 39분 (공전과 같음)", note: "100년에 약 2 m씩 화성에 가까워짐" },
  Deimos: { gravity: 0.003, temp: -40, air: "없음", day: "30시간 18분", note: "화성의 작은 바깥 위성" },
  Jupiter: { gravity: 24.8, temp: -110, air: "수소 90% · 헬륨 10%", day: "9시간 56분", note: "대적점은 지구보다 큰 폭풍" },
  Io: { gravity: 1.8, temp: -143, air: "이산화황 (아주 옅음)", day: "1.77일", note: "활화산 400개 이상" },
  Europa: { gravity: 1.31, temp: -160, air: "산소 (아주 옅음)", day: "3.55일", note: "얼음 지각 아래 바다" },
  Ganymede: { gravity: 1.43, temp: -163, air: "산소 (아주 옅음)", day: "7.15일", note: "태양계에서 가장 큰 위성 · 자기장 있음" },
  Callisto: { gravity: 1.24, temp: -139, air: "이산화탄소 (아주 옅음)", day: "16.7일", note: "태양계에서 크레이터가 가장 많은 천체" },
  Saturn: { gravity: 10.4, temp: -140, air: "수소 96% · 헬륨 3%", day: "10시간 33분", note: "밀도가 물보다 낮음" },
  Titan: { gravity: 1.35, temp: -179, air: "질소 95% · 메탄 5%", day: "15.9일", note: "메탄 비가 내리고 호수가 있음 · 1.5기압" },
  Enceladus: { gravity: 0.11, temp: -198, air: "수증기 (분출)", day: "1.37일", note: "남극에서 얼음 분수가 솟음" },
  Mimas: { gravity: 0.064, temp: -209, air: "없음", day: "0.94일", note: "거대한 허셜 크레이터" },
  Tethys: { gravity: 0.146, temp: -187, air: "없음", day: "1.89일", note: "거의 순수한 얼음" },
  Dione: { gravity: 0.232, temp: -186, air: "산소 (아주 옅음)", day: "2.74일", note: "얼음 절벽 지대" },
  Rhea: { gravity: 0.264, temp: -174, air: "산소 (아주 옅음)", day: "4.52일", note: "토성의 두 번째로 큰 위성" },
  Iapetus: { gravity: 0.223, temp: -143, air: "없음", day: "79.3일", note: "한쪽은 검고 한쪽은 흰 두 얼굴" },
  Uranus: { gravity: 8.87, temp: -195, air: "수소 83% · 헬륨 15% · 메탄 2%", day: "17시간 14분 (역회전)", note: "자전축이 98° 누움" },
  Neptune: { gravity: 11.15, temp: -200, air: "수소 80% · 헬륨 19% · 메탄", day: "16시간 6분", note: "태양계에서 바람이 가장 셈 (2,100 km/h)" },
  Triton: { gravity: 0.78, temp: -235, air: "질소 (아주 옅음)", day: "5.88일 (역행)", note: "질소 간헐천" },
  Pluto: { gravity: 0.62, temp: -229, air: "질소 · 메탄 (아주 옅음)", day: "6.39일 (역회전)", note: "하트 모양 질소 얼음 평원" },
  Charon: { gravity: 0.29, temp: -220, air: "없음", day: "6.39일", note: "명왕성과 서로 같은 면을 바라봄" },
  Ceres: { gravity: 0.28, temp: -105, air: "수증기 (아주 옅음)", day: "9시간 4분", note: "소행성대에서 가장 큰 천체" },
};

// 비행 좌표(km)의 목표 지점 목록. 공전·자전이 없으므로 처음 한 번만 계산한다.
export function buildWaypoints(space) {
  const bodies = {};
  for (const entry of space.mapBodies) {
    bodies[entry.body.name] = {
      position: entry.position, radius: entry.body.radius, base: entry.base,
      up: new Vector3(0, 1, 0).applyQuaternion(entry.base), displayName: entry.body.displayName || entry.body.name,
    };
  }
  const sun = space.sunPosition;
  const list = [];
  for (const mission of LANDING_MISSIONS) {
    const body = bodies[mission.body];
    if (!body) continue;
    const direction = latLonDirection(mission.lat, mission.lon).applyQuaternion(body.base);
    list.push({ ...mission, kind: "land", bodyId: `sol:${mission.body}`, bodyName: body.displayName, position: body.position.clone().addScaledVector(direction, body.radius), radiusKm: LAND_RADIUS_KM });
  }
  for (const view of VIEW_POINTS) {
    if (!bodies[view.body]) continue;
    list.push({ ...view, kind: "view", bodyId: `sol:${view.body}`, bodyName: bodies[view.body].displayName, position: view.position(bodies, sun) });
  }
  return list;
}
