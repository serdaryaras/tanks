(function (root) {
  "use strict";

  // HeatlossTNO (https://github.com/serdaryaras/HeatlossTNO) kargo listesi ve
  // o depodaki özellikler. Eksik rho, beta, faz veya emisivite uydurulmaz.
  const KCAL_H_TO_W = 1.163;
  const CARGOS = [
    { id: "tallow", label: "Don yağı (tallow)", unloading: 55, voyage: 45 },
    { id: "palm-oil", label: "Palm yağı", unloading: 50, voyage: 35 },
    { id: "fatty-acids", label: "Yağ asitleri", unloading: 40, voyage: 35 },
    { id: "glycerol", label: "Gliserol", unloading: 40, voyage: 25 },
    { id: "diethanolamine", label: "Dietanolamin", unloading: 40, voyage: 35 },
    { id: "propylene-glycol", label: "Propilen glikol", unloading: 35, voyage: 30 },
    { id: "creosote", label: "Kreozot", unloading: 35, voyage: 35 },
    { id: "molasses", label: "Melas", unloading: 40, voyage: 25 },
    { id: "sodium-hydroxide", label: "Sodyum hidroksit, %35", unloading: 25, voyage: 20 },
    { id: "crude-oil", label: "Ham petrol", unloading: 55, voyage: 45 },
    { id: "hfo", label: "Ağır fuel oil (HFO)", unloading: 60, voyage: 50 }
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
    tallow: { value: 0.190, t: 35, source: "HeatlossTNO / ASHRAE 2006 Tablo 5, erimiş sığır yağı" },
    "palm-oil": { value: 0.1649, t: 40, source: "HeatlossTNO / Hoffmann vd. 2016" },
    "fatty-acids": { value: 0.150, t: 50, source: "HeatlossTNO / NIST, dekanoik asit temsil değeri" },
    glycerol: { value: 0.285, t: 25, source: "HeatlossTNO / NIST" },
    diethanolamine: { value: 0.2172, t: 40, source: "HeatlossTNO / Shokouhi vd. 2013" },
    "propylene-glycol": { value: 0.200, t: 25, source: "HeatlossTNO / NIST" },
    creosote: { value: 0.147, t: 25, source: "HeatlossTNO / NIST, kinolin vekili" },
    molasses: { value: 0.346, t: 30, source: "HeatlossTNO / ASHRAE 2006, %23 su" },
    "sodium-hydroxide": { value: (0.555 + (35 - 29.9) / (40.6 - 29.9) * (0.554 - 0.555)) * 1.163, t: 20, source: "HeatlossTNO / Riedel 1950, %35 NaOH" }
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

  function missingFor(id, overrides) {
    const extra = overrides || {};
    const missing = [];
    const mineral = !!MINERAL[id];
    if (!mineral && !(extra.rho > 0)) missing.push("yoğunluk ρ");
    if (!mineral && !(extra.beta > 0)) missing.push("ısıl genleşme β");
    if (!mineral && !(extra.viscosityCs > 0)) missing.push("sıcaklığa bağlı viskozite (HeatlossTNO yalnız 40 °C Tablo I değeri verir)");
    if (!mineral && !LAMBDA_SI[id] && !(extra.lambda > 0)) missing.push("ısıl iletkenlik λ");
    if (!mineral && CP_KCAL[id] == null && !(extra.cp > 0)) missing.push("özgül ısı cp");
    return missing;
  }

  function propertiesAt(id, tC, overrides) {
    const extra = overrides || {};
    const missing = missingFor(id, extra);
    if (missing.length) return { ok: false, missing: missing };
    if (MINERAL[id]) {
      const p = mineralAt(id, tC);
      const nu = (extra.viscosityCs > 0 ? extra.viscosityCs : mineralViscosityCs(id, tC)) * 1e-6;
      return {
        ok: true,
        rho: extra.rho > 0 ? extra.rho : p.rho,
        beta: extra.beta > 0 ? extra.beta : p.beta,
        cp: extra.cp > 0 ? extra.cp : p.cp,
        lambda: extra.lambda > 0 ? extra.lambda : p.lambda,
        nu: nu,
        mu: nu * (extra.rho > 0 ? extra.rho : p.rho),
        notes: ["Ham petrol ve HFO özellikleri HeatlossTNO mineral-oil bağıntılarından gelir."]
      };
    }
    const notes = [];
    if (!(extra.viscosityCs > 0)) {
      notes.push("Viskozite yalnız TNO 174 M Tablo I, 40 °C değeridir; HeatlossTNO sıcaklığa bağlı eğri vermez.");
    }
    const nu = (extra.viscosityCs > 0 ? extra.viscosityCs : TABLE_I_VISCOSITY_CS[id]) * 1e-6;
    const rho = extra.rho;
    return {
      ok: true,
      rho: rho,
      beta: extra.beta,
      cp: extra.cp > 0 ? extra.cp : CP_KCAL[id] * 4186.8,
      lambda: extra.lambda > 0 ? extra.lambda : LAMBDA_SI[id].value,
      nu: nu,
      mu: nu * rho,
      notes: notes
    };
  }

  root.HeatLossCargoes = {
    CARGOS: CARGOS,
    cargoById: cargoById,
    missingFor: missingFor,
    propertiesAt: propertiesAt,
    mineralViscosityCs: mineralViscosityCs
  };
})(typeof window !== "undefined" ? window : globalThis);
