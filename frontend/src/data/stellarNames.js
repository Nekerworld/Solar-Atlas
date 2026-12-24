const names = {
  "Alpha Centauri": "알파 센타우리",
  "Proxima Cen": "프록시마 센타우리",
  "Proxima Centauri": "프록시마 센타우리",
  Sirius: "시리우스",
  "61 Cygni": "백조자리 61",
  "61 Cyg": "백조자리 61",
  Procyon: "프로키온",
  "Epsilon Indi": "인디언자리 엡실론",
  "eps Ind": "인디언자리 엡실론",
  "Teegarden's Star": "티가든의 별",
  "Kapteyn's Star": "캅테인의 별",
  "van Maanen's Star": "판마넨의 별",
  Altair: "알타이르",
  Vega: "베가",
  Fomalhaut: "포말하우트",
  "alf PsA": "포말하우트",
  "omi02 Eri": "에리다누스자리 오미크론²",
  Keid: "에리다누스자리 오미크론² A",
  "GJ 166 B": "에리다누스자리 오미크론² B",
  "DY Eri": "에리다누스자리 오미크론² C",
  "70 Oph": "뱀주인자리 70",
  "eta Cas": "카시오페이아자리 에타",
  Achird: "카시오페이아자리 에타 A",
  "36 Oph": "뱀주인자리 36",
  Guniibuu: "뱀주인자리 36 A",
  "ksi Boo": "목동자리 크시",
  "mu. Cas": "카시오페이아자리 뮤",
  "chi Dra": "용자리 카이",
  "GJ 53 A": "카시오페이아자리 뮤 A",
  "GJ 53 B": "카시오페이아자리 뮤 B",
  "Scholz's Star": "숄츠의 별",
  "Scholtz's Star": "숄츠의 별",
  Alsafi: "알사피",
  Tabit: "타비트",
  "sig Dra": "용자리 시그마",
  "pi.03 Ori": "오리온자리 파이³",
  "Struve 2398": "슈트루베 2398",
  "Groombridge 34": "그룸브리지 34",
  "Krüger 60": "크뤼거 60",
  "Kruger 60": "크뤼거 60",
  "DO Cep": "크뤼거 60 B",
  "V577 Mon A": "로스 614 A",
  "V577 Mon B": "로스 614 B",
};

const discoverers = { Wolf: "울프", Ross: "로스", Lacaille: "라카유", Stein: "슈타인" };

export function koreanStellarName(name) {
  if (Object.hasOwn(names, name)) return names[name];
  const component = /^(.+) ([ABC](?:[ab])?)$/.exec(name);
  if (component && Object.hasOwn(names, component[1])) return `${names[component[1]]} ${component[2]}`;
  const ophiuchiVariable = /^(V\d+) (?:Oph|Ophiuchi)( [ABC](?:[ab])?)?$/i.exec(name);
  if (ophiuchiVariable) return `뱀주인자리 ${ophiuchiVariable[1]}${ophiuchiVariable[2] ?? ""}`;
  const numbered = /^(Wolf|Ross|Lacaille|Stein) (\d+)(.*)$/.exec(name);
  if (numbered) return `${discoverers[numbered[1]]} ${numbered[2]}${numbered[3]}`;
  return name;
}

// Reviewed against the 10 pc catalogue and SIMBAD. Use a system-wide designation
// when an alias identifies just one component. This table is independent of alias order.
const systemNames = {
  17: "슈트루베 2398",
  18: "그룸브리지 34",
  26: "캅테인의 별",
  27: "GJ 825",
  28: "크뤼거 60",
  33: "GJ 628",
  34: "판마넨의 별",
  58: "알타이르",
  67: "슈타인 2051",
  76: "용자리 시그마",
  77: "GJ 213",
  110: "뱀주인자리 V1054",
  117: "GJ 408",
  119: "GJ 299",
  121: "GJ 829 A",
  158: "베가",
  175: "오리온자리 파이³",
};

const extraSystemAliases = {
  17: ["Struve 2398"],
  18: ["Groombridge 34"],
  28: ["Kruger 60", "Krüger 60"],
  58: ["견우성"],
  76: ["Sigma Draconis"],
  121: ["Ross 775"],
  148: ["Alpha Piscis Austrini"],
  175: ["Pi3 Orionis", "Pi³ Orionis"],
};

export function koreanSystemName(record) {
  if (Object.hasOwn(systemNames, record.key)) return systemNames[record.key];
  if (/[가-힣]/.test(record.displayName)) return record.displayName;
  const translated = koreanStellarName(record.name);
  return translated === record.name ? record.displayName : translated;
}

export function stellarSystemAliases(record) {
  const aliases = [record.displayName, ...record.aliases, ...(extraSystemAliases[record.key] ?? [])];
  return [...new Set(aliases.flatMap(alias => [alias, koreanStellarName(alias)]))];
}
