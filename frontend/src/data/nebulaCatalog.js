import { nebulaStarData } from "./nebulaStars";
import availableBakes from "virtual:baked-nebula-catalog";
import bakeMeasurements from "./nebulaBakeMeasurements.json";
import { nebulaType, nebulaTypeLabels } from "./nebulaTypes";

const entries = [
  {
    id: "helix", name: "Helix Nebula", displayName: "나선 성운",
    aliases: ["NGC 7293", "Caldwell 63", "헬릭스 성운", "나선성운"],
    classification: "행성상성운", raDeg: 337.411, decDeg: -20.837, distancePc: 214,
    halfExtentPc: [0.79, 0.71, 0.59],
    imageReference: "https://www.eso.org/public/images/eso0907a/",
    structureReference: "https://arxiv.org/abs/astro-ph/0407556",
  },
  {
    id: "ant", name: "Ant Nebula", displayName: "개미 성운",
    aliases: ["Menzel 3", "Mz 3", "PN G331.7-01.0", "개미성운"],
    classification: "양극형 방출성운", raDeg: 244.3057, decDeg: -51.9861, distancePc: 1300, positionAngleDeg: 100.1,
    halfExtentPc: [0.35, 0.20, 0.20], distanceReference: "Adopted model distance; published estimates differ.",
    distanceSource: "https://academic.oup.com/mnras/article/354/2/549/1111691",
    imageReference: "https://esahubble.org/images/heic0101a/",
    structureReference: "https://www.aanda.org/articles/aa/pdf/2015/10/aa26585-15.pdf",
  },
  {
    id: "horsehead", name: "Horsehead Nebula", displayName: "말머리 성운",
    aliases: ["B 33", "Barnard 33", "Horsehead", "말머리성운"],
    classification: "암흑성운", raDeg: 85.246, decDeg: -2.459, distancePc: 400,
    halfExtentPc: [0.53, 0.53, 0.30], zoomRadiusPc: .78,
    imageReference: "https://esawebb.org/images/weic2411a/",
    structureReference: "https://science.nasa.gov/asset/webb/horsehead-nebula-nircam-image/",
  },
  {
    id: "crab", name: "Crab Nebula", displayName: "게 성운",
    aliases: ["M1", "Messier 1", "NGC 1952", "Taurus A", "게성운"],
    classification: "초신성 잔해", raDeg: 83.63311446, decDeg: 22.01448714, distancePc: 1993,
    model: "crab-nebula-blender",
    halfExtentPc: [1.955, 2.091, 1.581],
    imageReference: "https://esawebb.org/images/weic2417a/",
    structureReference: "https://doi.org/10.1093/mnras/staa4046",
  },
];

const orion = "nebula:orion-complex";
const orionA = "nebula:orion-a";
const orionB = "nebula:orion-b";
const lambda = "nebula:lambda-orionis";
const other = "nebula:orion-other";
const complexImage = "https://science.nasa.gov/asset/hubble/hops-sources-in-orion/";
const orionImage = "https://science.nasa.gov/photojournal/the-infrared-hunter/";
const orionBImage = "https://www.esa.int/ESA_Multimedia/Images/2020/06/The_Orion_B_molecular_cloud_viewed_by_Herschel_and_Planck";

// Half extents are in parsecs. Diffuse boundaries and unmeasured depths are approximations.
function orionEntry(id, name, displayName, parentId, [raDeg, decDeg, distancePc], halfExtentPc, options) {
  return { id, name, displayName, parentId, raDeg, decDeg, distancePc, halfExtentPc, ...options };
}

const orionEntries = [
  orionEntry("orion-complex", "Orion Molecular Cloud Complex", "오리온 분자운 복합체", "galaxy:milky-way",
    [84.9, 0, 415], [78.5, 109, 144], { orionLevel: "complex", zoomRadiusPc: 155, model: "orion-complex-blender", imageReference: complexImage,
      structureReference: "https://doi.org/10.1088/0004-637X/799/2/116" }),
  orionEntry("orion-a", "Orion A", "Orion A", orion,
    [84.8, -7.4, 432], [18, 27, 53], { orionLevel: "cloud", model: null, zoomRadiusPc: 28, positionAngleDeg: 17,
      imageReference: orionImage, structureReference: "https://doi.org/10.1051/0004-6361/201833901" }),
  orionEntry("orion-b", "Orion B", "Orion B", orion,
    [86.035, -1.24, 402], [14.5, 16.5, 11], { orionLevel: "cloud", model: null, zoomRadiusPc: 10.4,
      aliases: ["L1630"], imageReference: orionBImage, structureReference: "https://doi.org/10.3847/1538-4357/834/2/142" }),
  orionEntry("lambda-orionis", "Lambda Orionis Region", "람다 오리온자리", orion,
    [83.7845, 9.9342, 415], [35, 35, 55], { orionLevel: "cloud", model: null, zoomRadiusPc: 23,
      imageReference: "https://science.nasa.gov/photojournal/orions-big-head-revealed-in-infrared/" }),
  orionEntry("orion-other", "Other Orion Nebulae", "기타", orion,
    [81, -6, 315], [68, 65, 80], { orionLevel: "cloud", model: null, zoomRadiusPc: 31, imageReference: complexImage }),
  orionEntry("m42", "Orion Nebula", "오리온 성운", orionA,
    [83.820833, -5.390833, 388.5], [3.5, 3.1, 2.5], { aliases: ["M42", "NGC 1976", "오리온 대성운"],
      illuminatingStar: { name: "Theta1 Orionis C", raDeg: 83.81861, decDeg: -5.38970 },
      imageReference: "https://science.nasa.gov/mission/hubble/science/explore-the-night-sky/hubble-messier-catalog/messier-42/",
      structureReference: "https://doi.org/10.3847/1538-4357/834/2/142" }),
  orionEntry("m43", "De Mairan's Nebula", "드 메랑 성운", orionA,
    [83.879167, -5.27, 388.5], [.45, .55, .35], { aliases: ["M43", "NGC 1982", "드 메랑"],
      imageReference: "https://science.nasa.gov/image-detail/heic0601c/" }),
  orionEntry("running-man", "Running Man Nebula", "달리는사람 성운", orionA,
    [83.815, -4.818889, 393], [2.5, 1.95, .95], { aliases: ["NGC 1977", "NGC 1975", "NGC 1973", "Sh2-279", "달리는 사람 성운"],
      imageReference: "https://science.nasa.gov/image-article/apod-2023-february-2-reflections-on-the-1970s/" }),
  orionEntry("ngc-1999", "Cosmic Keyhole", "열쇠구멍 성운", orionA,
    [84.1042, -6.7117, 414], [.18, .23, .13], { aliases: ["NGC 1999", "V380 Ori"],
      illuminatingStar: { name: "V380 Ori", raDeg: 84.10597, decDeg: -6.71602 },
      imageReference: "https://esahubble.org/images/potw2243a/" }),
  orionEntry("ic-434", "IC 434", "IC 434", orionB,
    [85.246, -2.65, 400], [10, 9, 15], { model: null, zoomRadiusPc: 2.4,
      classification: "방출성운", aliases: ["IC434"],
      imageReference: "https://www.eso.org/public/images/eso0949k/",
      structureReference: "https://www.eso.org/public/news/eso0202/" }),
  orionEntry("flame", "Flame Nebula", "불꽃 성운", orionB,
    [85.413, -1.85, 400], [1.6, 1.6, 1.25], { model: null, aliases: ["NGC 2024", "Sh2-277"],
      imageReference: "https://www.eso.org/public/images/eso0949n/", structureReference: "https://doi.org/10.3847/1538-4357/834/2/142" }),
  orionEntry("mcneil", "McNeil's Nebula", "맥닐 성운", orionB,
    [86.558333, -.096667, 400.675], [.059, .059, .063], { model: null, zoomRadiusPc: .15, aliases: ["V1647 Ori", "McNeil Nebula"],
      imageReference: "https://svs.gsfc.nasa.gov/10991", structureReference: "https://doi.org/10.1088/0004-637X/778/2/116" }),
  orionEntry("m78", "Messier 78", "M78", orionB,
    [86.690833, .079167, 401.411], [.471, .353, .35], { model: null, zoomRadiusPc: 1.4,
      aliases: ["NGC 2068", "메시에 78"], imageReference: "https://eso.org/public/images/eso1105a/" }),
  orionEntry("ngc-2023", "NGC 2023", "NGC 2023", orionB,
    [85.409958, -2.259028, 400.38], [.586, .586, .43], { model: null, zoomRadiusPc: .85,
      aliases: ["HD 37903", "NGC2023"], imageReference: "https://www.eso.org/public/images/eso0949k/" }),
  orionEntry("ngc-2071", "NGC 2071", "NGC 2071", orionB,
    [86.790833, .3, 401.742], [.412, .295, .30], { model: null, zoomRadiusPc: .78,
      aliases: ["NGC2071"], imageReference: "https://eso.org/public/images/eso1105a/" }),
  orionEntry("ngc-2064", "NGC 2064", "NGC 2064", orionB,
    [86.576667, .005833, 401.238], [.059, .059, .05], { model: null, zoomRadiusPc: .25,
      aliases: ["NGC2064"], imageReference: "https://eso.org/public/images/eso1105a/" }),
  orionEntry("ngc-2067", "NGC 2067", "NGC 2067", orionB,
    [86.633333, .131667, 401.238], [.471, .177, .30], { model: null, zoomRadiusPc: .65,
      aliases: ["NGC2067"], imageReference: "https://eso.org/public/images/eso1105a/" }),
  orionEntry("lambda-ring", "Lambda Orionis Ring", "람다 오리온자리 고리", lambda,
    [83.7845, 9.9342, 415], [31, 29.5, 23], { model: null, aliases: ["Meissa Ring", "Collinder 69 Ring"],
      imageReference: "https://science.nasa.gov/photojournal/orions-big-head-revealed-in-infrared/",
      structureReference: "https://doi.org/10.1051/0004-6361/202141298" }),
  orionEntry("barnard-loop", "Barnard's Loop", "버나드 루프", other,
    [84.496, -1.26, 382.12], [52, 54, 46], { model: null, aliases: ["Sh2-276", "바너드 루프"],
      imageReference: complexImage, structureReference: "https://doi.org/10.1088/0004-637X/799/2/116" }),
  orionEntry("witch-head", "Witch Head Nebula", "마녀 머리 성운", other,
    [76.225, -7.25, 210], [2.15, 5.5, 1.5], { aliases: ["IC 2118", "NGC 1909"], structureReference: "https://doi.org/10.1088/0004-637X/720/1/46",
      imageReference: "https://science.nasa.gov/image-article/apod-2023-october-4-ic-2118-the-witch-head-nebula/" }),
  orionEntry("cosmic-bat", "Cosmic Bat Nebula", "우주박쥐 성운", other,
    [76.722, -3.347, 384], [2.1, 1, .625], { aliases: ["NGC 1788", "L1615", "L1616"],
      structureReference: "https://doi.org/10.1093/mnras/stac943", imageReference: "https://eso.org/public/images/eso1904a/" }),
  orionEntry("l1622", "Boogeyman Nebula", "부기맨 성운", other,
    [88.6, 1.98, 345], [1, 1.025, .7], { aliases: ["L1622", "LDN 1622"],
      structureReference: "https://arxiv.org/abs/1805.04649" }),
  orionEntry("l1634", "LDN 1634", "L1634", other,
    [79.95375, -5.86806, 400], [1.75, 1.125, .85], { aliases: ["LDN1634", "HH 240", "HH 241"] }),
  orionEntry("l1617", "LDN 1617", "L1617", other,
    [87.94167, 2.80833, 400], [2.65, 1.55, .9], { aliases: ["LDN1617"] }),
  orionEntry("hh111", "Herbig–Haro 111", "허빅–아로 111", "nebula:l1617",
    [87.9427083333, 2.80825, 400], [1.25, .18, .24], { aliases: ["HH 111", "HH111"], zoomRadiusPc: .8 }),
  orionEntry("sh2-264", "Sh2-264", "Sh2-264", lambda,
    [83.7845, 9.9342, 415], [27, 25, 22], { classification: "방출성운",
      imageReference: "https://science.nasa.gov/photojournal/orions-big-head-revealed-in-infrared/" }),
  ...[
    ["B30", [82.55, 12.8, 413], [4.6, 2.1, 4.1]],
    ["B31", [83, 12.8, 411.8], [2.7, 1.38, 1.65]],
    ["B32", [83.025, 12.4, 410.9], [2.32, 1.36, 1.67]],
    ["B35", [86.375, 9.1, 410.5], [4.4, 3.5, 4.2]],
    ["B223", [80.375, 8.3, 412.5], [2.65, 1.45, 2]],
    ["B224", [80.975, 10.6, 413.5], [2.2, 1.6, 2.8]],
    ["B225", [82.25, 11.6, 412], [2.8, 1.5, 2.65]],
  ].map(([name, position, extent]) => orionEntry("lambda-" + name.toLowerCase(), name, name, lambda,
    position, extent, { classification: "암흑성운", aliases: ["Barnard " + name.slice(1)],
      structureReference: "https://www.aspbooks.org/publications/904/757.pdf" })),
  orionEntry("lbn-878", "LBN 878", "LBN 878", lambda,
    [86.25, 9.2, 411.2], [4.9, 3.2, 4], { classification: "방출성운" }),
];

// Representative J2000 label anchors in degrees and distances in parsecs.
// Extended clouds span multiple sight lines and distances.
const complexLabels = [
  ["cygnus-x", "Cygnus X Complex", "백조자리 X 복합체", 308.2, 41.4, 1410, 115, ["Cygnus X"]],
  // Projected overview landmarks share their atlas distance.
  ["cygnus-x-north", "Cygnus X North", "백조자리 X 북부", 309.47221, 42.07202, 1410, 21, [], "nebula:cygnus-x", "https://arxiv.org/pdf/2308.00993"],
  ["cygnus-x-dr21-ridge", "DR 21 Molecular Ridge", "DR 21 분자운 능선", 309.79289, 41.88988, 1410, 12, [], "nebula:cygnus-x-north", "https://arxiv.org/pdf/2308.00993"],
  ["cygnus-x-dr21", "DR 21", "DR 21", 309.81269, 42.31974, 1410, 3.5, [], "nebula:cygnus-x-dr21-ridge", "https://arxiv.org/pdf/2308.00993"],
  ["cygnus-x-dr20", "DR 20", "DR 20", 309.26729, 41.62293, 1410, 3.5, [], "nebula:cygnus-x-dr21-ridge", "https://arxiv.org/pdf/2308.00993"],
  ["cygnus-x-dr22", "DR 22", "DR 22", 309.90353, 41.25889, 1410, 3.5, [], "nebula:cygnus-x-dr21-ridge", "https://arxiv.org/pdf/2308.00993"],
  ["cygnus-x-dr23", "DR 23", "DR 23", 310.18178, 41.85609, 1410, 3.5, [], "nebula:cygnus-x-dr21-ridge", "https://arxiv.org/pdf/2308.00993"],
  ["cygnus-x-w75n-dr17", "W75N–DR 17 Molecular Cloud", "W75N–DR 17 분자운", 309.19167, 42.54313, 1410, 11, [], "nebula:cygnus-x-north", "https://arxiv.org/pdf/2308.00993"],
  ["cygnus-x-w75n", "W75N", "W75N", 309.65459, 42.66092, 1410, 3.5, [], "nebula:cygnus-x-w75n-dr17", "https://arxiv.org/pdf/2308.00993"],
  ["cygnus-x-dr17", "DR 17", "DR 17", 308.73051, 42.42353, 1410, 3.5, [], "nebula:cygnus-x-w75n-dr17", "https://arxiv.org/pdf/2308.00993"],
  ["cygnus-x-south", "Cygnus X South", "백조자리 X 남부", 307.21992, 40.03229, 1410, 23, [], "nebula:cygnus-x", "https://arxiv.org/pdf/2308.00993"],
  ["cygnus-x-dr4", "DR 4", "DR 4", 305.64101, 40.22711, 1410, 5, [], "nebula:cygnus-x-south", "https://adsabs.harvard.edu/pdf/1966ApJ...144..937D#page=2"],
  ["cygnus-x-dr5", "DR 5", "DR 5", 306.53629, 40.16082, 1410, 5, [], "nebula:cygnus-x-south", "https://arxiv.org/pdf/2308.00993"],
  ["cygnus-x-dr12", "DR 12", "DR 12", 308.21777, 39.47196, 1410, 5, [], "nebula:cygnus-x-south", "https://arxiv.org/pdf/2308.00993"],
  ["cygnus-x-dr13", "DR 13", "DR 13", 307.87551, 38.95248, 1410, 5, [], "nebula:cygnus-x-south", "https://adsabs.harvard.edu/pdf/1966ApJ...144..937D#page=2"],
  ["cygnus-x-dr15", "DR 15", "DR 15", 308.10537, 40.28131, 1410, 5, [], "nebula:cygnus-x-south", "https://arxiv.org/pdf/2308.00993"],
  ["cygnus-x-ob2", "Cygnus OB2 Association", "백조자리 OB2 성협", 308.28023, 41.30229, 1410, 12, [], "nebula:cygnus-x", "https://www.spitzer.caltech.edu/image/ssc2012-02b-goings-on-around-star-forming-towns"],
  ["carina", "Carina Molecular Cloud Complex", "용골자리 분자운 복합체", 161.014667, -59.616575, 2300, 40.143, ["NGC 3372", "Carina Nebula", "용골자리 대성운"], "galaxy:milky-way", "https://esahubble.org/images/opo0331c/"],
  ["carina-central", "Central Carina (NGC 3372)", "중앙부 (NGC 3372)", 161.14, -59.61, 2300, 9, [], "nebula:carina", "https://esahubble.org/images/heic0707g/"],
  ["carina-keyhole", "Carina Keyhole Nebula", "용골자리 열쇠구멍 성운", 161.180083, -59.649056, 2300, 1.321, ["열쇠구멍 성운", "Keyhole Nebula"], "nebula:carina-central", "https://esahubble.org/images/opo0006a/"],
  ["carina-finger", "Carina Defiant Finger", "신의 손가락", 161.13, -59.665556, 2300, 0.223, ["Finger of God", "용골자리 신의 손가락", "CB 95 4"], "nebula:carina-keyhole", "https://esahubble.org/images/heic0822b/"],
  ["mystic-mountain", "Mystic Mountain", "신비한 산", 161.009917, -59.508208, 2300, 0.461, ["용골자리 신비한 산"], "nebula:carina-central", "https://esahubble.org/images/heic1007a/"],
  ["carina-hh901", "HH 901 Jet", "HH 901 제트", 161.01458, -59.51722, 2300, 0.12, [], "nebula:mystic-mountain", "https://academic.oup.com/mnras/article/463/4/4344/2646523"],
  ["carina-hh902", "HH 902 Jet", "HH 902 제트", 161.00708, -59.50889, 2300, 0.12, [], "nebula:mystic-mountain", "https://academic.oup.com/mnras/article/463/4/4344/2646523"],
  ["carina-homunculus", "Homunculus Nebula", "호문쿨루스 성운", 161.2658, -59.683, 2300, 0.15, [], "star:cluster:HD 93308", "https://esahubble.org/images/potw1208a/"],
  ["carina-south", "Carina Southern Molecular Clouds and Pillars", "남부 분자운과 기둥 지대", 161.48, -60.23, 2300, 16, [], "nebula:carina", "https://esahubble.org/images/heic0707g/"],
  ["carina-gum31", "Gum 31", "북서부 Gum 31", 159.425, -58.65, 2300, 5.02, [], "nebula:carina", "https://esahubble.org/images/opo0834a/"],
  ["carina-cosmic-cliffs", "Cosmic Cliffs", "우주 절벽", 159.22646, -58.62168, 2300, 1.9, [], "nebula:carina-gum31", "https://esawebb.org/images/weic2205b/"],
  ["rho-ophiuchi", "Rho Ophiuchi Cloud Complex", "로 오피우치 분자운 복합체", 246.8, -24.4, 139, 9, ["Rho Ophiuchi"]],
  ["rosette", "Rosette Molecular Cloud", "외뿔소자리 장미 분자운 복합체", 97.9897, 4.9104, 1500, 25, ["Rosette Nebula", "장미 성운", "단일뿔자리 로제트 분자운"]],
  ["monoceros-loop", "Monoceros Loop", "외뿔소자리 루프", 99.75, 6.5, 1500, 46, ["G205.5+0.5", "Monoceros SNR"]],
  ["w3-w4-w5", "W3–W4–W5 Complex", "W3·W4·W5 복합체", 41.0, 61.15, 2000, 100, ["W3 W4 W5"]],
  ["w3-cloud", "W3 Molecular Cloud", "W3 거대분자운", 36.7671, 61.8742, 2000, 30, ["W3"], "nebula:w3-w4-w5"],
  ["w4-heart", "Heart Nebula", "하트 성운", 38.175, 61.45, 2000, 24, ["W4", "Sh2-190", "IC 1805", "심장 성운"], "nebula:w3-w4-w5"],
  ["w5-soul", "Soul Nebula", "영혼 성운", 44.1192, 60.4528, 2000, 46, ["W5", "IC 1848"], "nebula:w3-w4-w5"],
  ["cygnus-loop", "Cygnus Loop", "백조자리 루프", 312.7966666667, 31.0527777778, 725, 20, ["Veil Nebula", "베일 성운", "SNR G74.0-8.5"]],
  ["w80", "W80 Complex", "W80 복합체", 313.4, 44.4, 795, 25, ["W80", "North America and Pelican"]],
  ["taurus-cloud", "Taurus Molecular Cloud", "황소자리 분자운", 68.0, 25.5, 140, 26, ["Taurus Cloud"]],
  ["perseus-cloud", "Perseus Molecular Cloud", "페르세우스 분자운", 53.0, 31.1, 300, 23, ["Perseus Cloud"]],
  ["cepheus-cloud", "Cepheus Molecular Cloud Complex", "세페우스 분자운 복합체", 343.0, 62.1, 730, 42, ["Cep OB3"]],
  ["ic1396", "IC 1396 Complex", "IC 1396 복합체", 324.74, 57.5, 925, 25, ["IC 1396"]],
  ["ngc2264", "NGC 2264 Complex", "NGC 2264 복합체", 100.2417, 9.895, 723, 14, ["NGC 2264"]],
  ["eagle", "Eagle Nebula Complex", "독수리 성운 복합체", 274.7, -13.81, 1993, 22, ["M16", "NGC 6611", "독수리 성운"]],
  ["eagle-pillars", "Pillars of Creation", "창조의 기둥", 274.7007083333, -13.8072305556, 1993, .85, ["Pillars of Creation"], "nebula:eagle", "https://science.nasa.gov/asset/hubble/eagle-nebula-pillars-of-creation/"],
  ["eagle-spire", "Stellar Spire", "별의 첨탑", 274.8181666667, -13.7565666667, 1993, 1.46, ["Stellar Spire", "Column V", "Spire Pillar"], "nebula:eagle", "https://science.nasa.gov/asset/hubble/eagle-nebula-pillar/"],
  ["lagoon", "Lagoon Nebula Complex", "석호 성운 복합체", 270.91, -24.38, 1250, 19, ["M8", "NGC 6523", "석호 성운"]],
  ["pipe-cloud", "Pipe Molecular Cloud", "파이프 분자운", 262.0, -26.7, 145, 12, ["Pipe Nebula"]],
  ["chamaeleon-cloud", "Chamaeleon Molecular Clouds", "카멜레온 분자운", 174.0, -77.8, 190, 22, ["Chamaeleon I II III"]],
  ["lupus-cloud", "Lupus Molecular Clouds", "루푸스 분자운", 240.0, -37.0, 160, 26, ["Lupus Clouds"]],
  ["vela-snr", "Vela Supernova Remnant", "돛자리 초신성 잔해", 128.75, -45.6, 287, 20, ["Vela SNR", "SNR G263.9-3.3"]],
  ["tarantula", "Tarantula Nebula Complex", "타란툴라 성운 복합체", 84.68, -69.10, 50000, 140, ["30 Doradus", "NGC 2070", "타란툴라 성운"], "galaxy:lmc"],
  ["ngc6357", "NGC 6357 Complex", "NGC 6357 복합체", 261.35, -34.2, 1750, 22, ["NGC 6357", "War and Peace Nebula", "전쟁과 평화 성운"]],
].map(([id, name, displayName, raDeg, decDeg, distancePc, extent, aliases, parentId = "galaxy:milky-way", imageReference]) => ({
  id, name, displayName, raDeg, decDeg, distancePc, aliases, parentId, imageReference,
  halfExtentPc: [extent, extent, extent], model: null, labelOnly: true,
}));

const independentLabels = [
  // ID, English name, Korean name, catalog alias, J2000 RA/Dec (degrees), adopted distance (pc)
  ["m57","Ring Nebula","고리 성운","M57|NGC 6720",283.396,33.029,790],
  ["butterfly","Butterfly Nebula","나비 성운","NGC 6302",258.453,-37.104,1170],
  ["cats-eye","Cat's Eye Nebula","고양이 눈 성운","NGC 6543",269.639,66.633,1000],
  ["m27","Dumbbell Nebula","아령 성운","M27|NGC 6853",299.902,22.721,420],
  ["southern-ring","Southern Ring Nebula","남쪽 고리 성운","NGC 3132",151.756,-40.437,760],
  ["mycn18","Hourglass Nebula","모래시계 성운","MyCn 18",204.8961,-67.3810,2500],
  ["saturn-nebula","Saturn Nebula","토성 성운","NGC 7009",316.045,-11.364,1400],
  ["m97","Owl Nebula","올빼미 성운","M97|NGC 3587",168.698,55.020,800],
  ["m76","Little Dumbbell Nebula","작은 아령 성운","M76|NGC 650|NGC 651",25.581,51.575,780],
  ["blue-snowball","Blue Snowball Nebula","푸른 눈덩이 성운","NGC 7662",351.462,42.535,1600],
  ["skull","Skull Nebula","해골 성운","NGC 246",11.764,-11.872,500],
  ["ngc2392","NGC 2392","에스키모 성운","NGC 2392",112.295,20.912,1600],
  ["necklace","Necklace Nebula","목걸이 성운","PN G054.2−03.4",296.315,17.159,4700],
  ["abell39","Abell 39","아벨 39","PN G047.0+42.4",246.886,27.907,1500],
  ["crystal-ball","Crystal Ball Nebula","수정구슬 성운","NGC 1514|수정구 성운",62.425,30.779,460],
  ["m2-9","Twin Jet Nebula","쌍제트 성운","M2-9|Minkowski 2-9|나선형 분사 성운",255.994,-10.148,1300],
  ["medusa","Medusa Nebula","메두사 성운","Abell 21|Sh2-274",112.260,13.247,460],
  ["blinking","Blinking Planetary Nebula","깜빡이 성운","NGC 6826",296.201,50.525,1500],
  ["vdb141","Ghost Nebula","유령 성운","vdB 141|Sh2-136|LDN 1177",319.109703,68.260155,300],
  ["ghost-jupiter","Ghost of Jupiter","목성의 유령 성운","NGC 3242",156.191,-18.641,660],
  ["turtle","Turtle Nebula","거북이 성운","NGC 6210",252.711,23.799,2000],
  ["ngc5189","Spiral Planetary Nebula","나선행성상성운","NGC 5189|나선형 성운",203.382,-65.974,550],
  ["lemon-slice","Lemon Slice Nebula","레몬 슬라이스 성운","IC 3568",184.738,82.564,1400],
  ["spirograph","Spirograph Nebula","스피로그래프 성운","IC 418",82.606,-12.697,1250],
  ["bow-tie","Bow Tie Nebula","나비넥타이 성운","NGC 40|활타래 성운",3.271,72.522,1100],
  ["ic4593","IC 4593","IC 4593","PN G025.3+40.8",242.889,12.073,2300],
  ["ngc6751","Glowing Eye Nebula","빛나는 눈 성운","NGC 6751",287.187,-5.993,2000],
  ["ngc6369","Little Ghost Nebula","작은유령 성운","NGC 6369",261.444,-23.759,1600],
  ["ngc6891","NGC 6891","NGC 6891","PN G054.1−12.1",305.944,12.704,3800],
  ["ngc7027","NGC 7027","NGC 7027","Jewel Bug Nebula",316.765,42.236,900],
  ["ngc6881","NGC 6881","NGC 6881","PN G074.5+02.1",303.037,37.411,3200],
  ["boomerang","Boomerang Nebula","부메랑 성운","IRAS 12419−5414",191.19204,-54.52038,1500],
  ["red-rectangle","Red Rectangle Nebula","붉은 직사각형 성운","HD 44179",94.99267,-10.63737,710],
  ["egg","Egg Nebula","달걀 성운","CRL 2688",315.578,36.694,1000],
  ["westbrook","Westbrook Nebula","서쪽브룩 성운","CRL 618",70.723,36.115,900],
  ["cotton-candy","Cotton Candy Nebula","솜사탕성운","IRAS 17150−3224|목화사탕 성운",259.583,-32.456,3400],
  ["rotten-egg","Rotten Egg Nebula","썩은 달걀 성운","OH 231.8+4.2|Calabash Nebula",115.570,-14.714,1500],
  ["cas-a","Cassiopeia A","카시오페이아 A","Cas A|G111.7−2.1",350.8500,58.8150,3400],
  ["ic443","Jellyfish Nebula","해파리 성운","IC 443|G189.1+3.0",94.2500,22.5700,1500],
  ["sn1987a","SN 1987A Remnant","SN 1987A 잔해","SN 1987A",83.866,-69.269,50000,"galaxy:lmc"],
  ["tycho","Tycho Supernova","타이코 초신성 잔해","SN 1572|Tycho Supernova Remnant|G120.1+01.4",6.35,64.14,3000],
  ["kepler-snr","Kepler Supernova Remnant","케플러 초신성 잔해","SN 1604",262.671,-21.485,5100],
  ["sn1006","SN 1006 Remnant","SN 1006 잔해","G327.6+14.6",225.73,-41.93,2180],
  ["pa30","Pa 30","파에 30","Pa 30|SN 1181",13.297,67.504,2300],
  ["w49b","W49B","W49B","G43.3−0.2",287.77,9.10,10000],
  ["3c58","3C 58","3C 58","G130.7+3.1",31.4,64.83,2000],
  ["g292","G292.0+1.8","G292.0+1.8","MSH 11-54",169.97,-59.26,6000],
  ["rcw86","RCW 86","RCW 86","G315.4−2.3",220.70,-62.48,2500],
  ["ctb1","CTB 1","CTB 1","Abell 85|G116.9+0.2",0.42,62.77,1600],
  ["n49","N49","N49","DEM L190",81.508,-66.083,50000,"galaxy:lmc"],
  ["snr0509","SNR 0509−67.5","SNR 0509−67.5","SNR 0509-67.5",77.385,-67.523,50000,"galaxy:lmc"],
  ["snr0519","SNR 0519−69.0","SNR 0519−69.0","SNR 0519-69.0",79.366,-69.042,50000,"galaxy:lmc"],
  ["thor-helmet","Thor's Helmet","토르의 투구 성운","NGC 2359|WR 7",109.63,-13.23,4600],
  ["crescent","Crescent Nebula","초승달 성운","NGC 6888|WR 136",303.024,38.355,1450],
  ["bubble","Bubble Nebula","거품 성운","NGC 7635|BD+60 2522",350.20125,61.20167,2180],
  ["soap-bubble","Soap Bubble Nebula","비누방울 성운","PN G75.5+1.7",303.842,38.045,1500],
  ["m1-67","M1-67","WR 124 성운","M1-67|WR 124",287.554,16.859,5900],
  ["ag-carinae","AG Carinae Nebula","AG 카리나 성운","AG Carinae",164.538,-60.457,6000],
  ["pistol","Pistol Nebula","피스톨 성운","Pistol Nebula|Pistol Star",266.570,-28.842,8000],
  ["mira-tail","Mira Tail","미라의 꼬리","Mira Tail|Omicron Ceti",34.837,-2.977,107],
  ["rcw58","RCW 58","RCW 58","WR 40",140.561,-58.246,2300],
  ["sh2-308","Sh2-308","돌고래머리 성운","Sh2-308|S 308|WR 6|Dolphin Head Nebula",103.0,-23.9,1500],
].map(([id, name, displayName, aliases, raDeg, decDeg, distancePc, parentId = "galaxy:milky-way"]) => ({
  id, name, displayName, aliases: aliases.split("|"), raDeg, decDeg, distancePc, parentId,
  // Navigation bounds for a point label; physical volume bounds belong to the future model.
  halfExtentPc: [2, 2, 2], model: null, labelOnly: true,
}));

const bakedNebulae = {
  ant: ["mz3", [.35, .20, .20]],
  helix: ["ngc7293", [.79, .71, .59]],
  butterfly: ["ngc6302", [.51, .62, .36]],
  "cats-eye": ["ngc6543", [.70, .75, .70], .33],
  m27: ["m27", [.51, .63, .42]],
  m57: ["m57", [.24, .20, .29]],
  mycn18: ["mycn18", [.09, .145, .11]],
  "southern-ring": ["ngc3132", [.17, .22, .14]],
};

const complexRoots = new Set(["nebula:carina", "nebula:cygnus-x", "nebula:rho-ophiuchi", "nebula:rosette", "nebula:w3-w4-w5", "nebula:eagle"]);
const physicalBakes = new Set(["rho-ophiuchi", "rosette", "monoceros-loop", "ngc2264", "w4-heart", "w3-w4-w5", "cygnus-loop", "eagle"]);
const complexById = new Map([...complexRoots].map(id => [id, id]));
complexById.set("star:cluster:HD 93308", "nebula:carina");

const starOrigins = new Map(nebulaStarData.filter(star => star.originAtStar).map(star => [star.nebula, star]));

export const nebulae = [...entries, ...orionEntries, ...complexLabels, ...independentLabels].map(({ id, ...entry }) => {
  const { assetId: measuredAsset, ...measurements } = bakeMeasurements[id] ?? {};
  const [assetId = measuredAsset ?? id, calibratedExtent, zoomRadiusPc = entry.zoomRadiusPc] = bakedNebulae[id] ?? [];
  const discoveredExtent = Object.hasOwn(availableBakes, assetId) ? availableBakes[assetId] : undefined;
  const includedInParentBake = id === "w4-heart" && Object.hasOwn(availableBakes, "w3-w4-w5");
  const bakedVolume = !includedInParentBake && discoveredExtent && (entry.labelOnly || calibratedExtent) ? assetId : undefined;
  const halfExtentPc = bakedVolume ? calibratedExtent ?? discoveredExtent : entry.halfExtentPc;
  const type = nebulaType(id);
  const starOrigin = starOrigins.get(id);
  const fullId = "nebula:" + id;
  const complexId = complexById.get(fullId) ?? complexById.get(entry.parentId);
  if (complexId) complexById.set(fullId, complexId);
  const detailRange = (id === "eagle-spire" || id === "eagle-pillars") ? 24
    : entry.parentId === "nebula:w3-w4-w5" ? 420
    : id === "carina-homunculus" ? 2
    : id.startsWith("carina-hh") || id === "carina-finger" ? 5
    : entry.parentId === "nebula:carina-central" ? 25
    : entry.parentId === "nebula:carina-gum31" ? 22
    : entry.parentId === "nebula:carina" ? 80
    : entry.parentId === "nebula:cygnus-x" ? 115
    : entry.parentId === "nebula:cygnus-x-north" || entry.parentId === "nebula:cygnus-x-south" ? 50
    : 22;
  return {
    model: entry.parentId?.startsWith("nebula:") ? null : id, parentId: "galaxy:milky-way",
    ...entry,
    ...measurements,
    ...(starOrigin && { raDeg: starOrigin.raDeg, decDeg: starOrigin.decDeg, coordinateSource: starOrigin.provenance }),
    ...(complexId && { complexId, ...(complexId !== fullId && {
      detailFadePc: complexId === "nebula:carina" ? [160, 400] : [detailRange * .65, detailRange],
    }) }),
    nebulaType: type, classification: entry.classification ?? nebulaTypeLabels[type],
    ...(bakedVolume && (complexId === "nebula:carina" || physicalBakes.has(id)) && { preservePhysicalScale: true }),
    ...(bakedVolume && { bakedVolume, model: bakedVolume, labelOnly: false, halfExtentPc, zoomRadiusPc }),
    ...(id === "horsehead" && { model: null, parentId: orionB, imageReference: "https://esawebb.org/images/weic2411a/" }),
    id: fullId, kind: "nebula", radius: Math.max(...halfExtentPc),
  };
});
