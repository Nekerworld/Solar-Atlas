// ICRS positions from SIMBAD. Recenter bakes modeled with the source at the origin.
export const nebulaStarData = [
  ["pistol","pistol","Pistol Star","피스톨별",266.5635,-28.8343277778,"LBV",["V4647 Sgr"],true],
  ["m1-67","wr-124","WR 124","WR 124",287.8786454866,16.8606113717,"WN8",[],true],
  ["ag-carinae","ag-car","AG Carinae","용골자리 AG",164.048242256,-60.4535585204,"LBV",["AG Car"],true],
  ["rcw58","wr-40","WR 40","WR 40",166.5716801465,-65.5097892172,"WN8",["HD 96548"],false],
  ["sh2-308","wr-6","WR 6","WR 6",103.5543498368,-23.9283398111,"WN4",["HD 50896","EZ CMa"],false],
  ["mira-tail","mira","Mira","미라",34.83663375,-2.9776376667,"M5",["Omicron Ceti","HIP 10826"],true],
  ["thor-helmet","wr-7","WR 7","WR 7",109.6213797649,-13.2170872035,"WN4",["HD 56925"],false],
  ["crescent","wr-136","WR 136","WR 136",303.0272578656,38.3549400503,"WN6",["HD 192163"],false],
  ["bubble","bd-60-2522","BD+60 2522","BD+60 2522",350.1854728941,61.1945918244,"O",[],false],
].map(([nebula, key, name, displayName, raDeg, decDeg, spectralType, aliases, originAtStar]) => ({
  nebula, key, name, displayName, raDeg, decDeg, spectralType, aliases, originAtStar,
  provenance: `https://simbad.u-strasbg.fr/simbad/sim-id?Ident=${encodeURIComponent(name)}`,
}));
