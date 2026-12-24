const number = new Intl.NumberFormat("ko", { maximumFractionDigits: 3 });
const positive = value => Number.isFinite(value) && value > 0;
const measure = (value, unit) => `${number.format(value)} ${unit}`;
const methods = {
  "Radial Velocity": "시선속도법", Transit: "통과법", Imaging: "직접 촬영",
  Microlensing: "미시중력렌즈법", Astrometry: "위치천문법",
  "Transit Timing Variations": "통과 시각 변화", "Pulsar Timing": "펄서 신호 도착 시각 분석",
  "Eclipse Timing Variations": "식 시각 변화", "Orbital Brightness Modulation": "공전에 따른 밝기 변화",
  "Pulsation Timing Variations": "맥동 시각 변화", "Disk Kinematics": "원반의 운동 분석",
};

function stellarText(entry, parent) {
  const { record } = entry;
  const lines = [];
  if (record.clusterId || parent?.record.kind === "cluster") {
    const cluster = record.parentDisplayName ?? parent?.title;
    lines.push(cluster ? `${cluster}의 관측 목록에 수록된 항성이다.` : "성단 관측 목록에 수록된 항성이다.");
    if (positive(record.membership) && record.membership < 1) {
      lines.push(`자료에서 성단 소속 확률은 ${number.format(record.membership * 100)}%로 추정된다.`);
    }
  } else if (entry.id.includes(":component:") && parent) {
    lines.push(`${parent.title} 항성계의 구성원이다.`);
  } else {
    lines.push(record.stellarObject || record.kind === "star" ? "관측 목록에 수록된 항성이다." : "관측 목록에 수록된 항성계다.");
  }
  if (record.spectralType) lines.push(`관측 자료의 분광형은 ${record.spectralType}이다.`);
  if (Number.isFinite(record.gMag)) lines.push(`Gaia G 대역 겉보기등급은 ${number.format(record.gMag)}이다.`);
  return lines;
}

function exoplanetText(entry, parent, childCount) {
  const { record } = entry;
  const host = parent?.title ?? record.hostName;
  if (record.kind !== "exoplanet") {
    return [`NASA 외계행성 목록에서 이 항성계에 연결된 행성을 모은 항목이다.`,
      childCount ? `도감에 수록된 외계행성은 ${number.format(childCount)}개다.` : null];
  }
  const method = methods[record.discoveryMethod] ?? record.discoveryMethod;
  return [
    host ? `${host} 주위를 도는 외계행성이다.` : "NASA 외계행성 목록에 수록된 행성이다.",
    Number.isInteger(record.discoveryYear) || method
      ? `목록에 기록된 발견 정보는 ${[Number.isInteger(record.discoveryYear) && `${record.discoveryYear}년`, method].filter(Boolean).join(" · ")}이다.` : null,
    positive(record.periodDays) ? `모항성 주위를 한 바퀴 도는 데 약 ${measure(record.periodDays, "일")}이 걸린다.` : null,
  ];
}

function describeEntry(entry, parent, childCount) {
  const { record } = entry;
  switch (entry.category) {
    case "stars":
      return stellarText(entry, parent);
    case "clusters":
      if (record.kind !== "cluster") return stellarText(entry, parent);
      if (record.clusterPair) return ["서로 가까운 방향에 보이는 두 성단을 함께 탐색하는 항목이다.", `이 도감에서 ${record.clusterPair.length}개 성단의 개별 기록으로 이동할 수 있다.`];
      return ["여러 항성이 모인 성단이다.", record.members?.length
        ? `도감의 관측 목록에 이 성단에 배정된 항성 기록 ${number.format(record.members.length)}개가 있다.` : null];
    case "nebulae":
      return [parent ? `${parent.title}에 속한 구조로 등록되어 있다.` : "하늘에서 가스나 먼지의 분포로 관측되는 천체다.",
        record.classification ? `카탈로그의 분류는 ${record.classification}이다.` : null];
    case "exoplanets":
      return exoplanetText(entry, parent, childCount);
    case "compact":
      return [entry.type ? `관측 목록의 분류는 ${entry.type}이다.` : "우리은하 중심 방향의 특수천체다.",
        record.catalog === "Gaia DR4" ? "ESA와 DPAC의 Gaia DR4 쌍성 궤도 해를 사용했다. 표시 위치는 가시 성분의 관측 방향과 보정 시차로 추정한 쌍성계 위치다." : null,
        record.catalog === "Gaia DR4" && positive(record.mass) ? `어두운 동반체의 추정 질량은 태양 질량의 ${number.format(record.mass)}배다.` : null,
        positive(record.orbitalPeriodDays) ? `쌍성계의 추정 공전 주기는 ${measure(record.orbitalPeriodDays, "일")}이다.` : null,
        record.companionType ? `가시 성분은 ${record.companionType}이며 질량은 태양 질량의 약 ${number.format(record.companionMass)}배다.` : null,
        record.type === "neutron-star" && positive(record.period) ? `기록된 신호 주기는 ${measure(record.period, "초")}다.` : null];
    case "galaxy":
      return [record.kind === "arm" ? "우리은하 원반의 나선 구조를 이루는 구역이다." :
        record.classification ? `국부은하군의 ${record.classification}다.` : "국부은하군에 속하는 은하다."];
    case "constellations":
      return ["하늘에서 별의 방향을 찾는 데 쓰는 별자리 영역이다. 아래 위치는 영역을 찾기 위한 대표 방향이다."];
    case "places":
      return [Number.isFinite(record.latitude) && Number.isFinite(record.longitude)
        ? `${record.parentDisplayName ?? parent?.title ?? "천체"} 표면에서 지정된 지점이다. 좌표는 이 지명의 대표 위치를 나타낸다.`
        : `${entry.title}에 등록된 표면 지명을 모아 볼 수 있다.`];
    case "solar":
      return [record.description ?? record.referenceNote ??
        (record.parentDisplayName ? `${record.parentDisplayName} 계통에 속하는 항목이다.` : "태양계 카탈로그에 수록된 항목이다.")];
    default:
      return [record.description ?? record.referenceNote ?? `도감에 기록된 ${entry.type || "천체"} 항목이다.`];
  }
}

export function describeCodexEntry(entry, parent, childCount = 0) {
  if (!entry) return "";
  const { record } = entry;
  const lines = describeEntry(entry, parent, childCount);
  const distance = record.distancePc ?? (entry.category === "compact" ? record.distance : undefined);
  if (positive(distance) && !record.distanceIsIllustrative && entry.category !== "exoplanets") {
    lines.push(`카탈로그에서 채택한 거리는 약 ${measure(distance * 3.26156, "광년")}이다.`);
  }
  const ra = record.raDeg ?? record.ra;
  const dec = record.decDeg ?? record.dec;
  if (Number.isFinite(ra) && Number.isFinite(dec)) {
    lines.push(`하늘에서는 적경 ${number.format(ra)}°, 적위 ${number.format(dec)}° 방향에 있다.`);
  }
  return lines.filter(Boolean).join(" ");
}
