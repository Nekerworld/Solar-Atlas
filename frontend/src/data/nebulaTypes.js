export const nebulaTypeLabels = {
  complex: "복합체",
  hii: "전리수소영역",
  planetary: "행성상성운",
  nova: "신성 잔해",
  supernova: "초신성 잔해",
  superbubble: "초거품",
  wolfRayet: "볼프–레이에 성운",
  emission: "기타 방출성운",
  reflection: "반사성운",
  variable: "변광성운",
  preplanetary: "원시 행성상성운",
  dark: "암흑성운",
  outflow: "항성 분출 구조",
  other: "기타",
};

// These are primary picker categories. Galaxy and region membership stay in parentId.
const idsByType = {
  complex: "orion-complex orion-a orion-b lambda-orionis orion-other cygnus-x carina rho-ophiuchi rosette w3-w4-w5 w80 taurus-cloud perseus-cloud cepheus-cloud ic1396 ngc2264 eagle lagoon pipe-cloud chamaeleon-cloud lupus-cloud tarantula ngc6357",
  hii: "w5-soul w4-heart cygnus-x-dr15 m42 m43 ic-434 flame lambda-ring sh2-264 lbn-878",
  planetary: "helix m57 butterfly cats-eye m27 southern-ring mycn18 saturn-nebula m97 m76 blue-snowball skull ngc2392 necklace abell39 crystal-ball m2-9 medusa blinking ghost-jupiter turtle ngc5189 lemon-slice spirograph bow-tie ic4593 ngc6751 ngc6369 ngc6891 ngc7027 ngc6881",
  supernova: "crab cygnus-loop vela-snr cas-a ic443 sn1987a tycho kepler-snr sn1006 pa30 w49b 3c58 g292 rcw86 ctb1 n49 snr0509 snr0519 monoceros-loop",
  wolfRayet: "thor-helmet crescent m1-67 rcw58 sh2-308",
  emission: "ant bubble soap-bubble ag-carinae pistol barnard-loop",
  reflection: "running-man ngc-1999 m78 ngc-2023 ngc-2071 ngc-2064 ngc-2067 witch-head cosmic-bat vdb141",
  variable: "mcneil",
  preplanetary: "boomerang red-rectangle egg westbrook cotton-candy rotten-egg",
  dark: "eagle-pillars eagle-spire carina-keyhole mystic-mountain carina-finger horsehead l1622 l1634 l1617 lambda-b30 lambda-b31 lambda-b32 lambda-b35 lambda-b223 lambda-b224 lambda-b225",
  outflow: "hh111 mira-tail",
};

const typeById = new Map(Object.entries(idsByType).flatMap(([type, ids]) =>
  ids.split(" ").map(id => [id, type])));

export const nebulaType = id => typeById.get(id) ?? "other";

// Picker curation is independent of which labels are shown on the sky.
const majorNebulaIds = new Set([
  "orion-complex", "carina", "cygnus-x", "rho-ophiuchi", "rosette", "w3-w4-w5", "monoceros-loop", "ngc2264", "eagle", "lagoon", "cygnus-loop",
  "helix", "m57", "m27", "butterfly", "cats-eye", "southern-ring",
  "saturn-nebula", "necklace", "crab", "cas-a", "thor-helmet",
  "tarantula", "sn1987a",
  "orion-a", "orion-b", "lambda-orionis", "orion-other",
  "m42", "m43", "running-man", "horsehead", "flame", "m78",
  "sh2-264", "lambda-ring", "barnard-loop", "witch-head",
].map(id => "nebula:" + id));

export const isMajorNebula = id => majorNebulaIds.has(id);