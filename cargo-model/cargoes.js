(function (root) {
  "use strict";

  // HeatlossTNO cargo list. Missing density, expansion, or viscosity is not invented.
  // cp and lambda stay on the HeatlossTNO sources unless a mineral correlation already supplies them.
  const KCAL_H_TO_W = 1.163;
  const CARGOS = [
    { id: "tallow", label: "Tallow", unloading: 55, voyage: 45 },
    { id: "palm-oil", label: "Palm oil", unloading: 50, voyage: 35 },
    { id: "fatty-acids", label: "Fatty acids", unloading: 40, voyage: 35 },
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
    "fatty-acids": 70,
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
    "fatty-acids": { value: 0.150, t: 50, source: "HeatlossTNO / NIST, representative decanoic acid" },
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
    "fatty-acids": (2.013 + (40 - 25) / 25 * (2.155 - 2.013)) / 4.1868,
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
      source: "Lee et al., Liquids 2025, 5, 13, Table 2, red palm oil, 0.1 MPa. Grade is red palm oil, not every palm oil. HeatlossTNO Table I palm viscosity is 35 cS at 40 °C and was not mixed into this curve."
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
      finding: "Goodrum, Geller and Adams, Biomass and Bioenergy 24 (2003): beef tallow is completely melted at 54.4 °C; the solid–liquid transition begins about 40–48 °C. DGF titer for tallow is 41–44 °C. These are not the same quantity. Default voyage temperature 45 °C is below complete melt.",
      solidBelow: 54.4,
      solidBelowName: "complete-melt temperature 54.4 °C (Goodrum et al.)",
      thickness: null,
      solidLambda: null
    },
    "palm-oil": {
      kind: "solid fat",
      finding: "Select palm oil, palm olein, or palm stearin. PORIM Bulletin 3, Tan, Ong and Oh, printed p. 23, Figure 3, gives separate slip points and separate solid-fat curves. A slip point is not complete melting. Solid-layer thickness and solid conductivity were not sourced.",
      solidBelow: null,
      thickness: null,
      solidLambda: null
    },
    "fatty-acids": {
      kind: "solid fat",
      finding: "The HeatlossTNO cargo is an unspecified fatty-acid blend. Pour point, melting range, and solid conductivity of that blend were not found. Oleic acid or PFAD was not substituted.",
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
      finding: "No sourced pour point, cloud point, or freezing point for the HeatlossTNO creosote was found.",
      solidBelow: null,
      thickness: null,
      solidLambda: null
    },
    molasses: {
      kind: "unknown",
      finding: "Molasses type and Brix are required. Framo Services, General guidelines for molasses discharge, printed pp. 1–2: voyage temperature 35–38 °C; maximum discharge temperature 40 °C. 40 °C is a maximum, not a minimum. The provisional voyage default 37 °C is inside the Framo voyage range and can be edited. No sourced pour point, cloud point, or freezing point was found. A solid layer was not applied.",
      solidBelow: null,
      thickness: null,
      solidLambda: null
    },
    "sodium-hydroxide": {
      kind: "freezing",
      finding: "Westlake and OxyChem publish freezing curves for caustic solutions, but neither sheet prints a numeric freezing point for 35% NaOH. A chart reading was not entered as a freezing point. No solid layer was applied.",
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

  function blockedMissing(id) {
    if (id === "tallow") {
      return [
        "Newtonian viscosity versus temperature (Goodrum et al. give a shear-thinning power law, and no shear rate was sourced)",
        "liquid density versus temperature for one named tallow sample"
      ];
    }
    if (id === "fatty-acids") {
      return [
        "density of the unspecified fatty-acid blend",
        "thermal expansion of the unspecified fatty-acid blend",
        "viscosity versus temperature of the unspecified fatty-acid blend"
      ];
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

  const PALM_PRODUCTS = {
    "palm-oil": {
      id: "palm-oil",
      label: "Palm oil",
      slip: 35.9,
      finding: "PORIM Bulletin 3, Tan, Ong and Oh, printed p. 23, Figure 3: palm oil slip point 35.9 °C. Palm olein is 23.0 °C and palm stearin is 51.4 °C on the same figure. Those slip points are not applied to this palm-oil choice. Figure 3 plots solid fat content against temperature; the paper does not print a solid-fat table. The palm-oil curve is still above the baseline after 35.9 °C and is drawn toward about 50 °C. Slip point is not complete melting. A tabulated solid-fat fraction, solid-layer thickness, and solid conductivity were not sourced, so a partially solid heat-loss number was not calculated."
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
    const missing = blockedMissing(id).slice();
    const mineral = !!MINERAL[id];
    const tabulated = !!TABLES[id];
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

  root.HeatLossCargoes = {
    CARGOS: CARGOS,
    cargoById: cargoById,
    missingFor: missingFor,
    propertiesAt: propertiesAt,
    mineralViscosityCs: mineralViscosityCs,
    phaseOf: phaseOf,
    palmProductOf: palmProductOf,
    TABLE_I_VISCOSITY_CS: TABLE_I_VISCOSITY_CS
  };
})(typeof window !== "undefined" ? window : globalThis);
