// Physical launch stages and independently jettisoned hardware.
// Time offsets are seconds after liftoff; parking insertion and payload release can differ.
// Nominal ascent and injection milestones from the NASA launch press kit.
const newHorizons = {
  launcher: "atlas551", catalogProbe: true, payloadRevealAfterFairing: true,
  boosterCount: 5, boosterSec: [105, 105, 107, 107, 107], fairingSec: 203,
  separation: [273, 2520], spacecraftReleaseSec: 2852, insertSec: 608, coreCutoffSec: 267, upperIgnitionSec: 283,
  upperCoast: [608, 1920], site: [28.5835, -80.5831],
  source: "https://www.nasa.gov/wp-content/uploads/2015/03/139889main_presskit12_05.pdf#page=28",
};

// Mission elapsed seconds. Artemis II start is the launch-day estimate;
// the 6:59 p.m. EDT update confirms all four wings were fully deployed.
export const orionSolarDeployment = {
  "artemis-1": { start: 1089, end: 1809, icpsSeparation: 7056 },
  "artemis-2": { start: 1080, end: 1440, icpsSeparation: 12255 },
};

export const flightHardware = {
  "apollo-11": { upperCoast: [699.33, 9856.2], upperCutoffSec: 10203.03 },
  "new-horizons-pluto": newHorizons,
  "voyager-1": {
    launcher: "titanVoyager", payload: "voyagerStowed", boosterCount: 2, boosterSec: 123.3, fairingSec: 274.1,
    // Actual GMT event times in JPL table 3-2, relative to the recorded SRM ignition.
    separation: [262.2, 474.3, 3708], ignition: [112.3, 262.1, 484.7], insertSec: 594,
    upperCoast: [594, 3201.5], upperCutoffSec: 3535, payloadModuleSec: 4445,
    site: [28.583, -80.583],
    source: "https://ntrs.nasa.gov/api/citations/19840003118/downloads/19840003118.pdf#page=32",
  },
  "voyager-2": {
    launcher: "titanVoyager", payload: "voyagerStowed", boosterCount: 2, boosterSec: 122, fairingSec: 267,
    separation: [255.1, 468.4, 3597.7], ignition: [110.7, 255.3, 480], insertSec: 580.6,
    upperCoast: [580.6, 3149.7], upperCutoffSec: 3487.7, payloadModuleSec: 4396.7,
    site: [28.583, -80.583],
    source: "https://ntrs.nasa.gov/api/citations/19840003118/downloads/19840003118.pdf#page=30",
  },
  "skylab": {
    launcher: "skylabSaturn", boosterCount: 0,
    fairingSec: 920.4, shieldLossSec: 63, wingLossSec: 591.1,
    atmDeploySec: 999.1, atmArraysSec: 1492.3, upperIgnitionSec: 161.6, upperCutoffSec: 588.99,
    source: "https://ntrs.nasa.gov/citations/19730025115",
  },
  "jwst": {
    launcher: "arianeWebb", boosterCount: 2, boosterSec: 140, fairingSec: 190,
    // ESA gives rounded times for VA256; the standard ECA booster timing is approximate.
    separation: [530, 1620], insertSec: 1620, payload: "webbStowed", payloadLift: 0.85,
    source: "https://www.esa.int/Science_Exploration/Space_Science/Webb/Webb_liftoff_on_Ariane_5_to_unlock_secrets_of_the_Universe",
  },
  "chandrayaan-3": {
    launcher: "lvm3m4", boosterCount: 2, boosterSec: 127, fairingSec: 194.96,
    separation: [305.56, 969.42], insertSec: 954.42, coreIgnitionSec: 108.1, upperIgnitionSec: 307.96, upperCutoffSec: 954.42,
    parking: [170, 36500], site: [13.7199, 80.2304],
    source: "https://www.isro.gov.in/media_isro/pdf/Missions/LVM3/LVM3M4_Chandrayaan3_brochure.pdf#page=10",
  },
  "perseverance": {
    launcher: "atlas541", payload: "marsCruise", boosterCount: 4, boosterSec: 108.4, fairingSec: 206.8,
    // ULA's tabulated clock has liftoff at 1.1 s.
    separation: [266.8, 3461], insertSec: 698, upperIgnitionSec: 276.8,
    upperCoast: [698, 2720], upperCutoffSec: 3178, departureC3: 14.49,
    site: [28.5835, -80.5831],
    source: "https://www.jpl.nasa.gov/news/press_kits/mars_2020/download/mars_2020_launch_press_kit.pdf#page=24",
  },

  "curiosity": {
    launcher: "atlas541", payload: "marsCruise", boosterCount: 4, boosterSec: 111, fairingSec: 204,
    // Approximate nominal profile published for the first launch opportunity.
    separation: [266, 2567], insertSec: 689, upperIgnitionSec: 276,
    upperCoast: [689, 1864], upperCutoffSec: 2344, parking: [165, 324],
    site: [28.5835, -80.5831],
    source: "https://www.jpl.nasa.gov/news/press_kits/MSLLaunch.pdf#page=27",
  },
  "juno": {
    launcher: "atlas551", payload: "juno_stowed", payloadRevealAfterFairing: true,
    boosterCount: 5, boosterSec: [104, 104, 105.5, 105.5, 105.5], fairingSec: 204.9,
    separation: [273.2, 3229.2], insertSec: 645.3, upperIgnitionSec: 283.2,
    upperCoast: [645.3, 2493.5], upperCutoffSec: 3034.2, departureC3: 31.1, site: [28.5835, -80.5831],
    source: "https://www.ulalaunch.com/docs/default-source/news-items/av_juno_mob.pdf#page=6",
  },
  "osiris-rex": {
    launcher: "atlas411", boosterCount: 1, boosterSec: 137.9, fairingSec: 265.7,
    separation: [247.7, 3337.5], insertSec: 741.4, upperIgnitionSec: 257.7,
    upperCoast: [741.4, 2027.1], upperCutoffSec: 2437.5, departureC3: 29.298,
    site: [28.5835, -80.5831],
    source: "https://www.ulalaunch.com/docs/default-source/default-document-library/av_osirisrex_mob.pdf",
  },
};

export function applyFlightHardware(missionId, launch) {
  const hardware = flightHardware[missionId];
  if (!launch || !hardware?.separation) return launch;
  return {
    ...launch,
    showUpperStageSeparation: true,
    ...(Number.isFinite(hardware.departureC3) && { injection: {
      startSec: hardware.upperCoast[1], cutoffSec: hardware.upperCutoffSec,
      releaseSec: hardware.spacecraftReleaseSec ?? hardware.separation.at(-1), c3: hardware.departureC3,
    } }),
    site: hardware.site ?? launch.site,
    perigeeKm: hardware.parking?.[0] ?? launch.perigeeKm,
    apogeeKm: hardware.parking?.[1] ?? launch.apogeeKm,
    insertSec: hardware.insertSec,
    stages: hardware.separation.map((separateSec, index) => ({
      ...launch.stages[index], separateSec,
      boosters: index === 0 ? hardware.boosterCount : 0,
    })),
  };
}
