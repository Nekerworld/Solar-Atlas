// 관측 가능한 우주 단계(국부 은하군 너머)에 놓는 천체 목록.
// 좌표: 적경·적위(도), 거리: Mpc. 가까운 은하는 측정 거리(세페이드·TRGB 등 문헌 대푯값),
// 먼 천체(적색편이 z로만 알려진 것)는 표준 우주론(H0≈70, Ωm≈0.3)의 공동(共動)거리 근삿값이다.
// 값은 대략적이다: 장면 배치와 이름표용이며, 측정값 표시가 아니다.

export const MPC_TO_LY = 3.26156e6;
/** 관측 가능한 우주의 반지름(공동거리, Mpc): 약 465억 광년 */
export const OBSERVABLE_RADIUS_MPC = 14300;
/** 우주 마이크로파 배경(마지막 산란면, z≈1100)의 공동거리(Mpc) */
export const CMB_RADIUS_MPC = 13900;

const galaxy = (id, name, ra, dec, distance, type, note = "") => ({ id: `cosmic:${id}`, name, ra, dec, distance, kind: "galaxy", type, note });
const cluster = (id, name, ra, dec, distance, note = "") => ({ id: `cosmic:${id}`, name, ra, dec, distance, kind: "cluster", note });
const structure = (id, name, ra, dec, distance, radius, kind, note = "") => ({ id: `cosmic:${id}`, name, ra, dec, distance, radius, kind, note });

export const cosmicGalaxies = [
  // 국부 은하군(우리은하는 원점)
  galaxy("lmc", "대마젤란은하", 80.89, -69.76, 0.050, "irregular", "우리은하의 위성 은하"),
  galaxy("smc", "소마젤란은하", 13.19, -72.83, 0.062, "irregular", "우리은하의 위성 은하"),
  galaxy("m31", "안드로메다은하 (M31)", 10.685, 41.269, 0.78, "spiral", "국부 은하군에서 가장 큰 은하"),
  galaxy("m33", "삼각형자리은하 (M33)", 23.462, 30.660, 0.86, "spiral"),
  // 근방 은하(국부 부피, 10 Mpc 안팎)
  galaxy("maffei1", "마페이 1", 39.147, 59.655, 2.9, "elliptical", "은하수 먼지 뒤에 가려진 가까운 타원은하"),
  galaxy("ic342", "IC 342", 56.702, 68.096, 3.3, "spiral", "숨은 은하"),
  galaxy("ngc253", "조각가자리 은하 (NGC 253)", 11.888, -25.288, 3.5, "spiral", "활발한 별 탄생 은하"),
  galaxy("m82", "시가 은하 (M82)", 148.970, 69.680, 3.5, "irregular", "폭발적 별 탄생 은하"),
  galaxy("m81", "보데 은하 (M81)", 148.888, 69.065, 3.6, "spiral"),
  galaxy("ngc4945", "NGC 4945", 196.364, -49.468, 3.7, "spiral"),
  galaxy("cena", "센타우루스자리 A (NGC 5128)", 201.365, -43.019, 3.8, "elliptical", "가장 가까운 전파 은하"),
  galaxy("m83", "남쪽 바람개비 은하 (M83)", 204.254, -29.866, 4.7, "spiral"),
  galaxy("m94", "M94", 192.721, 41.120, 4.7, "spiral"),
  galaxy("m64", "검은 눈 은하 (M64)", 194.182, 21.683, 5.3, "spiral"),
  galaxy("m101", "바람개비 은하 (M101)", 210.802, 54.349, 6.4, "spiral"),
  galaxy("m106", "M106", 184.740, 47.304, 7.6, "spiral"),
  galaxy("m51", "소용돌이 은하 (M51)", 202.470, 47.195, 8.6, "spiral", "동반 은하 NGC 5195와 상호작용"),
  galaxy("m63", "해바라기 은하 (M63)", 198.956, 42.029, 9.0, "spiral"),
  galaxy("m104", "솜브레로 은하 (M104)", 189.998, -11.623, 9.6, "spiral"),
  galaxy("m66", "M66 (사자자리 삼중항)", 170.063, 12.991, 11, "spiral"),
  galaxy("ngc4565", "바늘 은하 (NGC 4565)", 189.087, 25.988, 12.9, "spiral", "옆으로 누운 나선은하"),
  galaxy("m77", "M77", 40.670, -0.013, 14.4, "spiral", "세이퍼트 은하"),
  galaxy("m87", "처녀자리 A (M87)", 187.706, 12.391, 16.5, "elliptical", "처음으로 블랙홀 그림자를 찍은 은하"),
  galaxy("ngc1365", "NGC 1365", 53.402, -36.140, 18, "spiral", "거대한 막대나선은하"),
  galaxy("ngc1300", "NGC 1300", 49.921, -19.411, 18.9, "spiral", "막대나선은하"),
  galaxy("fornaxa", "화로자리 A (NGC 1316)", 50.674, -37.208, 20.8, "elliptical"),
  galaxy("antennae", "더듬이 은하 (NGC 4038/4039)", 180.471, -18.868, 22, "irregular", "충돌 중인 두 은하"),
  galaxy("cartwheel", "수레바퀴 은하", 9.421, -33.716, 140, "ring", "충돌로 생긴 고리 은하"),
  galaxy("ic1101", "IC 1101", 227.733, 5.744, 320, "elliptical", "알려진 가장 큰 은하 후보"),
  // 아주 먼 은하(공동거리)
  galaxy("gnz11", "GN-z11", 189.106, 62.242, 9800, "irregular", "z≈10.6 · 빅뱅 약 4억 년 뒤의 은하"),
  galaxy("jadesz14", "JADES-GS-z14-0", 53.083, -27.856, 10300, "irregular", "z≈14.3 · 확인된 가장 먼 은하 가운데 하나"),
];

export const cosmicClusters = [
  cluster("virgo", "처녀자리 은하단", 187.7, 12.4, 16.5, "은하 1,300개 이상 · 국부 초은하단의 중심"),
  cluster("fornax", "화로자리 은하단", 54.6, -35.45, 19),
  cluster("hydra", "바다뱀자리 은하단 (Abell 1060)", 159.18, -27.53, 50),
  cluster("centaurus", "센타우루스자리 은하단 (Abell 3526)", 192.2, -41.31, 52),
  cluster("norma", "직각자자리 은하단 (Abell 3627)", 243.6, -60.9, 68, "거대 인력체 부근"),
  cluster("perseus", "페르세우스자리 은하단 (Abell 426)", 49.95, 41.51, 73),
  cluster("coma", "머리털자리 은하단 (Abell 1656)", 194.95, 27.98, 99, "암흑물질이 처음 제안된 은하단"),
  cluster("hercules", "헤르쿨레스자리 은하단 (Abell 2151)", 241.15, 17.72, 155),
  cluster("bullet", "총알 은하단", 104.6, -55.95, 1200, "충돌하며 암흑물질과 가스가 갈라진 은하단"),
  cluster("elgordo", "엘 고르도", 15.74, -49.27, 3000, "z≈0.87 · 가장 무거운 은하단 가운데 하나"),
];

export const cosmicStructures = [
  structure("local-sc", "국부 초은하단 (처녀자리 초은하단)", 187.7, 12.4, 16.5, 33, "supercluster", "우리은하가 속한 초은하단"),
  structure("laniakea", "라니아케아 초은하단", 243.6, -60.9, 77, 80, "supercluster", "은하 10만 개 이상 · 우리 은하가 속한 더 큰 흐름"),
  structure("perseus-pisces", "페르세우스–물고기자리 초은하단", 30, 35, 70, 40, "supercluster"),
  structure("coma-sc", "머리털자리 초은하단", 194.95, 27.98, 100, 40, "supercluster"),
  structure("hercules-sc", "헤르쿨레스자리 초은하단", 241.15, 17.72, 155, 40, "supercluster"),
  structure("shapley", "섀플리 초은하단", 201.99, -31.50, 200, 60, "supercluster", "근방 우주에서 가장 무거운 집단"),
  structure("bootes-void", "목동자리 공동", 218, 46, 230, 50, "void", "은하가 거의 없는 거대한 빈 공간"),
  structure("sloan-wall", "슬론 장성", 195, 0, 310, 200, "wall", "길이 약 14억 광년의 은하 벽"),
];

/** 거리 표시: Mpc와 광년(억·만 단위) */
export function formatCosmicDistance(mpc) {
  const ly = mpc * MPC_TO_LY;
  const eok = ly / 1e8;
  const lyText = eok >= 1
    ? `${eok >= 100 ? Math.round(eok).toLocaleString("ko-KR") : eok.toFixed(1).replace(/\.0$/, "")}억`
    : `${Math.round(ly / 1e4).toLocaleString("ko-KR")}만`;
  const mpcText = mpc >= 100 ? Math.round(mpc).toLocaleString("ko-KR") : mpc >= 1 ? mpc.toFixed(1) : mpc.toFixed(2);
  return `${mpcText} Mpc · 약 ${lyText} 광년`;
}
