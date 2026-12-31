(function (root) {
  "use strict";

  // HeatlossTNO cargo list. Missing density, expansion, or viscosity is not invented.
  // cp and lambda stay on the HeatlossTNO sources unless a mineral correlation already supplies them.
  const KCAL_H_TO_W = 1.163;
  const CARGOS = [
    { id: "tallow", label: "Tallow", unloading: 55, voyage: 45 },
    { id: "palm-oil", label: "Palm oil", unloading: 50, voyage: 35 },
    { id: "tofa", label: "TOFA, Tall Oil Fatty Acids", unloading: null, voyage: null },
    { id: "pfad", label: "PFAD, Palm Fatty Acid Distillate", unloading: null, voyage: null },
    { id: "oleic-acid", label: "Oleic acid", unloading: null, voyage: null },
    { id: "palmitic-acid", label: "Palmitic acid", unloading: null, voyage: null },
    { id: "stearic-acid", label: "Stearic acid", unloading: null, voyage: null },
    { id: "glycerol", label: "Glycerol", unloading: 40, voyage: 25 },
    { id: "diethanolamine", label: "Diethanolamine", unloading: 40, voyage: 35 },
    { id: "propylene-glycol", label: "Propylene glycol", unloading: 35, voyage: 30 },
    { id: "creosote", label: "Creosote", unloading: 35, voyage: 35 },
    { id: "molasses", label: "Molasses", unloading: 40, voyage: 37 },
    { id: "sodium-hydroxide", label: "Sodium hydroxide, 35%", unloading: 25, voyage: 20 },
    { id: "crude-oil", label: "Crude oil", unloading: 55, voyage: 45 },
    { id: "hfo", label: "Heavy fuel oil (HFO)", unloading: 60, voyage: 50 }
  ];

  const TABLE_I_VISCOSITY_CS = {
    tallow: 45,
    "palm-oil": 35,
    glycerol: 220,
    diethanolamine: 140,
    "propylene-glycol": 24,
    creosote: 7,
    molasses: 300,
    "sodium-hydroxide": 2.6
  };

  const LAMBDA_SI = {
    tallow: { value: 0.190, t: 35, source: "HeatlossTNO / ASHRAE 2006 Table 5, melted beef fat" },
    "palm-oil": { value: 0.1649, t: 40, source: "HeatlossTNO / Hoffmann et al. 2016" },
    glycerol: { value: 0.285, t: 25, source: "HeatlossTNO / NIST" },
    diethanolamine: { value: 0.2172, t: 40, source: "HeatlossTNO / Shokouhi et al. 2013" },
    "propylene-glycol": { value: 0.200, t: 25, source: "HeatlossTNO / NIST" },
    creosote: { value: 0.147, t: 25, source: "HeatlossTNO / NIST, quinoline surrogate" },
    molasses: { value: 0.346, t: 30, source: "HeatlossTNO / ASHRAE 2006, 23% water" },
    "sodium-hydroxide": { value: (0.555 + (35 - 29.9) / (40.6 - 29.9) * (0.554 - 0.555)) * 1.163, t: 20, source: "HeatlossTNO / Riedel 1950, 35% NaOH" }
  };

  const CP_KCAL = {
    tallow: 0.478,
    "palm-oil": 0.480,
    glycerol: 2.49 / 4.1868,
    diethanolamine: 0.599 + 0.8 * (0.604 - 0.599),
    "propylene-glycol": 0.610 + 0.5 * (0.618 - 0.610),
    creosote: 0.400,
    molasses: 0.5,
    "sodium-hydroxide": 0.826 + (77 - 60) / 20 * (0.8345 - 0.826)
  };

  const MINERAL = {
    "crude-oil": {
      density: 862,
      densityTemperature: 16,
      viscosity: [{ t: 40, cS: 10 }, { t: 100, cS: 3 }],
      kind: "crude-oil"
    },
    hfo: {
      density: 1010.1,
      densityTemperature: 15,
      viscosity: [{ t: 40, cS: 322.9 }, { t: 50, cS: 151.1 }, { t: 100, cS: 16.17 }],
      kind: "hfo"
    }
  };

  // Tabulated liquid properties. Temperatures in °C. rho kg/m3. mu mPa·s.
  // Values are used only inside the tabulated range. No extrapolation.
  const TABLES = {
    "palm-oil": {
      rows: [
        { t: 20.00, rho: 912.14, mu: 84.24 },
        { t: 30.00, rho: 905.39, mu: 53.53 },
        { t: 40.00, rho: 898.63, mu: 35.99 },
        { t: 50.00, rho: 891.85, mu: 25.38 },
        { t: 60.00, rho: 885.13, mu: 18.63 },
        { t: 70.00, rho: 878.41, mu: 14.14 },
        { t: 80.00, rho: 871.70, mu: 11.05 }
      ],
      source: "Lee et al., Liquids 2025, 5, 13, Table 2, red palm oil, 0.1 MPa. This is a separate red-palm-oil dataset. Table 1 prints oleic acid C18:1 56.60% and palmitic acid C16:0 21.60%. Those Lee liquid properties are not the ordinary crude-palm-oil calculation curve. HeatlossTNO Table I palm viscosity is 35 cS at 40 °C and was not mixed into this curve."
    },
    glycerol: {
      rows: [
        { t: 10, rho: 1266.99, mu: 3900 },
        { t: 20, rho: 1261.34, mu: 1410 },
        { t: 30, rho: 1255.12, mu: 612 },
        { t: 40, rho: 1248.96, mu: 284 }
      ],
      source: "Glycerine Producers' Association, Physical Properties of Glycerine and Its Solutions: 100% glycerol density 1.26699 g/ml at 10 °C, 1.26134 at 20 °C, 1.25512 at 30 °C, 1.24896 at 40 °C; Table 17 viscosity 3900, 1410, 612 and 284 cP at those temperatures."
    },
    diethanolamine: {
      densityRows: [
        { t: 20.00, rho: 1096.45 },
        { t: 30.00, rho: 1090.02 },
        { t: 40.00, rho: 1083.51 },
        { t: 50.00, rho: 1077.05 }
      ],
      viscosityRows: [
        { t: 20.00, mu: 889.655 },
        { t: 25.00, mu: 562.315 },
        { t: 30.00, mu: 380.18 },
        { t: 40.00, mu: 192.85 },
        { t: 50.00, mu: 106.936 },
        { t: 60.00, mu: 57.304 }
      ],
      source: "Density: Blanco et al., J. Chem. Eng. Data 2013, 58, 653–659, pure diethanolamine at 100 kPa, ThermoML values 1096.45 kg/m3 at 293.15 K, 1090.02 at 303.15 K, 1083.51 at 313.15 K, and 1077.05 at 323.15 K. Álvarez et al. 2006 give 1090.788 kg/m3 at 30 °C; the Blanco curve was used and the Álvarez value was not mixed in. Viscosity: Arachchige et al., Annual Transactions of the Nordic Rheology Society 2013. The extracted caption of the high-viscosity table says pure MEA, but that table reports 889.655 mPa·s at 293.15 K with uncertainty 0.843 mPa·s and DiGuilio 890.5, which are DEA values; a later table reports 24.085 mPa·s, which is MEA. The DEA column used is 889.655, 562.315, 380.18, 192.85, 106.936, and 57.304 mPa·s at 293.15, 298.15, 303.15, 313.15, 323.15, and 333.15 K. Merck 351.9 cP at 30 °C is the same order and was not mixed into this curve."
    },
    "propylene-glycol": {
      rows: [
        { t: -3.15, rho: 1053.7, mu: 331.522 },
        { t: 26.85, rho: 1031.2, mu: 39.323 },
        { t: 56.85, rho: 1008.0, mu: 9.407 },
        { t: 86.85, rho: 983.89, mu: 3.4777 }
      ],
      source: "Velliadou, Antoniadis, Assael and Huber, NIST / Int. J. Thermophys. 2022, Table 7, propane-1,2-diol at 0.1 MPa: 270 K, 1053.7 kg/m3 and 331522 µPa·s; 300 K, 1031.2 kg/m3 and 39323 µPa·s; 330 K, 1008.0 kg/m3 and 9407 µPa·s; 360 K, 983.89 kg/m3 and 3477.7 µPa·s. These are correlation values at the stated densities."
    },
    molasses: {
      rows: [
        { t: 36.6, rho: 1383.5, mu: 1041.8 },
        { t: 37.1, rho: 1383.2, mu: 1014.4 },
        { t: 38.7, rho: 1382.0, mu: 880.5 },
        { t: 39.4, rho: 1381.5, mu: 836.1 },
        { t: 40.7, rho: 1380.7, mu: 759.8 },
        { t: 41.0, rho: 1380.5, mu: 714.6 },
        { t: 42.4, rho: 1379.5, mu: 671.0 },
        { t: 42.9, rho: 1379.2, mu: 629.4 },
        { t: 43.9, rho: 1378.5, mu: 591.3 },
        { t: 44.4, rho: 1378.2, mu: 564.6 },
        { t: 45.9, rho: 1377.2, mu: 495.4 },
        { t: 46.1, rho: 1377.0, mu: 488.3 },
        { t: 47.0, rho: 1376.5, mu: 474.2 },
        { t: 47.6, rho: 1376.1, mu: 436.8 },
        { t: 48.8, rho: 1375.5, mu: 408.5 },
        { t: 48.9, rho: 1375.3, mu: 407.5 },
        { t: 50.1, rho: 1374.5, mu: 372.9 },
        { t: 50.3, rho: 1374.4, mu: 364.2 }
      ],
      source: "Olbrich, The Molasses, Berlin 1963, Table 41, Molasses I, 78.4 Brix beet molasses. Specific gravity treated as density in kg/m3 = SG × 1000. This table is one beet sample. It is not a curve for cane molasses and not a curve for every Brix. HeatlossTNO viscosity 300 cS at 40 °C is a different sample and was not mixed in."
    },
    "sodium-hydroxide": {
      rows: [
        { t: 20, rho: 1380, mu: 24.714 },
        { t: 30, rho: 1373.5, mu: 14.857 },
        { t: 40, rho: 1367, mu: 9.357 },
        { t: 50, rho: 1360, mu: 6.429 },
        { t: 60, rho: 1353, mu: 4.614 }
      ],
      source: "Density: Westlake Vinnolit caustic data sheet, values below 50% from International Critical Tables, linear interpolation of 34% and 36% to 35%, SG × 1000. Viscosity: same sheet, linear interpolation of the 33% and 40% rows to 35%, mPa·s. HeatlossTNO Table I gives 2.6 cS at 40 °C; that single point was not mixed into this curve."
    }
  };

  const PHASE = {
    tallow: {
      kind: "solid fat",
      finding: "Cavalcanti 2008, O-SB: Table 37 printed p. 60 marks 20, 30 and 40 °C as solid, and Table 16 printed p. 45 states that 50 °C is the minimum temperature at which this beef-tallow fat presented itself as liquid. Those observations are not turned into a precise crystallization temperature. The reference interface scenario uses 45 °C, labeled as a reference interface, not as a measured O-SB freezing temperature. Sensitivity scenarios use 40 °C and 50 °C. A solid fat layer is considered only on plating, bulkheads, and bottom areas that touch the liquid. Port and starboard ullage are the gas region above the liquid and are solved with gas convection and radiation only. Solid-layer conductivity used in the reference calculation is 0.181 W/(m·K). Umar et al., AIMS Energy 6(3) (2018), Table 2, printed p. 526, give tallow thermal conductivity 0.181 W/(m·K) by the T-history method; the tallow melting range in that table is 38–41 °C. Astika et al., Dinamika Teknik Mesin 11(1) (2021), Table 2, printed p. 20, give pure beef tallow 0.1810 W/(m·K). Neither value was measured on Cavalcanti O-SB. Nazlım Aktay, Oklahoma State University, May 2025, Table 7, printed p. 41, gives beef fat 0.2014 W/(m·K); that figure is a comparison value only. The opened thesis methods sections 3.2.1 to 3.2.13 do not state the conductivity measurement temperature or phase, and Table 7 footnote ** states only that relative standard deviations are less than 1%. Aktay 0.2014 W/(m·K) is not the calculation conductivity. Physical validation needs the real cargo solid-fat fraction or a DSC cooling curve.",
      solidBelow: null,
      solidBelowName: "no single O-SB solidification temperature was printed",
      solidObservedAtOrBelow: 40,
      liquidPresentedAtOrAbove: 50,
      referenceInterfaceC: 45,
      thickness: null,
      solidLambda: 0.181,
      solidLambdaOsb: false,
      aktayComparisonLambda: 0.2014
    },
    "palm-oil": {
      kind: "solid fat",
      finding: "Select palm oil, palm olein, or palm stearin. Ordinary crude palm oil uses the APO dataset. Lee red palm oil stays a separate dataset. A mushy layer, not a fully solid layer, is considered only on liquid-contact plating, bulkheads, and the bottom. Ullage plates stay on the gas path.",
      solidBelow: null,
      thickness: null,
      solidLambda: null
    },
    tofa: {
      kind: "fatty-acid mixture",
      finding: "TOFA is the Forchem Oyj, Finland tall-oil fatty-acid sample in Aguilera et al., Ind. Eng. Chem. Res. 2020, 59, 10397–10406. The opened article states 93.5% free fatty acids, 1.55% free resin acids, and the rest unsaponifiables. The opened text does not print a melting range, pour point, solid conductivity, or a phase-change model for this sample. The earlier unspecified fatty-acid carriage 35 °C and unloading 40 °C were not copied onto TOFA.",
      solidBelow: null,
      thickness: null,
      solidLambda: null
    },
    pfad: {
      kind: "fatty-acid distillate",
      finding: "PFAD is calculated only from the one sample in Oo et al., ACS Omega 2022, 7, 14666–14677. The opened article states that this PFAD was a solid wax at 30 °C and changed to liquid at 43 °C. That observation is not a phase-change model, and solid conductivity was not printed. Numbers from other PFAD samples were not combined with this sample. The earlier unspecified fatty-acid carriage 35 °C and unloading 40 °C were not copied onto PFAD.",
      solidBelow: null,
      thickness: null,
      solidLambda: null
    },
    "oleic-acid": {
      kind: "pure fatty acid",
      finding: "Oleic acid is the 99.9% Merck sample in Cedeño González et al., Grasas y Aceites 50(5) (1999). The liquid density and viscosity correlations are not a phase-change model. A solid conductivity and a layer model for this sample were not printed in the opened tables. Oleic acid is not used as an unspecified fatty-acid mixture.",
      solidBelow: null,
      thickness: null,
      solidLambda: null
    },
    "palmitic-acid": {
      kind: "pure fatty acid",
      finding: "Palmitic acid is the 99.3% Merck sample in Cedeño González et al., Grasas y Aceites 50(5) (1999). The liquid correlations apply only inside the printed ranges. A phase-change model and solid conductivity for this sample were not printed. Palmitic acid is not used as an unspecified fatty-acid mixture.",
      solidBelow: null,
      thickness: null,
      solidLambda: null
    },
    "stearic-acid": {
      kind: "pure fatty acid",
      finding: "Stearic acid is the 97% Merck sample in Cedeño González et al., Grasas y Aceites 50(5) (1999). The liquid correlations apply only inside the printed Table V and Table XII ranges. A phase-change model and solid conductivity for this sample were not printed. Stearic acid is not used as an unspecified fatty-acid mixture.",
      solidBelow: null,
      thickness: null,
      solidLambda: null
    },
    glycerol: {
      kind: "freezing",
      finding: "NIST Chemistry WebBook fusion points for glycerin cluster near 291 K; Merck lists 17.8 °C and CRC 97 lists 18.2 °C. GPA Fig. I reads about 18 °C at 100% glycerol. Melting point is not a pour point. Default voyage temperature 25 °C is above melting.",
      solidBelow: 18.2,
      solidBelowName: "melting point 18.2 °C (CRC Handbook, 97th ed.)",
      thickness: null,
      solidLambda: null
    },
    diethanolamine: {
      kind: "freezing",
      finding: "Dow freezing point of diethanolamine is 28.0 °C. CRC melting point is 27.9 °C. Default voyage temperature 35 °C is above freezing.",
      solidBelow: 28.0,
      solidBelowName: "freezing point 28.0 °C (Dow)",
      thickness: null,
      solidLambda: null
    },
    "propylene-glycol": {
      kind: "freezing",
      finding: "Dow reports that propylene glycol supercools and gives a pour point below −57 °C. ATSDR/Merck lists a glass-forming melting point of −60 °C. Pour point and melting point are not the same quantity. Default temperatures are far above both.",
      solidBelow: -57,
      solidBelowName: "pour point below −57 °C (Dow)",
      thickness: null,
      solidLambda: null
    },
    creosote: {
      kind: "unknown",
      finding: "No sourced pour point, cloud point, or freezing point for the HeatlossTNO creosote was found. NOAA CHRIS CCT, June 1999, identifies coal-tar creosote, CAS 8001-58-9, and gives saturated liquid density from 67.379 lb/ft3 at 51 °F to 66.509 lb/ft3 at 76 °F (10.6 to 24.4 °C) and viscosity 12.000 cP only at 67 °F. The carriage temperature 35 °C is outside that density table, and one viscosity point is not a viscosity-versus-temperature curve. Those CHRIS values were not extrapolated and were not used as the calculation curve. Lone Star Specialties Creosote Oil SDS, 22 January 2025, CAS 8001-58-9, gives relative density 1.076 g/cm3 at 20 °C and viscosity 14.6 mm2/s at 25 °C. One density point and one viscosity point are not a density-versus-temperature curve or a viscosity-versus-temperature curve, and thermal expansion was not given, so those points were not adopted. The Cargo Handbook creosote page could not be opened (HTTP 403).",
      solidBelow: null,
      thickness: null,
      solidLambda: null
    },
    molasses: {
      kind: "unknown",
      finding: "Molasses type and Brix are required. No opened carriage specification states both cane or beet and one Brix as the default cargo, so no type or Brix default was entered. Captainslog Cargo Information Scheme, Molasses-beet, update 04/20/99: voyage 40 °C and discharge 40 °C. Captainslog Molasses-cane, update 07/29/97: voyage 40 °C and discharge 40 °C. Neither sheet states Brix. Framo Services, General guidelines for molasses discharge, printed pp. 1–2: voyage temperature 35–38 °C; maximum discharge temperature 40 °C. 40 °C is a maximum, not a minimum. The provisional voyage default 37 °C is inside the Framo voyage range and can be edited. The Olbrich Table 41 curve is one beet sample at 78.4 Brix and is not applied to another Brix. Cane molasses stays stopped because no opened source gives a usable non-Newtonian correlation. No sourced pour point, cloud point, or freezing point was found. A solid layer was not applied.",
      solidBelow: null,
      thickness: null,
      solidLambda: null
    },
    "sodium-hydroxide": {
      kind: "freezing",
      finding: "Westlake Vinnolit caustic data sheet, May 2022, density table for 34% and 36% starts at 20 °C, and the viscosity table starts at 20 °C. The sheet was opened. Temperature 17.50 °C is outside that sourced table, so the property table was not extended and was not extrapolated. International Critical Tables, Volume V, printed p. 15, was opened as a page image. The NaOH table gives relative viscosity at 18 °C and 25 °C only up to 8 gram-formula-weights per 1000 g of water. 35 wt% NaOH is outside that concentration range, and 17.50 °C is below the printed 18 °C column, so no ICT viscosity was entered and the table was not extrapolated. Dow Caustic Soda Solution Handbook, Table 4, was opened: the 34% and 36% density rows start at 30 °C, and there is no 35% row. Table 3 gives 35% specific gravity 1.384 at 60 °F only. Dow Figure 5 is a viscosity chart with 30% and 40% curves, not a printed 35% table; a chart reading was not entered. Westlake and OxyChem publish freezing curves for caustic solutions, but neither sheet prints a numeric freezing point for 35% NaOH. A chart reading was not entered as a freezing point. No solid layer was applied. The opened Captainslog sheet is caustic soda solution 50%, voyage and discharge 35–45 °C, and was not applied to 35%.",
      solidBelow: null,
      thickness: null,
      solidLambda: null
    },
    "crude-oil": {
      kind: "wax",
      finding: "NOAA Oil Library record AD00038, Arabian (1996), pour point 258 K (−15 °C). Wax content 0.0261. Wax appearance temperature and cloud point were not found. Pour point is not WAT. Default walls stay above the pour point at the default sea and air temperatures.",
      solidBelow: -15,
      solidBelowName: "pour point −15 °C (NOAA AD00038). Pour point is not WAT.",
      thickness: null,
      solidLambda: null
    },
    hfo: {
      kind: "wax",
      finding: "NIST SRM 1619b certificate, value of potential interest: pour point 0 °C by ASTM D97. Cloud point and WAT were not reported. Residual oil is opaque, so cloud point is often not measurable. Pour point is not WAT.",
      solidBelow: 0,
      solidBelowName: "pour point 0 °C (NIST SRM 1619b, ASTM D97). Pour point is not WAT.",
      thickness: null,
      solidLambda: null
    }
  };

  function mineralExpansion(id, density15) {
    return id === "crude-oil" ? 613.9723 / (density15 * density15) : 186.9696 / (density15 * density15) + 0.4862 / density15;
  }

  function mineralDensity15(id) {
    const oil = MINERAL[id];
    let density15 = oil.density;
    for (let i = 0; i < 20; i += 1) {
      density15 = oil.density * (1 + mineralExpansion(id, density15) * (oil.densityTemperature - 15));
    }
    return density15;
  }

  function mineralAt(id, t) {
    const density15 = mineralDensity15(id);
    const sg = density15 / 999.016;
    const f = t * 1.8 + 32;
    const conductivityKcal = 0.82 / sg * (1 - 0.0003 * (f - 32)) * (0.1442278645 / 1.163);
    return {
      rho: density15 / (1 + mineralExpansion(id, density15) * (t - 15)),
      beta: mineralExpansion(id, density15),
      cp: ((0.388 + 0.00045 * f) / Math.sqrt(sg)) * 4186.8,
      lambda: conductivityKcal * KCAL_H_TO_W
    };
  }

  function mineralViscosityCs(id, t) {
    const rows = MINERAL[id].viscosity;
    if (t >= rows[0].t && t <= rows[rows.length - 1].t) {
      for (let i = 0; i < rows.length - 1; i += 1) {
        const a = rows[i];
        const b = rows[i + 1];
        if (t >= a.t && t <= b.t) {
          const f = (t - a.t) / (b.t - a.t);
          return Math.exp(Math.log(a.cS) + f * (Math.log(b.cS) - Math.log(a.cS)));
        }
      }
    }
    const a = t < rows[0].t ? rows[0] : rows[rows.length - 2];
    const b = t < rows[0].t ? rows[1] : rows[rows.length - 1];
    const z = function (v) { return Math.log10(Math.log10(v + 0.7)); };
    const x = function (c) { return Math.log10(c + 273.15); };
    const slope = (z(b.cS) - z(a.cS)) / (x(b.t) - x(a.t));
    return Math.pow(10, Math.pow(10, z(a.cS) + slope * (x(t) - x(a.t)))) - 0.7;
  }

  function cargoById(id) {
    return CARGOS.find(function (item) { return item.id === id; });
  }

  function lerp(x, x0, x1, y0, y1) {
    if (x1 === x0) return y0;
    return y0 + (x - x0) * (y1 - y0) / (x1 - x0);
  }

  function interpolate(rows, t, key) {
    const usable = rows.filter(function (row) { return row[key] != null; });
    if (!usable.length) return null;
    if (t < usable[0].t || t > usable[usable.length - 1].t) return null;
    for (let i = 0; i < usable.length - 1; i += 1) {
      if (t >= usable[i].t && t <= usable[i + 1].t) {
        return lerp(t, usable[i].t, usable[i + 1].t, usable[i][key], usable[i + 1][key]);
      }
    }
    return usable[usable.length - 1][key];
  }

  function betaFromDensity(rows, t) {
    const usable = rows.filter(function (row) { return row.rho != null; });
    if (usable.length < 2) return null;
    let i = 0;
    if (t <= usable[0].t) i = 0;
    else if (t >= usable[usable.length - 1].t) i = usable.length - 2;
    else {
      for (let k = 0; k < usable.length - 1; k += 1) {
        if (t >= usable[k].t && t <= usable[k + 1].t) { i = k; break; }
      }
    }
    const a = usable[i];
    const b = usable[i + 1];
    const rho = interpolate(usable, Math.min(Math.max(t, a.t), b.t), "rho");
    if (!(rho > 0) || b.t === a.t) return null;
    return -(b.rho - a.rho) / (rho * (b.t - a.t));
  }

  function tableAt(id, t) {
    const table = TABLES[id];
    if (!table) return null;
    const densityRows = table.densityRows || table.rows;
    const viscosityRows = table.viscosityRows || table.rows;
    const rho = interpolate(densityRows, t, "rho");
    const mu = interpolate(viscosityRows, t, "mu");
    const beta = betaFromDensity(densityRows, t);
    if (!(rho > 0) || !(mu > 0) || !(beta > 0)) {
      return { ok: false, reason: "Temperature " + t.toFixed(2) + " °C is outside the sourced property table for " + id + "." };
    }
    return { ok: true, rho: rho, mu: mu / 1000, beta: beta, source: table.source };
  }

  // Cavalcanti 2008, Bertin S.A. refined beef tallow O-SB.
  // Table 37, printed p. 60: liquid density g/cm3. The 20, 30 and 40 °C cells are dashes, footnote "O-SB em estado sólido".
  // Table 16, printed p. 45: Ostwald K x 10^2 (Pa.s), n = 1.00. For n = 1 the thesis states eta_a = K = mu.
  // Table 16 footnote: 50.00 °C is the minimum temperature at which this beef-tallow fat presented itself as liquid. That 50 °C is not a freezing temperature.
  const TALLOW_DENSITY = [
    { t: 50, rho: 880 },
    { t: 60, rho: 873 },
    { t: 70, rho: 866 },
    { t: 80, rho: 860 }
  ];
  const TALLOW_MU = [
    { t: 50, mu: 0.0187 },
    { t: 60, mu: 0.0141 },
    { t: 70, mu: 0.0109 },
    { t: 80, mu: 0.0087 }
  ];
  const TALLOW_T_MIN = 50;
  const TALLOW_T_MAX = 80;
  const SMANALIEVA_MU70 = 0.015;
  const SMANALIEVA_EA = 30460;
  const SMANALIEVA_R = 8.31;
  const SMANALIEVA_T_MIN = 40;
  const SMANALIEVA_T_MAX = 70;

  function tallowDensity(t) {
    if (t < TALLOW_T_MIN || t > TALLOW_T_MAX) return null;
    for (let i = 0; i < TALLOW_DENSITY.length - 1; i += 1) {
      const a = TALLOW_DENSITY[i];
      const b = TALLOW_DENSITY[i + 1];
      if (t >= a.t && t <= b.t) return lerp(t, a.t, b.t, a.rho, b.rho);
    }
    return TALLOW_DENSITY[TALLOW_DENSITY.length - 1].rho;
  }

  function tallowBeta(t) {
    if (t < TALLOW_T_MIN || t > TALLOW_T_MAX) return null;
    let i = 0;
    if (t >= TALLOW_DENSITY[TALLOW_DENSITY.length - 1].t) i = TALLOW_DENSITY.length - 2;
    else {
      for (let k = 0; k < TALLOW_DENSITY.length - 1; k += 1) {
        if (t >= TALLOW_DENSITY[k].t && t <= TALLOW_DENSITY[k + 1].t) { i = k; break; }
      }
    }
    const a = TALLOW_DENSITY[i];
    const b = TALLOW_DENSITY[i + 1];
    const rho = tallowDensity(t);
    if (!(rho > 0) || b.t === a.t) return null;
    return -(b.rho - a.rho) / (rho * (b.t - a.t));
  }

  function tallowMuOsB(t) {
    if (t < TALLOW_T_MIN || t > TALLOW_T_MAX) return null;
    for (let i = 0; i < TALLOW_MU.length - 1; i += 1) {
      const a = TALLOW_MU[i];
      const b = TALLOW_MU[i + 1];
      if (t >= a.t && t <= b.t) {
        const x = 1 / (t + 273.15);
        const x0 = 1 / (a.t + 273.15);
        const x1 = 1 / (b.t + 273.15);
        const lnMu = Math.log(a.mu) + (x - x0) / (x1 - x0) * (Math.log(b.mu) - Math.log(a.mu));
        return Math.exp(lnMu);
      }
    }
    return TALLOW_MU[TALLOW_MU.length - 1].mu;
  }

  function tallowMuSmanalieva(t) {
    if (t < SMANALIEVA_T_MIN || t > SMANALIEVA_T_MAX) return null;
    const tRef = 70 + 273.15;
    const tk = t + 273.15;
    return SMANALIEVA_MU70 * Math.exp((SMANALIEVA_EA / SMANALIEVA_R) * (1 / tk - 1 / tRef));
  }

  function tallowPropertiesAt(tC, extra) {
    const sensitivity = extra && extra.tallowViscosity === "smanalieva";
    const rho = tallowDensity(tC);
    const beta = tallowBeta(tC);
    const mu = sensitivity ? tallowMuSmanalieva(tC) : tallowMuOsB(tC);
    if (!(rho > 0) || !(beta > 0) || !(mu > 0)) {
      const limit = sensitivity
        ? "Cavalcanti O-SB density is tabulated only from 50 to 80 °C, and the Smanalieva cow-fat Arrhenius relation is used only from 40 to 70 °C"
        : "Cavalcanti O-SB liquid density and dynamic viscosity are tabulated only from 50 to 80 °C";
      return {
        ok: false,
        missing: [limit + ". Temperature " + Number(tC).toFixed(2) + " °C is outside that range. The table was not extrapolated."],
        reason: limit + ". Temperature " + Number(tC).toFixed(2) + " °C is outside that range. The table was not extrapolated."
      };
    }
    const cp = CP_KCAL.tallow * 4186.8;
    const lambda = LAMBDA_SI.tallow.value;
    return {
      ok: true,
      rho: rho,
      beta: beta,
      cp: extra && extra.cp > 0 ? extra.cp : cp,
      lambda: extra && extra.lambda > 0 ? extra.lambda : lambda,
      nu: mu / rho,
      mu: mu,
      provisional: true,
      notes: [
        "Reference sample: Cavalcanti, Reologia de Biodiesel de Origens Diversas e das Misturas Diesel/Biodiesel, UFPE, March 2008, Bertin S.A. refined beef tallow O-SB.",
        "Density: Table 37, printed p. 60, O-SB 0.880, 0.873, 0.866 and 0.860 g/cm3 at 50, 60, 70 and 80 °C. Linear in temperature. Thermal expansion is beta = -(rho_b - rho_a) / (rho (T_b - T_a)) from that linear density.",
        "Dynamic viscosity: Table 16, printed p. 45, O-SB K x 10^2 = 1.87, 1.41, 1.09 and 0.87 Pa.s at 50, 60, 70 and 80 °C, n = 1.00. Printed p. 46 states that for a Newtonian fluid eta_a = K = mu. Interpolation is linear in ln(mu) versus 1/T(K). Table 45 kinematic viscosity was not mixed into this dynamic-viscosity curve.",
        sensitivity
          ? "Sensitivity viscosity: Smanalieva, Ozbekova, Kulmyrzaev and Fischer, Manas Journal of Engineering 7(1) (2019) 24-33, printed p. 29. Cow visceral fat, not O-SB: 15 ± 0.5 mPa·s at 70 °C and Ea, cow = 30.46 ± 0.5 kJ/mol. Arrhenius mu(T) = 0.015 exp((Ea/R)(1/T - 1/343.15)), R = 8.31 J/mol·K as printed on p. 26. O-SB density is kept. These two viscosities are not exact upper and lower bounds for all tallow types."
          : "Main viscosity is the Cavalcanti O-SB Table 16 curve.",
        "Specific heat is not an O-SB measurement. NOAA CHRIS TLO, June 1999, section 9.21: liquid heat capacity 0.478 Btu/lb-°F from 190 to 260 °F. The stored 0.478 kcal/kg°C is that figure. The CHRIS range does not cover 50–80 °C, so a result that uses it is provisional.",
        "Thermal conductivity is not an O-SB measurement. 2006 ASHRAE Handbook—Refrigeration (SI), Chapter 9, Table 5, printed p. 9.13: Beef fat 0.190 W/(m·K) at 35 °C, water 0.0%, Poppendick et al. (1965-1966), melted 100% fat, density 0.81 g/cm3. The table note says values may have been averaged, interpolated, extrapolated, selected, or rounded. 35 °C is outside the O-SB liquid table, so a result that uses this conductivity is provisional.",
        "Newtonian approximation is a reference pre-calculation only from 50 to 80 °C. Cavalcanti printed p. 45 states that the rheometer could not extend the measurements to a shear rate tending to zero. Low-shear uncertainty is shown by the separate Smanalieva viscosity calculation."
      ]
    };
  }

  const NAMED_FATTY_IDS = ["tofa", "pfad", "oleic-acid", "palmitic-acid", "stearic-acid"];

  // Aguilera et al. 2020, opened Table 1. Density g/mL stored as kg/m3. Viscosity cP stored as Pa·s.
  // The two printed temperatures are 25 °C and 50 °C. The model is not extended outside that interval.
  const TOFA_RHO_25 = 910.4;
  const TOFA_RHO_50 = 891.0;
  const TOFA_MU_25 = 0.0338;
  const TOFA_MU_50 = 0.0203;
  const TOFA_SLOPE = (TOFA_RHO_25 - TOFA_RHO_50) / 25;

  function tofaInRange(tC) {
    return Number.isFinite(tC) && tC >= 25 && tC <= 50;
  }

  function tofaDensity(tC) {
    if (!tofaInRange(tC)) return null;
    return TOFA_RHO_25 - TOFA_SLOPE * (tC - 25);
  }

  function tofaBeta(tC) {
    const rho = tofaDensity(tC);
    if (!(rho > 0)) return null;
    return TOFA_SLOPE / rho;
  }

  function tofaMu(tC) {
    if (!tofaInRange(tC)) return null;
    const w = (1 / (tC + 273.15) - 1 / 298.15) / (1 / 323.15 - 1 / 298.15);
    return Math.exp(Math.log(TOFA_MU_25) + w * Math.log(TOFA_MU_50 / TOFA_MU_25));
  }

  // Cedeño González et al. 1999. Table V density g/cm3, converted to kg/m3. Table XII viscosity cP, which is mPa·s.
  // Oleic cubic coefficient is the printed -7.887×10^-6, not a rounded quotation.
  const PURE_ACID = {
    "oleic-acid": { rho0: 907.1, tMin: 25, tMax: 100, densityMin: 20, viscosityMin: 25 },
    "palmitic-acid": { rho0: 904.7, tMin: 65, tMax: 100, densityMin: 65, viscosityMin: 65 },
    "stearic-acid": { rho0: 904.2, tMin: 75, tMax: 100, densityMin: 75, viscosityMin: 75 }
  };

  function pureAcidDensity(id, tC) {
    const spec = PURE_ACID[id];
    if (!spec || !Number.isFinite(tC) || tC < spec.densityMin || tC > spec.tMax) return null;
    return spec.rho0 - 0.7 * tC;
  }

  function pureAcidBeta(id, tC) {
    const rho = pureAcidDensity(id, tC);
    if (!(rho > 0)) return null;
    return 0.7 / rho;
  }

  function pureAcidMuMPas(id, tC) {
    const spec = PURE_ACID[id];
    if (!spec || !Number.isFinite(tC) || tC < spec.viscosityMin || tC > spec.tMax) return null;
    if (id === "oleic-acid") return -7.887e-6 * tC * tC * tC + 0.0202 * tC * tC - 1.8258 * tC + 63.16;
    if (id === "palmitic-acid") return 17922 * Math.pow(tC, -1.83);
    if (id === "stearic-acid") return 18.5201 - 0.1357 * tC;
    return null;
  }

  function namedFattyMissing(id, tC) {
    const missing = [];
    if (id === "tofa") {
      if (Number.isFinite(tC) && !tofaInRange(tC)) {
        missing.push("TOFA density and viscosity outside 25–50 °C; the two-point Forchem model is not extended");
      }
      missing.push("specific heat of this TOFA sample");
      missing.push("thermal conductivity of this TOFA sample");
      missing.push("phase-change model of this TOFA sample");
      return missing;
    }
    if (id === "pfad") {
      missing.push("density versus temperature of this PFAD sample");
      missing.push("thermal expansion of this PFAD sample");
      missing.push("viscosity versus temperature of this PFAD sample");
      if (Number.isFinite(tC) && tC !== 50) {
        missing.push("density of this PFAD sample at " + tC + " °C");
        missing.push("viscosity of this PFAD sample at " + tC + " °C");
      }
      missing.push("specific heat of this PFAD sample");
      missing.push("thermal conductivity of this PFAD sample");
      missing.push("phase-change model of this PFAD sample");
      return missing;
    }
    const spec = PURE_ACID[id];
    if (spec) {
      const label = id === "oleic-acid" ? "oleic acid" : id === "palmitic-acid" ? "palmitic acid" : "stearic acid";
      if (Number.isFinite(tC) && (tC < spec.tMin || tC > spec.tMax)) {
        missing.push("liquid density and viscosity of " + label + " outside " + spec.tMin + "–" + spec.tMax + " °C; the correlation is not extended and a phase model is required");
      }
      missing.push("specific heat of this " + label + " sample");
      missing.push("thermal conductivity of this " + label + " sample");
      missing.push("phase-change model of this " + label + " sample");
    }
    return missing;
  }

  function blockedMissing(id) {
    if (id === "tallow") {
      return [];
    }
    if (NAMED_FATTY_IDS.indexOf(id) >= 0) {
      return namedFattyMissing(id, null);
    }
    if (id === "creosote") {
      return [
        "density versus temperature of one identified creosote",
        "thermal expansion of that creosote",
        "viscosity versus temperature for the same identified creosote"
      ];
    }
    return [];
  }

  // Almeida et al., Appl. Sci. 2021, 11, 7094. Classical Elaeis guineensis crude palm oil, APO.
  // Printed Table 2: density g/cm3 and viscosity cP. Density is stored as kg/m3. Viscosity is stored as mPa·s.
  // The body text says viscosities are exhibited in Table 3; the printed Table 2 caption is the density and viscosity table, and printed Table 3 is the DSC table.
  const APO_DENSITY = [
    { t: 20, rho: 914.50 },
    { t: 30, rho: 906.80 },
    { t: 40, rho: 897.39 },
    { t: 50, rho: 885.09 },
    { t: 60, rho: 880.40 },
    { t: 70, rho: 868.10 },
    { t: 80, rho: 864.11 }
  ];
  const APO_MU = [
    { t: 40, mu: 43.79 },
    { t: 50, mu: 25.19 },
    { t: 60, mu: 18.6 },
    { t: 70, mu: 13.8 },
    { t: 80, mu: 10.8 }
  ];
  const APO_DENSITY_MIN = 20;
  const APO_DENSITY_MAX = 80;
  const APO_MU_MIN = 40;
  const APO_MU_MAX = 80;
  const APO_MELTING_END_C = 38.67;
  const APO_CRYSTAL_ONSET_C = 17.89;
  const RBD_PALM_MELTED_C = 43.0;
  const RBD_PALM_CRYSTAL_ONSET_C = 22.6;
  // Okafor et al. preprint Figure 9 and printed p. 19. Palm oil, not APO.
  // Printed endpoints: 0.181 W/(m·K) at 25 °C and 0.163 W/(m·K) at 75 °C.
  // Intermediate values are Figure 9 readings, not a printed palm-oil table.
  const PALM_MUSHY_LAMBDA = [
    { t: 25, lambda: 0.181 },
    { t: 35, lambda: 0.1745 },
    { t: 45, lambda: 0.1691 },
    { t: 55, lambda: 0.1668 },
    { t: 65, lambda: 0.1644 },
    { t: 75, lambda: 0.163 }
  ];
  const PALM_MUSHY_T_MIN = 25;
  const PALM_MUSHY_T_MAX = 75;

  function apoDensity(t) {
    if (t < APO_DENSITY_MIN || t > APO_DENSITY_MAX) return null;
    for (let i = 0; i < APO_DENSITY.length - 1; i += 1) {
      const a = APO_DENSITY[i];
      const b = APO_DENSITY[i + 1];
      if (t >= a.t && t <= b.t) return lerp(t, a.t, b.t, a.rho, b.rho);
    }
    return APO_DENSITY[APO_DENSITY.length - 1].rho;
  }

  function apoBeta(t) {
    if (t < APO_DENSITY_MIN || t > APO_DENSITY_MAX) return null;
    let i = 0;
    if (t >= APO_DENSITY[APO_DENSITY.length - 1].t) i = APO_DENSITY.length - 2;
    else {
      for (let k = 0; k < APO_DENSITY.length - 1; k += 1) {
        if (t >= APO_DENSITY[k].t && t <= APO_DENSITY[k + 1].t) { i = k; break; }
      }
    }
    const a = APO_DENSITY[i];
    const b = APO_DENSITY[i + 1];
    const rho = apoDensity(t);
    if (!(rho > 0) || b.t === a.t) return null;
    return -(b.rho - a.rho) / (rho * (b.t - a.t));
  }

  function apoMu(t) {
    if (t < APO_MU_MIN || t > APO_MU_MAX) return null;
    for (let i = 0; i < APO_MU.length - 1; i += 1) {
      const a = APO_MU[i];
      const b = APO_MU[i + 1];
      if (t >= a.t && t <= b.t) {
        const x = 1 / (t + 273.15);
        const x0 = 1 / (a.t + 273.15);
        const x1 = 1 / (b.t + 273.15);
        const lnMu = Math.log(a.mu) + (x - x0) / (x1 - x0) * (Math.log(b.mu) - Math.log(a.mu));
        return Math.exp(lnMu) / 1000;
      }
    }
    return APO_MU[APO_MU.length - 1].mu / 1000;
  }

  function palmMushyLambda(t) {
    if (t < PALM_MUSHY_T_MIN || t > PALM_MUSHY_T_MAX) return null;
    for (let i = 0; i < PALM_MUSHY_LAMBDA.length - 1; i += 1) {
      const a = PALM_MUSHY_LAMBDA[i];
      const b = PALM_MUSHY_LAMBDA[i + 1];
      if (t >= a.t && t <= b.t) return lerp(t, a.t, b.t, a.lambda, b.lambda);
    }
    return PALM_MUSHY_LAMBDA[PALM_MUSHY_LAMBDA.length - 1].lambda;
  }

  function palmMushyIntegral(tA, tB) {
    const lo = Math.min(tA, tB);
    const hi = Math.max(tA, tB);
    if (lo < PALM_MUSHY_T_MIN || hi > PALM_MUSHY_T_MAX) return null;
    if (!(hi > lo)) return 0;
    let sum = 0;
    let cursor = lo;
    while (cursor < hi - 1e-12) {
      let next = hi;
      for (let i = 0; i < PALM_MUSHY_LAMBDA.length - 1; i += 1) {
        const edge = PALM_MUSHY_LAMBDA[i + 1].t;
        if (cursor < edge && edge < next) next = edge;
      }
      const lamA = palmMushyLambda(cursor);
      const lamB = palmMushyLambda(next);
      if (!(lamA > 0) || !(lamB > 0)) return null;
      sum += 0.5 * (lamA + lamB) * (next - cursor);
      cursor = next;
    }
    return tB >= tA ? sum : -sum;
  }

  // ASHRAE Handbook—Refrigeration (SI), 2018, Chapter 19, printed p. 19.1, Table 1.
  // Choi and Okos (1986) fat-component conductivity. T in °C, k in W/(m·K).
  // Range printed on the table: −40 ≤ t ≤ 150 °C.
  // This is a food-fat correlation, not a palm-oil sample measurement and not an Okafor extrapolation.
  const CHOI_OKOS_FAT_T_MIN = -40;
  const CHOI_OKOS_FAT_T_MAX = 150;

  function choiOkosFatK(t) {
    if (!(t >= CHOI_OKOS_FAT_T_MIN && t <= CHOI_OKOS_FAT_T_MAX)) return null;
    return 0.18071 - 2.7604e-4 * t - 1.7749e-7 * t * t;
  }

  function choiOkosFatIntegral(tA, tB) {
    const lo = Math.min(tA, tB);
    const hi = Math.max(tA, tB);
    if (lo < CHOI_OKOS_FAT_T_MIN || hi > CHOI_OKOS_FAT_T_MAX) return null;
    if (!(hi > lo)) return 0;
    function antiderivative(t) {
      return 0.18071 * t - 0.5 * 2.7604e-4 * t * t - (1.7749e-7 / 3) * t * t * t;
    }
    const sum = antiderivative(hi) - antiderivative(lo);
    return tB >= tA ? sum : -sum;
  }

  function apoPropertiesAt(tC, extra) {
    const rho = apoDensity(tC);
    const beta = apoBeta(tC);
    const mu = apoMu(tC);
    if (!(rho > 0) || !(beta > 0) || !(mu > 0)) {
      return {
        ok: false,
        missing: ["APO liquid density is tabulated from 20 to 80 °C and APO viscosity from 40 to 80 °C. Temperature " + Number(tC).toFixed(2) + " °C is outside the viscosity range or the density range. The table was not extrapolated. Below 40 °C the opened paper states that the palm oils were semi-solid and viscosity was not measured."],
        reason: "APO liquid density is tabulated from 20 to 80 °C and APO viscosity from 40 to 80 °C. Temperature " + Number(tC).toFixed(2) + " °C is outside the viscosity range or the density range. The table was not extrapolated."
      };
    }
    const cp = CP_KCAL["palm-oil"] * 4186.8;
    const lambda = LAMBDA_SI["palm-oil"].value;
    return {
      ok: true,
      rho: rho,
      beta: beta,
      cp: extra && extra.cp > 0 ? extra.cp : cp,
      lambda: extra && extra.lambda > 0 ? extra.lambda : lambda,
      nu: mu / rho,
      mu: mu,
      provisional: true,
      notes: [
        "Ordinary crude palm oil dataset: Almeida, Damaceno, Carvalho, Victor, Passos, Pontes, Cunha-Filho, Sampaio and Monteiro, Applied Sciences 2021, 11, 7094, classical Elaeis guineensis crude palm oil, APO.",
        "Density: printed Table 2, APO 0.91450, 0.90680, 0.89739, 0.88509, 0.88040, 0.86810 and 0.86411 g/cm3 at 20, 30, 40, 50, 60, 70 and 80 °C. Linear interpolation in temperature. Thermal expansion is beta = -(rho_b - rho_a) / (rho (T_b - T_a)) from that linear density.",
        "Dynamic viscosity: printed Table 2, APO 43.79, 25.19, 18.6, 13.8 and 10.8 cP at 40, 50, 60, 70 and 80 °C. The 20 °C and 30 °C viscosity cells are dashes. Interpolation is linear in ln(mu) versus 1/T(K). Viscosity was measured at 28 s^-1. Newtonian behaviour for natural convection is a model assumption.",
        "Lee et al. 2025 red palm oil remains a separate dataset and was not mixed into this APO curve. Table 1 of that paper prints oleic acid 56.60% and palmitic acid 21.60%. APO Table 1 prints oleic acid 44.81%.",
        "Specific heat 0.480 kcal/kg°C and liquid conductivity 0.1649 W/(m·K) are the values already stored for palm oil. They are not APO measurements from the opened 2021 paper.",
        "Printed Table 3, APO second melting range ends at 38.67 °C. The third crystallization range ends at 17.89 °C. Cooling was 5 °C/min. The difference shows supercooling and thermal history. Temperatures below 38.67 °C are not treated automatically as 100% solid."
      ]
    };
  }

  const PALM_PRODUCTS = {
    "palm-oil": {
      id: "palm-oil",
      label: "Palm oil",
      slip: 35.9,
      finding: "Ordinary crude palm oil uses the APO dataset from Almeida et al., Applied Sciences 2021, 11, 7094. Printed Table 2 gives APO density and viscosity. Printed Table 3 gives the APO second melting range ending at 38.67 °C and the third crystallization range ending at 17.89 °C. 38.67 °C is the APO reference interface, not a statement that every temperature below 38.67 °C is 100% solid. Lee et al., Liquids 2025, Table 1, red palm oil oleic acid 56.60% and palmitic acid 21.60%, remains a separate dataset and is not mixed with this APO curve. MPOB TT No. 375, June 2007, Table 1, palm-oil SRM solid-fat content: 24.18% at 20 °C, 7.64% at 30 °C and 1.25% at 40 °C; the 45 °C cell is a dash, not a printed zero. SFC is the solid fraction inside the oil, not the layer thickness. Okafor et al. palm-oil conductivity is a separate semi-solid sample: printed p. 19 gives 0.181 W/(m·K) at 25 °C and 0.163 W/(m·K) at 75 °C. That conductivity is the effective conductivity of semi-solid palm oil, not a constant solid conductivity. Zaliha et al., J. Oleo Sci. 67 (2018) 737–744, RBD palm oil completely melted at 43.0 °C and crystallization onset 22.6 °C, is a separate refined-oil reference and is not combined with palm olein, palm stearin, or the APO interface."
    },
    "palm-olein": {
      id: "palm-olein",
      label: "Palm olein",
      slip: 23.0,
      finding: "PORIM Bulletin 3, printed p. 23, Figure 3: palm olein slip point 23.0 °C. The palm-oil slip point 35.9 °C and the palm-stearin slip point 51.4 °C are not applied to olein. Figure 3 shows a separate olein solid-fat curve. Slip point is not complete melting. Density, viscosity, expansion, solid-layer thickness, and solid conductivity of this olein were not sourced."
    },
    "palm-stearin": {
      id: "palm-stearin",
      label: "Palm stearin",
      slip: 51.4,
      finding: "PORIM Bulletin 3, printed p. 23, Figure 3: palm stearin slip point 51.4 °C. The palm-oil slip point 35.9 °C and the palm-olein slip point 23.0 °C are not applied to stearin. Figure 3 shows the stearin solid-fat curve still well above the baseline at 50 °C. Slip point is not complete melting. Density, viscosity, expansion, solid-layer thickness, and solid conductivity of this stearin were not sourced."
    }
  };

  function palmProductOf(overrides) {
    const extra = overrides || {};
    return PALM_PRODUCTS[extra.palmProduct] || null;
  }

  function molassesGate(overrides) {
    const extra = overrides || {};
    const missing = [];
    if (extra.molassesType !== "cane" && extra.molassesType !== "beet") missing.push("molasses type (cane or beet)");
    if (!(extra.brix > 0)) missing.push("Brix");
    if (missing.length) return missing;
    if (extra.molassesType === "cane") {
      missing.push("a sourced non-Newtonian natural-convection correlation for cane molasses. Polanco, Rein, White and Verret, Sugar Industry 133 (2008) 388–393, publisher abstract: cane final molasses at 40 °C, flow-behaviour index n averaging 0.76, shear-thinning. The full article PDF is subscription-only and was not opened. A Newtonian formula was not applied");
      missing.push("a viscosity curve for the entered cane molasses and Brix");
      return missing;
    }
    if (Math.abs(extra.brix - 78.4) > 0.05) {
      missing.push("a viscosity curve and density curve for beet molasses at " + extra.brix + " Brix. The Olbrich Table 41 curve is one beet sample at 78.4 Brix and was not applied to another Brix");
    }
    return missing;
  }

  function missingFor(id, overrides) {
    const extra = overrides || {};
    if (id === "molasses") {
      const gate = molassesGate(extra);
      if (gate.length) return gate;
    }
    if (id === "palm-oil") {
      const product = palmProductOf(extra);
      if (!product) return ["palm product (palm oil, palm olein, or palm stearin)"];
      if (product.id !== "palm-oil") {
        return [
          "density versus temperature of " + product.label,
          "thermal expansion of " + product.label,
          "viscosity versus temperature of " + product.label,
          "tabulated solid-fat fraction, solid-layer thickness, and solid conductivity of " + product.label
        ];
      }
    }
    if (NAMED_FATTY_IDS.indexOf(id) >= 0) {
      return namedFattyMissing(id, extra.temperatureC);
    }
    const missing = blockedMissing(id).slice();
    const mineral = !!MINERAL[id];
    const tabulated = !!TABLES[id] || id === "tallow";
    if (!mineral && !tabulated && !(extra.rho > 0) && missing.indexOf("density") < 0 && !missing.some(function (item) { return item.indexOf("density") >= 0; })) {
      missing.push("density");
    }
    if (!mineral && !tabulated && !(extra.beta > 0) && !missing.some(function (item) { return item.indexOf("expansion") >= 0 || item.indexOf("thermal expansion") >= 0; })) {
      missing.push("thermal expansion");
    }
    if (!mineral && !tabulated && !(extra.viscosityCs > 0) && !missing.some(function (item) { return item.indexOf("viscosity") >= 0; })) {
      missing.push("viscosity versus temperature");
    }
    if (!mineral && !LAMBDA_SI[id] && !(extra.lambda > 0)) missing.push("thermal conductivity");
    if (!mineral && CP_KCAL[id] == null && !(extra.cp > 0)) missing.push("specific heat");
    if ((extra.rho > 0) && (extra.beta > 0) && (extra.viscosityCs > 0)) return [];
    if (blockedMissing(id).length) return blockedMissing(id);
    return missing;
  }

  function propertiesAt(id, tC, overrides) {
    const extra = overrides || {};
    if (id === "molasses" || id === "palm-oil") {
      const gated = missingFor(id, extra);
      if (gated.length) return { ok: false, missing: gated, reason: gated.join("; ") };
    }
    if (id === "tallow" && !(extra.rho > 0 && extra.beta > 0 && extra.viscosityCs > 0)) {
      return tallowPropertiesAt(tC, extra);
    }
    if (id === "palm-oil" && palmProductOf(extra) && palmProductOf(extra).id === "palm-oil" && !(extra.rho > 0 && extra.beta > 0 && extra.viscosityCs > 0)) {
      return apoPropertiesAt(tC, extra);
    }
    if (NAMED_FATTY_IDS.indexOf(id) >= 0) {
      const missing = namedFattyMissing(id, tC);
      return { ok: false, missing: missing, reason: missing.join("; ") };
    }
    if (MINERAL[id] && !(extra.rho > 0 && extra.beta > 0 && extra.viscosityCs > 0)) {
      const p = mineralAt(id, tC);
      const nu = (extra.viscosityCs > 0 ? extra.viscosityCs : mineralViscosityCs(id, tC)) * 1e-6;
      const rho = extra.rho > 0 ? extra.rho : p.rho;
      return {
        ok: true,
        rho: rho,
        beta: extra.beta > 0 ? extra.beta : p.beta,
        cp: extra.cp > 0 ? extra.cp : p.cp,
        lambda: extra.lambda > 0 ? extra.lambda : p.lambda,
        nu: nu,
        mu: nu * rho,
        notes: [id === "crude-oil"
          ? "Crude-oil properties use the HeatlossTNO mineral-oil correlations. Density 862 kg/m3 at about 16 °C and viscosity 10 cS at 40 °C and 3 cS at 100 °C follow ADIOS AD00038 as used by HeatlossTNO."
          : "HFO properties use the HeatlossTNO mineral-oil correlations. Density 1010.1 kg/m3 at 15 °C and viscosity 322.9 cS at 40 °C, 151.1 cS at 50 °C and 16.17 cS at 100 °C follow NIST SRM 1619b as used by HeatlossTNO."]
      };
    }
    if (extra.rho > 0 && extra.beta > 0 && extra.viscosityCs > 0) {
      const nu = extra.viscosityCs * 1e-6;
      return {
        ok: true,
        rho: extra.rho,
        beta: extra.beta,
        cp: extra.cp > 0 ? extra.cp : CP_KCAL[id] * 4186.8,
        lambda: extra.lambda > 0 ? extra.lambda : LAMBDA_SI[id].value,
        nu: nu,
        mu: nu * extra.rho,
        notes: ["Density, expansion, and viscosity were entered by the user. Sourced cp and lambda were kept unless overridden."]
      };
    }
    const missing = missingFor(id, extra);
    if (missing.length) return { ok: false, missing: missing };
    const tab = tableAt(id, tC);
    if (!tab || !tab.ok) {
      return { ok: false, missing: [tab && tab.reason ? tab.reason : "property table"], reason: tab && tab.reason };
    }
    return {
      ok: true,
      rho: tab.rho,
      beta: tab.beta,
      cp: extra.cp > 0 ? extra.cp : CP_KCAL[id] * 4186.8,
      lambda: extra.lambda > 0 ? extra.lambda : LAMBDA_SI[id].value,
      nu: tab.mu / tab.rho,
      mu: tab.mu,
      notes: [tab.source, "HeatlossTNO cp and lambda were kept. HeatlossTNO Table I viscosity at 40 °C was not used as a temperature curve."]
    };
  }

  function phaseOf(id, overrides) {
    if (id === "palm-oil") {
      const product = palmProductOf(overrides);
      if (!product) return PHASE[id];
      if (product.id === "palm-oil") {
        return {
          kind: "solid fat",
          finding: product.finding,
          solidBelow: null,
          solidBelowName: "APO melting-range end 38.67 °C (Almeida et al. 2021, printed Table 3). This is the APO reference interface, not a fully solid temperature.",
          thickness: null,
          solidLambda: null,
          apoMushy: true,
          referenceInterfaceC: APO_MELTING_END_C
        };
      }
      return {
        kind: "solid fat",
        finding: product.finding,
        solidBelow: product.slip,
        solidBelowName: product.label + " slip point " + product.slip.toFixed(1) + " °C (PORIM Bulletin 3, Figure 3). Slip point is not complete melting.",
        thickness: null,
        solidLambda: null,
        sfcUntabulated: true
      };
    }
    return PHASE[id] || null;
  }

  const TNO_TABLE_I_MISSING = "TNO Report 174 M, Guide for the calculation of heating capacity and heating coils for deep tanks, Table I, could not be opened. The TNO repository record https://repository.tno.nl/SingleDoc?docId=3792 was opened again and shows the report title, authors Heeden and Koppenol, 1972, and 28 pages, and it has no Files download. The resolver page returned HTML, not the PDF. The old datastream path returned HTTP 410. An Internet Archive search for Heeden, Koppenol, heating, and deep tanks returned no item. Table I temperatures were therefore not confirmed from the report itself.";

  const TEMPERATURES = {
    tallow: {
      usedCarriage: 45,
      usedUnloading: 55,
      usedWhy: "The calculation keeps the current page values, carriage 45 °C and unloading 55 °C. They were not replaced by an internet range.",
      internet: "FOSFA Heating Recommendations, revised and effective 1 July 2025, Table on page A-8, Tallow: voyage 44–49 °C, discharge 55–65 °C. The same table, Tallow for voyages of 10 days or less: voyage ambient, discharge 55–65 °C. Captainslog Cargo Information Scheme, Tallow, update 04/20/99: voyage 50–60 °C, discharge Max. The page carriage value 45 °C is inside the FOSFA voyage range 44–49 °C and outside the Captainslog voyage range 50–60 °C. The page unloading value 55 °C is the FOSFA discharge minimum.",
      tno: TNO_TABLE_I_MISSING + " HeatlossTNO records the same page values for tallow; that record was not treated as an opened Table I."
    },
    "palm-oil": {
      usedCarriage: 35,
      usedUnloading: 50,
      usedWhy: "The calculation keeps the current page values, carriage 35 °C and unloading 50 °C. Codex CXC 36-1987, printed p. 10, Table 1, palm oil: storage and bulk shipments 32–40 °C, loading and discharge 50–55 °C. The 50 °C calculation is a ready-for-discharge cargo scenario. The 32–40 °C carriage range needs a separate semi-solid bulk model; the liquid path is not run for that range.",
      internet: "Codex CXC 36-1987, printed p. 10, Table 1, Palm oil: storage and bulk shipments 32–40 °C, loading and discharge 50–55 °C. FOSFA Heating Recommendations, effective 1 July 2025, page A-8, Palm Oil: voyage 32–40 °C, discharge 50–55 °C. Captainslog Cargo Information Scheme, Palm oil, update 07/29/97: voyage 50–60 °C, discharge 50–60 °C. The page carriage value 35 °C is inside the Codex and FOSFA voyage range and outside the Captainslog voyage range. The page unloading value 50 °C is the Codex, FOSFA, and Captainslog discharge minimum.",
      tno: TNO_TABLE_I_MISSING + " HeatlossTNO records the same page values for palm oil; that record was not treated as an opened Table I."
    },
    tofa: {
      usedCarriage: null,
      usedUnloading: null,
      usedWhy: "No opened source gave a carriage or unloading temperature for this Forchem TOFA sample. The earlier unspecified fatty-acid values, carriage 35 °C and unloading 40 °C, were not copied onto TOFA.",
      internet: "FOSFA Heating Recommendations, revised and effective 1 July 2025, page A-8, was opened. It has no Tall Oil Fatty Acids or TOFA row. Aguilera et al. 2020 gives density and viscosity of the Forchem sample and does not give a carriage or unloading temperature.",
      tno: TNO_TABLE_I_MISSING + " The earlier HeatlossTNO fatty-acid record was not applied to TOFA."
    },
    pfad: {
      usedCarriage: null,
      usedUnloading: null,
      usedWhy: "FOSFA prints voyage and discharge ranges, not one carriage temperature and one unloading temperature. No single calculation temperature was chosen from those ranges. The earlier unspecified fatty-acid values, carriage 35 °C and unloading 40 °C, were not copied onto PFAD.",
      internet: "FOSFA Heating Recommendations, revised and effective 1 July 2025, opened PDF page 3, table page A-8, Palm Fatty Acid Distillate: voyage 45–50 °C, discharge 55–72 °C. Oo et al., ACS Omega 2022, opened: this PFAD sample was solid wax at 30 °C and liquid at 43 °C. Those phase observations are not carriage or unloading temperatures.",
      tno: TNO_TABLE_I_MISSING + " The earlier HeatlossTNO fatty-acid record was not applied to PFAD."
    },
    "oleic-acid": {
      usedCarriage: null,
      usedUnloading: null,
      usedWhy: "No opened source gave a carriage or unloading temperature for oleic acid. The earlier unspecified fatty-acid values, carriage 35 °C and unloading 40 °C, were not copied onto oleic acid.",
      internet: "FOSFA Heating Recommendations, revised and effective 1 July 2025, page A-8, was opened. It has no oleic-acid row. Palm Oil – High Oleic is a different cargo and was not used. Cedeño González et al. 1999 gives density and viscosity and does not give a carriage or unloading temperature.",
      tno: TNO_TABLE_I_MISSING + " The earlier HeatlossTNO fatty-acid record was not applied to oleic acid."
    },
    "palmitic-acid": {
      usedCarriage: null,
      usedUnloading: null,
      usedWhy: "No opened source gave a carriage or unloading temperature for palmitic acid. The earlier unspecified fatty-acid values, carriage 35 °C and unloading 40 °C, were not copied onto palmitic acid.",
      internet: "FOSFA Heating Recommendations, revised and effective 1 July 2025, page A-8, was opened. It has no palmitic-acid row. Cedeño González et al. 1999 gives density and viscosity and does not give a carriage or unloading temperature.",
      tno: TNO_TABLE_I_MISSING + " The earlier HeatlossTNO fatty-acid record was not applied to palmitic acid."
    },
    "stearic-acid": {
      usedCarriage: null,
      usedUnloading: null,
      usedWhy: "No opened source gave a carriage or unloading temperature for stearic acid. The earlier unspecified fatty-acid values, carriage 35 °C and unloading 40 °C, were not copied onto stearic acid.",
      internet: "FOSFA Heating Recommendations, revised and effective 1 July 2025, page A-8, was opened. It has no stearic-acid row. Palm Kernel Stearin and Palm Stearin are different cargoes and were not used. Cedeño González et al. 1999 gives density and viscosity and does not give a carriage or unloading temperature.",
      tno: TNO_TABLE_I_MISSING + " The earlier HeatlossTNO fatty-acid record was not applied to stearic acid."
    },
    glycerol: {
      usedCarriage: 25,
      usedUnloading: 40,
      usedWhy: "The calculation keeps the current page values, carriage 25 °C and unloading 40 °C. They were not replaced by the Captainslog range.",
      internet: "Captainslog Cargo Information Scheme, Glycerin, update 04/20/99: voyage 40–50 °C and discharge 40–50 °C. The page carriage value 25 °C is outside that range. The page unloading value 40 °C is the bottom of that range. Kosher crude glycerine on a separate Captainslog sheet is a different cargo and was not used.",
      tno: TNO_TABLE_I_MISSING + " HeatlossTNO records the same page values for glycerol; that record was not treated as an opened Table I."
    },
    diethanolamine: {
      usedCarriage: 35,
      usedUnloading: 40,
      usedWhy: "The calculation keeps the current page values, carriage 35 °C and unloading 40 °C. They were not replaced by the ambient transportation entries.",
      internet: "MIDSIS-TROCS diethanolamine record, opened: transportation temperature ambient, melting point 28 °C. 46 CFR Table 151.05, opened: diethanolamine temperature column Amb. Neither source gives a numeric carriage or unloading temperature. Chelora gives storage above about 40 °C for neat DEA; that is a storage note, not a voyage table, and was not used as the calculation temperature.",
      tno: TNO_TABLE_I_MISSING + " HeatlossTNO records the same page values for diethanolamine; that record was not treated as an opened Table I."
    },
    "propylene-glycol": {
      usedCarriage: 30,
      usedUnloading: 35,
      usedWhy: "The calculation keeps the current page values, carriage 30 °C and unloading 35 °C. They were not replaced.",
      internet: "Captainslog Cargo Information Scheme, Propylene glycol, update 08/02/97: voyage 25–35 °C and discharge 25–35 °C. The page carriage value 30 °C is inside that range. The page unloading value 35 °C is the top of that range.",
      tno: TNO_TABLE_I_MISSING + " HeatlossTNO records the same page values for propylene glycol; that record was not treated as an opened Table I."
    },
    creosote: {
      usedCarriage: 35,
      usedUnloading: 35,
      usedWhy: "The calculation keeps the current page values, carriage 35 °C and unloading 35 °C. They were not replaced.",
      internet: "American Creosoting Co. v. Deutsche Petroleum Aktien Gesellschaft, 28 F.2d 356 (D.N.J. 1928), opened: that charter required creosote kept at 90–100 °F during the voyage and fit for ready discharge. 90–100 °F is 32.2–37.8 °C. The page value 35 °C is inside that charter range. 46 CFR Table 151.05, opened: creosote temperature column Amb. The Cargo Handbook creosote page could not be opened (HTTP 403), so a Cargo Handbook temperature was not entered.",
      tno: TNO_TABLE_I_MISSING + " HeatlossTNO records the same page values for creosote; that record was not treated as an opened Table I."
    },
    molasses: {
      usedCarriage: 37,
      usedUnloading: 40,
      usedWhy: "The calculation keeps the current page values, carriage 37 °C and unloading 40 °C. The carriage value is provisional, editable, and inside the opened Framo voyage range. It was not replaced by the Captainslog 40 °C sheets or by the HeatlossTNO voyage record 25 °C.",
      internet: "Framo Services, General guidelines for molasses discharge, printed pp. 1–2: voyage 35–38 °C, maximum discharge 40 °C. Captainslog Molasses-beet, 04/20/99, and Molasses-cane, 07/29/97: voyage 40 °C and discharge 40 °C. Neither Captainslog sheet states Brix. HeatlossTNO records voyage 25 °C for molasses and attributes that record to TNO 174 M Table I. The TNO table itself was not opened, so 25 °C was not confirmed from the report and was not adopted.",
      tno: TNO_TABLE_I_MISSING + " HeatlossTNO records voyage 25 °C and unloading 40 °C for molasses. The calculation uses 37 °C and 40 °C, as stated above."
    },
    "sodium-hydroxide": {
      usedCarriage: 20,
      usedUnloading: 25,
      usedWhy: "The calculation keeps the current page values, carriage 20 °C and unloading 25 °C. The opened 50% caustic sheet was not applied to 35%.",
      internet: "Captainslog Cargo Information Scheme, Caustic Soda Solution 50%, update 04/22/99: voyage 35–45 °C and discharge 35–45 °C. That sheet is 50%, not 35%, and was not used. An opened numeric carriage or unloading temperature for 35% sodium hydroxide was not found.",
      tno: TNO_TABLE_I_MISSING + " HeatlossTNO records the same page values for sodium hydroxide 35%; that record was not treated as an opened Table I."
    },
    "crude-oil": {
      usedCarriage: 45,
      usedUnloading: 55,
      usedWhy: "The calculation keeps the current page values, carriage 45 °C and unloading 55 °C. Crude oil is not a TNO 174 M cargo in the HeatlossTNO record, and no single opened internet table gives these two numbers for the modelled crude.",
      internet: "NOAA AD00038, already used for the modelled crude, gives pour point −15 °C. That pour point is not a carriage temperature. The Standard Club cargo-oil heating PDF could not be opened (HTTP 403). Energy Institute HM 40 Annex B was not opened. No opened source gave crude-oil carriage 45 °C and unloading 55 °C.",
      tno: "Crude oil is not treated as a TNO 174 M Table I cargo. " + TNO_TABLE_I_MISSING
    },
    hfo: {
      usedCarriage: 50,
      usedUnloading: 60,
      usedWhy: "The calculation keeps the current page values, carriage 50 °C and unloading 60 °C. HFO is not a TNO 174 M cargo in the HeatlossTNO record, and no opened internet sheet gave these two numbers for NIST SRM 1619b.",
      internet: "NIST SRM 1619b pour point is 0 °C. That pour point is not a carriage temperature. A Framo HFO heating-design note was not opened as a PDF, so no 44 °C or 66 °C value was entered. No opened source gave HFO carriage 50 °C and unloading 60 °C.",
      tno: "HFO is not treated as a TNO 174 M Table I cargo. " + TNO_TABLE_I_MISSING
    }
  };

  const CP_SOURCE = {
    tallow: { kcal: 0.478, source: "NOAA CHRIS TLO, June 1999, section 9.21: liquid heat capacity 0.478 Btu/lb-°F from 190 to 260 °F. This is not an O-SB measurement. The stored specific heat 0.478 kcal/kg°C is that CHRIS figure. The printed range does not cover 50–80 °C." },
    "palm-oil": { kcal: 0.480, source: "The stored palm-oil specific heat is 0.480 kcal/kg°C, already in the cargo data. MPOB Palm Oil Engineering Bulletin 106 datasheet gives crude palm oil 0.483 kcal/kg°C at 45 °C and 0.486 at 50 °C. That MPOB table was not substituted for the stored value." },
    tofa: { kcal: null, source: "No opened source gave a specific heat for this Forchem TOFA sample. The earlier unspecified fatty-acid specific heat was not copied onto TOFA." },
    pfad: { kcal: null, source: "No opened source gave a specific heat for this PFAD sample. The earlier unspecified fatty-acid specific heat was not copied onto PFAD." },
    "oleic-acid": { kcal: null, source: "No opened source gave a specific heat for this oleic-acid sample. The earlier unspecified fatty-acid specific heat was not copied onto oleic acid." },
    "palmitic-acid": { kcal: null, source: "No opened source gave a specific heat for this palmitic-acid sample. The earlier unspecified fatty-acid specific heat was not copied onto palmitic acid." },
    "stearic-acid": { kcal: null, source: "No opened source gave a specific heat for this stearic-acid sample. The earlier unspecified fatty-acid specific heat was not copied onto stearic acid." },
    glycerol: { kcal: CP_KCAL.glycerol, source: "The stored glycerol specific heat is 2.49 kJ/kg°C divided by 4.1868, already in the cargo data as the HeatlossTNO value." },
    diethanolamine: { kcal: CP_KCAL.diethanolamine, source: "The stored diethanolamine specific heat is the HeatlossTNO interpolation already in the cargo data." },
    "propylene-glycol": { kcal: CP_KCAL["propylene-glycol"], source: "The stored propylene-glycol specific heat is the HeatlossTNO interpolation already in the cargo data." },
    creosote: { kcal: 0.400, source: "NOAA CHRIS CCT, June 1999, section 9.21: liquid heat capacity 0.400 Btu/lb-°F from 51 to 76 °F. The stored specific heat 0.400 kcal/kg°C is that CHRIS figure. The CHRIS table does not cover 35 °C." },
    molasses: { kcal: 0.5, source: "The stored molasses specific heat is 0.5 kcal/kg°C, already in the cargo data as the HeatlossTNO value. It is not a Brix-specific measurement." },
    "sodium-hydroxide": { kcal: CP_KCAL["sodium-hydroxide"], source: "The stored 35% sodium hydroxide specific heat is the HeatlossTNO interpolation already in the cargo data." },
    "crude-oil": { kcal: null, source: "Crude-oil specific heat uses the HeatlossTNO mineral-oil correlation already in the cargo data, evaluated at the carriage temperature." },
    hfo: { kcal: null, source: "HFO specific heat uses the HeatlossTNO mineral-oil correlation already in the cargo data, evaluated at the carriage temperature." }
  };

  function temperatureOf(id) {
    return TEMPERATURES[id] || null;
  }

  function specificHeatSource(id) {
    return CP_SOURCE[id] || null;
  }

  root.HeatLossCargoes = {
    CARGOS: CARGOS,
    cargoById: cargoById,
    missingFor: missingFor,
    propertiesAt: propertiesAt,
    mineralViscosityCs: mineralViscosityCs,
    phaseOf: phaseOf,
    palmProductOf: palmProductOf,
    TABLE_I_VISCOSITY_CS: TABLE_I_VISCOSITY_CS,
    temperatureOf: temperatureOf,
    specificHeatSource: specificHeatSource,
    TNO_TABLE_I_MISSING: TNO_TABLE_I_MISSING,
    tallowDensity: tallowDensity,
    tallowMuOsB: tallowMuOsB,
    tallowMuSmanalieva: tallowMuSmanalieva,
    tallowBeta: tallowBeta,
    TALLOW_SOLID_LAMBDA: 0.181,
    TALLOW_AKTAY_LAMBDA: 0.2014,
    TALLOW_REFERENCE_INTERFACE_C: 45,
    apoDensity: apoDensity,
    apoMu: apoMu,
    apoBeta: apoBeta,
    palmMushyLambda: palmMushyLambda,
    palmMushyIntegral: palmMushyIntegral,
    APO_MELTING_END_C: APO_MELTING_END_C,
    APO_CRYSTAL_ONSET_C: APO_CRYSTAL_ONSET_C,
    RBD_PALM_MELTED_C: RBD_PALM_MELTED_C,
    RBD_PALM_CRYSTAL_ONSET_C: RBD_PALM_CRYSTAL_ONSET_C,
    PALM_MUSHY_LAMBDA: PALM_MUSHY_LAMBDA,
    choiOkosFatK: choiOkosFatK,
    choiOkosFatIntegral: choiOkosFatIntegral,
    CHOI_OKOS_FAT_T_MIN: CHOI_OKOS_FAT_T_MIN,
    CHOI_OKOS_FAT_T_MAX: CHOI_OKOS_FAT_T_MAX,
    LEE_RED_PALM_OIL: TABLES["palm-oil"],
    tofaDensity: tofaDensity,
    tofaBeta: tofaBeta,
    tofaMu: tofaMu,
    pureAcidDensity: pureAcidDensity,
    pureAcidBeta: pureAcidBeta,
    pureAcidMuMPas: pureAcidMuMPas
  };
})(typeof window !== "undefined" ? window : globalThis);
