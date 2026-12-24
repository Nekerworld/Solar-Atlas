// Relative visual orbits. ORB6 grades and reference codes are retained as published.
// https://crf.usno.navy.mil/wds-orb6
// Pair sides use indices in stellarMembers.json. Outer pairs precede their inner pairs.
export const observedStellarOrbits = {
  8: [
    { pair: [[0], [1]], years: 26.351, arcsec: 2.022, epoch: 2024.855, e: 0.6143, inclination: 128.78, node: 146.22, periapsis: 284.27, grade: 2, source: "Msn2023", wds: "01388-1758" },
  ],
  15: [
    { pair: [[0], [1]], years: 704.858, epoch: 1696.004, e: 0.435, inclination: 52.018, node: 174.56, periapsis: 154.044, source: "https://arar.sci.am/dlibra/publication/307001/edition/281915", au: 85.9, confirmed: false },
  ],
  16: [
    { pair: [[0], [1]], years: 40.84, arcsec: 4.3075, epoch: 1968.076, e: 0.39785, inclination: 31.408, node: 100.683, periapsis: 89.23, grade: 3, source: "BdH2015", wds: "07393+0514", massFraction: 0.28599033816425123 },
  ],
  17: [
    { pair: [[0], [1]], years: 408.0, arcsec: 13.88, epoch: 1775.0, e: 0.53, inclination: 66.0, node: 136.9, periapsis: 234.6, grade: 4, source: "Hei1987b", wds: "18428+5938" },
  ],
  18: [
    { pair: [[0], [1]], years: 2600.0, arcsec: 41.15, epoch: 1745.0, e: 0.0, inclination: 61.4, node: 45.3, periapsis: 0.0, grade: 5, source: "Lip1972", wds: "00184+4401" },
  ],
  20: [
    { pair: [[1], [2]], years: 11.0197, arcsec: 0.66158, e: 0.54042, inclination: 77.082, node: 147.959, periapsis: 328.27, massFraction: 0.4431, confirmed: true, source: "https://arxiv.org/abs/2205.08077" },
  ],
  28: [
    { pair: [[0], [1]], years: 44.5814, arcsec: 2.40113, epoch: 1970.2342, e: 0.40847, inclination: 165.701, node: 150.665, periapsis: 207.481, grade: 1, source: "Izm2019", wds: "22280+5742" },
  ],
  31: [
    { pair: [[0], [1]], years: 16.5777, arcsec: 1.08604, epoch: 2015.87403149, e: 0.38229, inclination: 52.91, node: 30.385, periapsis: 220.942, grade: 2, source: "MnA2019", wds: "06293-0248" },
  ],
  35: [
    { pair: [[0], [1]], years: 15.811, arcsec: 0.91, epoch: 2008.12, e: 0.301, inclination: 102.8, node: 143.2, periapsis: 347.7, grade: 2, source: "Lin2022b", wds: "12335+0901" },
  ],
  43: [
    { pair: [[0, 1], [2]], years: 342, epoch: 1971, e: 0, inclination: 121.2, node: 98.9, periapsis: 0, source: "https://academic.oup.com/view-large/563289012", arcsec: 7.89, confirmed: false },
    { pair: [[0], [1]], years: 16.8943, arcsec: 0.83023, epoch: 2016.84052019, e: 0.34114, inclination: 135.47, node: 80.37, periapsis: 216.71, grade: 2, source: "MnA2019", wds: "19539+4425" },
  ],
  54: [
    { pair: [[1], [2]], years: 233.2, arcsec: 6.88788, epoch: 1848.78888, e: 0.4141, inclination: 107.98, node: 151.58, periapsis: 321.2, grade: 3, source: "WSI2021", wds: "04153-0739" },
  ],
  56: [
    { pair: [[0], [1]], years: 123.6412, arcsec: 3.1449, epoch: 2002.2858, e: 0.4888, inclination: 38.9225, node: 139.9971, periapsis: 351.5415, grade: 4, source: "Kpp2020f", wds: "08582+1945" },
  ],
  57: [
    { pair: [[0], [1]], years: 88.3983, arcsec: 4.55038, epoch: 1895.8216, e: 0.49803, inclination: 120.892, node: 121.692, periapsis: 193.376, grade: 1, source: "Izm2019", wds: "18055+0230" },
  ],
  67: [
    { pair: [[0], [1]], years: 1799.89, arcsec: 32.2191, epoch: 1798.9864, e: 0.7054, inclination: 105.2509, node: 10.3888, periapsis: 333.2549, grade: 5, source: "Kpp2020f", wds: "04309+5902" },
  ],
  75: [
    { pair: [[0], [1, 2]], years: 349, au: 42.9, e: 0.736, inclination: 47.7, node: 168.3, periapsis: 132, massFraction: 0.10615384615384615, confirmed: true, positionAngle: 163.153, angleEpoch: 1995.771389, source: "https://arxiv.org/abs/2502.05359" },
    { pair: [[1], [2]], years: 0.0332227241615332, au: 0.042140536288025096, e: 0.2317, inclination: 31.8, node: 211, periapsis: 2.3, massFraction: 0.469760900140647, epoch: 2023.9850655369198, confirmed: true, source: "https://arxiv.org/abs/2502.05359" },
  ],
  78: [
    { pair: [[0], [1, 3]], years: 6488.5537, arcsec: 86.7648, epoch: 2152.7634, e: 0.6598, inclination: 80.9435, node: 134.1985, periapsis: 185.0814, grade: 5, source: "Kpp2020f", wds: "14575-2125" },
    { pair: [[1], [3]], years: 0.84564, arcsec: 0.1442, epoch: 2018.50814511, e: 0.76, inclination: 107.62, node: 16.03, periapsis: 310.4, grade: 2, source: "MnA2019", wds: "14575-2125" },
  ],
  84: [
    { pair: [[0], [1]], years: 479.27, arcsec: 12.04, epoch: 1889.93, e: 0.497, inclination: 35.6, node: 278.0, periapsis: 269.8, grade: 3, source: "Sca2015c", wds: "00491+5749" },
  ],
  85: [
    { pair: [[0], [1]], years: 470.9, arcsec: 13.0, epoch: 1677.86, e: 0.916, inclination: 99.794, node: 94.155, periapsis: 89.8, grade: 4, source: "Irw1996", wds: "17153-2636" },
  ],
  89: [
    { pair: [[0], [1]], years: 4.55726, arcsec: 0.31285, epoch: 2018.14620123, e: 0.36136, inclination: 143.93, node: 61.23, periapsis: 345.26, grade: 1, source: "MnA2019", wds: "00155-1608" },
  ],
  90: [
    { pair: [[0], [1]], years: 591, epoch: 2213, e: 0.75, inclination: 86.79, node: 294.4, periapsis: 66.2, source: "https://academic.oup.com/view-large/563289012", arcsec: 11.6, massFraction: 0.21630094043887146, confirmed: false },
  ],
  92: [
    { pair: [[0], [1]], years: 0.028546804, arcsec: 0.0111, epoch: 1997.12247858, e: 0.3203, inclination: 100.39, node: 89.98, periapsis: 211.98, grade: 8, source: "https://doi.org/10.1088/0004-637X/760/1/55", wds: "07100+3832", massFraction: 0.4597618706067996, confirmed: true },
  ],
  100: [
    { pair: [[0], [1]], years: 229.061273101, arcsec: 5.05797, epoch: 1864.05568789, e: 0.108047, inclination: 130.065, node: 255.0919, periapsis: 307.1416, grade: 4, source: "CSl2022", wds: "23317+1956" },
  ],
  103: [
    { pair: [[0], [1]], years: 1986.3, arcsec: 25.77, epoch: 1937.2, e: 0.241, inclination: 38.3, node: 48.7, periapsis: 32.1, grade: 4, source: "PkO2020", wds: "09144+5241" },
  ],
  110: [
    { pair: [[0], [3, 4]], years: 1.71741, epoch: 1991.6311, e: 0.04225, inclination: 161.3, node: 164.7, periapsis: 128.7, source: "Msn2023", wds: "16555-0820", arcsec: 0.22949, massFraction: 0.6139910813823858, confirmed: true },
    { pair: [[3], [4]], years: 0.00811912114989733, epoch: 1998.2887885010266, e: 0.0209, inclination: 164.18, node: 164.7, periapsis: 150, source: "https://doi.org/10.1051/0004-6361/201936199", au: 0.03518719100662003, massFraction: 0.4755636253593585, confirmed: false, assumedNode: true },
  ],
  118: [
    { pair: [[0], [1]], years: 151.870304, arcsec: 4.92219, epoch: 1909.376504, e: 0.51168, inclination: 140.2816, node: 167.9575, periapsis: 23.8399, grade: 2, source: "Kpp2020f", wds: "14514+1906" },
  ],
  122: [
    { pair: [[0], [1]], years: 8.263735, arcsec: 0.3211, epoch: 2015.718841, e: 0.248445, inclination: 106.5003, node: 59.415, periapsis: 182.7214, grade: 4, source: "Kpp2020f", wds: "07200-0847" },
  ],
  125: [
    { pair: [[0], [1, 2]], years: 216, epoch: 2116.5, e: 0.561, inclination: 87.27, node: 135.358, periapsis: 350, source: "https://academic.oup.com/view-large/563289012", arcsec: 4.692, massFraction: 0.6011157601115761, confirmed: true },
    { pair: [[1], [2]], years: 53.56, arcsec: 1.495, epoch: 1999.71, e: 0.0, inclination: 89.8, node: 137.5, periapsis: 0.0, grade: 3, source: "Tok2021f", wds: "03019-1633" },
  ],
  137: [
    { pair: [[0], [2]], years: 76.0, arcsec: 2.38, epoch: 2018.27789185, e: 0.647, inclination: 46.0, node: 126.7, periapsis: 315.3, grade: 5, source: "Ddr2025", wds: "02361+0653", massFraction: 0.11161731207289294, confirmed: true },
  ],
  140: [
    { pair: [[0], [2]], years: 2055.785396, arcsec: 71.57805, epoch: 1717.194575, e: 0.907526, inclination: 74.5799, node: 99.0314, periapsis: 273.7521, grade: 5, source: "Kpp2020f", wds: "17190-3459" },
    { pair: [[0], [1]], years: 42.152, arcsec: 1.826, epoch: 1933.752, e: 0.57374, inclination: 127.662, node: 133.574, periapsis: 68.451, grade: 1, source: "Msn2023", wds: "17190-3459" },
  ],
  149: [
    { pair: [[0], [1]], years: 21.568, arcsec: 0.9985, epoch: 1997.2235, e: 0.5885, inclination: 110.671, node: 223.868, periapsis: 330.37, grade: 2, source: "BdH2020", wds: "01083+5455" },
  ],
  162: [
    { pair: [[0], [1, 2]], years: 44.4, arcsec: 1.1116, epoch: 2022.40355921, e: 0.52, inclination: 54.75, node: 26.8, periapsis: 147.61, grade: 5, source: "Koh2012", wds: "00247-2653" },
    { pair: [[1], [2]], years: 17.247, arcsec: 0.4598, epoch: 2006.44, e: 0.0172, inclination: 62.04, node: 14.82, periapsis: 202.53, grade: 2, source: "Tok2018j", wds: "00247-2653" },
  ],
  176: [
    { pair: [[0], [1]], years: 298.34, arcsec: 4.396, epoch: 1978.3, e: 0.32, inclination: 107.9, node: 39.9, periapsis: 42.2, grade: 5, source: "Zir2003", wds: "06579-4417" },
  ],
  179: [
    { pair: [[0], [1]], years: 0.768043806, arcsec: 0.1244, epoch: 1984.83279945, e: 0.428, inclination: 74.42, node: 230.3, periapsis: 299.3, grade: 1, source: "CIA2010", wds: "18211+7244" },
  ],
};
