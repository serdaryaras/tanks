(function (root) {
  "use strict";

  const G = 9.81;
  const SIGMA = 5.670374419e-8;
  const Cargoes = root.HeatLossCargoes;

  function num(value, fallback) {
    const n = Number(value);
    return Number.isFinite(n) ? n : fallback;
  }

  function kelvin(tC) { return tC + 273.15; }

  function lerp(x, x0, x1, y0, y1) {
    if (x1 === x0) return y0;
    return y0 + (x - x0) * (y1 - y0) / (x1 - x0);
  }

  // Engineering ToolBox, dry air, 1 atm, 250–375 K.
  // https://www.engineeringtoolbox.com/dry-air-properties-d_973.html
  const AIR_TABLE = [
    { t: -23.15, cp: 1003.1, mu: 1.599e-5, lambda: 0.02227, rho: 1.412 },
    { t: 1.85, cp: 1003.8, mu: 1.725e-5, lambda: 0.02428, rho: 1.284 },
    { t: 26.85, cp: 1004.9, mu: 1.846e-5, lambda: 0.02624, rho: 1.177 },
    { t: 51.85, cp: 1006.3, mu: 1.962e-5, lambda: 0.02816, rho: 1.086 },
    { t: 76.85, cp: 1008.2, mu: 2.075e-5, lambda: 0.03003, rho: 1.009 },
    { t: 101.85, cp: 1010.6, mu: 2.181e-5, lambda: 0.03186, rho: 0.9413 }
  ];

  function airProps(tC) {
    const rows = AIR_TABLE;
    const t = Math.min(rows[rows.length - 1].t, Math.max(rows[0].t, tC));
    let a = rows[0];
    let b = rows[1];
    for (let i = 0; i < rows.length - 1; i += 1) {
      if (rows[i].t <= t && t <= rows[i + 1].t) {
        a = rows[i];
        b = rows[i + 1];
        break;
      }
    }
    const rho = lerp(t, a.t, b.t, a.rho, b.rho);
    const mu = lerp(t, a.t, b.t, a.mu, b.mu);
    const lambda = lerp(t, a.t, b.t, a.lambda, b.lambda);
    const cp = lerp(t, a.t, b.t, a.cp, b.cp);
    return { rho: rho, mu: mu, nu: mu / rho, lambda: lambda, cp: cp, beta: 1 / kelvin(t), pr: mu * cp / lambda };
  }

  function seawaterDensity(t, sKg) {
    return (9.999e2 + 2.034e-2 * t - 6.162e-3 * t * t + 2.261e-5 * t * t * t - 4.657e-8 * t * t * t * t)
      + (8.020e2 * sKg - 2.001 * sKg * t + 1.677e-2 * sKg * t * t - 3.060e-5 * sKg * t * t * t - 1.613e-5 * sKg * sKg * t * t);
  }

  // Sharqawy, Lienhard, Zubair 2010, Desalination and Water Treatment 16:354–380.
  function seawaterProps(tC, salinityGkg) {
    const t = tC;
    const sKg = salinityGkg / 1000;
    const sG = salinityGkg;
    const rho = seawaterDensity(t, sKg);
    const Tk = kelvin(t);
    const A = 5.328 - 9.76e-2 * sG + 4.04e-4 * sG * sG;
    const B = -6.913e-3 + 7.351e-4 * sG - 3.15e-6 * sG * sG;
    const C = 9.6e-6 - 1.927e-6 * sG + 8.23e-9 * sG * sG;
    const D = 2.5e-9 + 1.666e-9 * sG - 7.125e-12 * sG * sG;
    const cp = (A + B * Tk + C * Tk * Tk + D * Tk * Tk * Tk) * 1000;
    const muW = 4.2844e-5 + 1 / (0.157 * Math.pow(t + 64.993, 2) - 91.296);
    const visA = 1.541 + 1.998e-2 * t - 9.52e-5 * t * t;
    const visB = 7.974 - 7.561e-2 * t + 4.724e-4 * t * t;
    const mu = muW * (1 + visA * sKg + visB * sKg * sKg);
    const logK = Math.log10(240 + 0.0002 * sG)
      + 0.434 * (2.3 - (343.5 + 0.037 * sG) / Tk)
      * Math.pow(1 - Tk / (647 + 0.03 * sG), 0.333);
    const lambda = Math.pow(10, logK) / 1000;
    const dt = 0.05;
    const rho2 = seawaterDensity(t + dt, sKg);
    const beta = Math.max(1e-6, -(rho2 - rho) / (rho * dt));
    return { rho: rho, mu: mu, nu: mu / rho, lambda: lambda, cp: cp, beta: beta, pr: mu * cp / lambda };
  }

  function rayleigh(props, dT, L) {
    if (!(L > 0) || !(Math.abs(dT) > 0)) return 0;
    const gr = G * props.beta * Math.abs(dT) * L * L * L / (props.nu * props.nu);
    return gr * props.pr;
  }

  function churchillChu(ra, pr) {
    // Churchill and Chu 1975, IJHMT 18:1323–1329. Incropera Eq. 9.26 states this form for all Ra.
    // Cengel also calls it applicable over the entire Rayleigh range. Some tables list Ra < 10^12.
    if (!(ra > 0) || !(pr > 0)) return { ok: false, reason: "Vertical outer-film Rayleigh number could not be formed." };
    const nu = Math.pow(0.825 + 0.387 * Math.pow(ra, 1 / 6) / Math.pow(1 + Math.pow(0.492 / pr, 9 / 16), 8 / 27), 2);
    return { ok: true, nu: nu, source: "Churchill and Chu 1975; Incropera Eq. 9.26, stated for all Ra" };
  }

  const HORIZONTAL_RANGES_CHECKED = "Ranges checked and not used outside their stated limits: Cengel, Heat and Mass Transfer, Table 9-1, Eqs. 9-22 to 9-24, L = A/p: hot-up or cold-down Nu = 0.54 Ra^1/4 for 10^4–10^7 and Nu = 0.15 Ra^1/3 for 10^7–10^11; hot-down or cold-up Nu = 0.27 Ra^1/4 for 10^5–10^11. Incropera, Fundamentals of Heat and Mass Transfer, 7th ed., printed p. 610, Eqs. 9.30 and 9.31: 10^4 < Ra_L < 10^7 and 10^7 < Ra_L < 10^11; Eq. 9.32 Nu = 0.52 Ra_L^1/5 for 10^4 < Ra_L < 10^9. Lienhard, A Heat Transfer Textbook, 6th ed., §8.4: Raithby and Hollands Eq. 8.35 consistent with data up to Ra_L = 2×10^11, and the text says it probably goes higher, which is not a stated range; Fujii and Imura Eq. 8.38 for 10^6 ≤ Ra_L < 10^9 and, for nearly horizontal plates, through Ra_L < 10^11. Holman, Heat Transfer, Table 7-1: upper surface of a heated plate 2×10^4–8×10^5 and 10^6–10^11; lower surface of a heated plate 10^5–10^11. Jaffer, Thermo 3 (2023) 148–175, compared with data spanning Ra < 10^12. No opened source stated a horizontal-plate range covering this Rayleigh number, so no coefficient was applied.";

  function horizontalExternal(ra, hotUpperOrColdLower) {
    // Cengel Table 9-1 and Incropera 7th ed. Eqs. 9.30–9.32, L = A/P, film temperature.
    // Hot-up / cold-down uses the McAdams forms inside the Cengel ranges.
    // Hot-down / cold-up uses Cengel Eq. 9-24, whose stated range is 10^5–10^11.
    if (hotUpperOrColdLower) {
      if (ra >= 1e4 && ra < 1e7) {
        return {
          ok: true,
          nu: 0.54 * Math.pow(ra, 0.25),
          formula: "Nu = 0.54 Ra^1/4",
          source: "Cengel, Heat and Mass Transfer, Table 9-1, Eq. 9-22, upper surface of a hot plate or lower surface of a cold plate, 10^4–10^7, L = A/p. Same form as Incropera 7th ed. Eq. 9.30.",
          page: "Cengel Table 9-1, Eq. 9-22",
          range: "10^4 ≤ Ra ≤ 10^7"
        };
      }
      if (ra >= 1e7 && ra <= 1e11) {
        return {
          ok: true,
          nu: 0.15 * Math.pow(ra, 1 / 3),
          formula: "Nu = 0.15 Ra^1/3",
          source: "Cengel, Heat and Mass Transfer, Table 9-1, Eq. 9-23, upper surface of a hot plate or lower surface of a cold plate, 10^7–10^11, L = A/p. Same form as Incropera 7th ed. Eq. 9.31.",
          page: "Cengel Table 9-1, Eq. 9-23",
          range: "10^7 ≤ Ra ≤ 10^11"
        };
      }
      return { ok: false, reason: "Horizontal-plate Rayleigh number " + ra.toExponential(3) + " is outside the sourced hot-up / cold-down ranges. Cengel Eq. 9-23 was not extended past 10^11. " + HORIZONTAL_RANGES_CHECKED };
    }
    if (ra >= 1e5 && ra <= 1e11) {
      return {
        ok: true,
        nu: 0.27 * Math.pow(ra, 0.25),
        formula: "Nu = 0.27 Ra^1/4",
        source: "Cengel, Heat and Mass Transfer, Table 9-1, Eq. 9-24, lower surface of a hot plate or upper surface of a cold plate, 10^5–10^11, L = A/p.",
        page: "Cengel Table 9-1, Eq. 9-24",
        range: "10^5 ≤ Ra ≤ 10^11"
      };
    }
    return { ok: false, reason: "Horizontal-plate Rayleigh number " + ra.toExponential(3) + " is outside the sourced hot-down / cold-up ranges. Cengel Eq. 9-24 was not extended past 10^11. " + HORIZONTAL_RANGES_CHECKED };
  }

  function cavityVertical(ra, pr, aspectHB) {
    const group = ra * pr / (0.2 + pr);
    if (aspectHB >= 1 && aspectHB < 2) {
      if (pr < 1e-3 || pr > 1e5 || group < 1e3) return { ok: false, reason: "Vertical cavity is outside the Catton range." };
      return { ok: true, nu: 0.18 * Math.pow(group, 0.29), source: "Catton, Budisa 2023 Eq. 9.1 / Pachis A.14" };
    }
    if (aspectHB >= 2 && aspectHB <= 10) {
      if (pr > 1e5 || ra < 1e3 || ra > 1e10) return { ok: false, reason: "Vertical cavity is outside the Catton range." };
      return { ok: true, nu: 0.22 * Math.pow(group, 0.28) * Math.pow(aspectHB, -0.25), source: "Catton, Budisa 2023 Eq. 9.2 / Pachis A.13" };
    }
    return { ok: false, reason: "Vertical cavity aspect ratio H/B is outside the Catton range 1 to 10." };
  }

  function cavityHorizontalHeatedBelow(ra, pr) {
    if (ra < 3e5 || ra > 7e9) return { ok: false, reason: "Horizontal cavity heated from below is outside the Globe–Dropkin range." };
    return { ok: true, nu: 0.069 * Math.pow(ra, 1 / 3) * Math.pow(pr, 0.074), source: "Pachis 2018 A.22 Globe–Dropkin" };
  }

  function hollands(ra) {
    if (!(ra < 1e8)) return { ok: false, reason: "Hollands horizontal-cavity correlation requires Ra < 10^8." };
    const a = Math.max(0, 1 - 1708 / Math.max(ra, 1e-9));
    const b = Math.max(0, Math.pow(ra, 1 / 3) / 18 - 1);
    return { ok: true, nu: 1 + 1.44 * a + b, source: "Budisa 2023 Eq. 10 / Pachis A.23 Hollands" };
  }

  function radiationH(t1C, t2C, eps) {
    return radiationTwo(t1C, t2C, eps, eps);
  }

  function radiationTwo(t1C, t2C, eps1, eps2) {
    const t1 = kelvin(t1C);
    const t2 = kelvin(t2C);
    const denom = 1 / eps1 + 1 / eps2 - 1;
    return SIGMA * (t1 + t2) * (t1 * t1 + t2 * t2) / denom;
  }

  // Hölling and Herwig, dissertation, Hamburg 2006, Eq. 5.28–5.30.
  // Table 5.2 compares this explicit form for 10^5 ≤ Ra ≤ 10^15.
  // The temperature-profile data cover 0.71 ≤ Pr ≤ 5.4, with no Prandtl effect seen.
  function hollingHerwig(ra, pr) {
    if (!(ra >= 1e5 && ra <= 1e15)) {
      return { ok: false, reason: "Hölling–Herwig Eq. 5.28 is compared only for 10^5 ≤ Ra ≤ 10^15." };
    }
    if (!(pr >= 0.71 && pr <= 5.4)) {
      return { ok: false, reason: "Hölling–Herwig Eq. 5.28 was not applied because the film Prandtl number " + pr.toPrecision(4) + " is outside the opened data range 0.71 ≤ Pr ≤ 5.4." };
    }
    const hCoef = 3.43 - 14.94 / Math.pow(ra, 0.25);
    const denom = (0.1 / 2) * Math.log((0.078 / 16) * Math.pow(ra, 1.323)) + 2 * hCoef;
    if (!(denom > 0)) return { ok: false, reason: "Hölling–Herwig Eq. 5.28 denominator could not be formed." };
    return {
      ok: true,
      nu: Math.pow(ra, 1 / 3) / Math.pow(denom, 4 / 3),
      formula: "Nu = Ra^(1/3) / [(G/2) ln((0.078/16) Ra^1.323) + 2 H]^(4/3), G = 0.1, H = 3.43 − 14.94/Ra^(1/4)",
      source: "Hölling and Herwig, Rayleigh-Bénard convection, dissertation, University of Hamburg, 2006, printed pp. 78–79, Eqs. 5.28–5.30. Table 5.2 compares the explicit form with the implicit form for 10^5 ≤ Ra ≤ 10^15. Characteristic length is the plate spacing. The opened temperature-profile data cover 0.71 ≤ Pr ≤ 5.4.",
      page: "Hölling 2006, printed pp. 78–79, Eqs. 5.28–5.30",
      range: "10^5 ≤ Ra ≤ 10^15 and 0.71 ≤ Pr ≤ 5.4"
    };
  }

  function ullageCavityNu(ra, pr, aspectBH) {
    // Characteristic length is ullage height. Madanan 2019 Eq. 5.1 is not used:
    // the opened fit is for 1.85e6 ≤ Ra ≤ 1.04e11, Pr ≈ 0.74, and aspect ratios 1, 3, 6 and 10.
    if (ra < 1e8) {
      const holl = hollands(ra);
      if (!holl.ok) return holl;
      holl.formula = "Nu = 1 + 1.44 [1 − 1708/Ra] + [(Ra^(1/3)/18) − 1], brackets floored at 0";
      holl.page = "Pachis 2018, Eq. A.23, Hollands";
      holl.range = "Ra < 10^8";
      holl.source = "Pachis 2018 §A.1.5 Eq. A.23, Hollands et al., horizontal enclosure, Ra < 10^8. Properties at the average of the free-surface and deck-underside temperatures. Characteristic length is the ullage height.";
      return holl;
    }
    if (ra >= 3e5 && ra <= 7e9) {
      const gd = cavityHorizontalHeatedBelow(ra, pr);
      if (!gd.ok) return gd;
      gd.formula = "Nu = 0.069 Ra^(1/3) Pr^0.074";
      gd.page = "Pachis 2018, Eq. A.22, Globe–Dropkin";
      gd.range = "3×10^5 ≤ Ra ≤ 7×10^9";
      gd.source = "Pachis 2018 §A.1.5 Eq. A.22, Globe and Dropkin, horizontal cavity heated from below, 3×10^5 ≤ Ra ≤ 7×10^9. Properties at the average of the top and bottom wall. Characteristic length is the ullage height. Hollands Eq. A.23 was not used because Ra is not below 10^8.";
      return gd;
    }
    const hh = hollingHerwig(ra, pr);
    if (hh.ok) {
      hh.source += " Hollands Eq. A.23 and Globe–Dropkin Eq. A.22 were not used because the calculated Rayleigh number is outside their stated ranges. Madanan and Goldstein 2019, Nu = 0.067 Ra^0.330, was opened and not used: the stated fit is 1.85×10^6 ≤ Ra ≤ 1.04×10^11, Pr ≈ 0.74, and the experiments used aspect ratios 1, 3, 6 and 10. This ullage aspect ratio breadth/height is " + aspectBH.toFixed(1) + ".";
      return hh;
    }
    return {
      ok: false,
      reason: "Ullage Rayleigh number " + ra.toExponential(3) + " is outside every opened ullage range: Hollands Pachis Eq. A.23 for Ra < 10^8; Globe–Dropkin Pachis Eq. A.22 for 3×10^5 ≤ Ra ≤ 7×10^9; Hölling–Herwig 2006 Eq. 5.28 for 10^5 ≤ Ra ≤ 10^15 and 0.71 ≤ Pr ≤ 5.4. Madanan and Goldstein 2019 Nu = 0.067 Ra^0.330 was opened for 1.85×10^6 ≤ Ra ≤ 1.04×10^11 and aspect ratios 1, 3, 6 and 10, and was not used because the ullage aspect ratio breadth/height is " + aspectBH.toFixed(1) + ". " + hh.reason
    };
  }

  function propLine(props, tEval, label) {
    if (!props) return "";
    const parts = [label + " at " + Number(tEval).toFixed(2) + " °C"];
    if (props.rho != null) parts.push("rho " + Number(props.rho).toPrecision(5) + " kg/m3");
    if (props.mu != null) parts.push("mu " + Number(props.mu).toPrecision(5) + " Pa s");
    if (props.nu != null) parts.push("nu " + Number(props.nu).toPrecision(5) + " m2/s");
    if (props.lambda != null) parts.push("lambda " + Number(props.lambda).toPrecision(5) + " W/mK");
    if (props.cp != null) parts.push("cp " + Number(props.cp).toPrecision(5) + " J/kgK");
    if (props.beta != null) parts.push("beta " + Number(props.beta).toPrecision(4) + " 1/K");
    if (props.pr != null) parts.push("Pr " + Number(props.pr).toPrecision(4));
    return parts.join(", ");
  }

  function cargoVerticalFilm(propsBulk, propsFilm, propsWall, dT, L) {
    if (!(Math.abs(dT) > 1e-9)) return { ok: true, h: 0, nu: 0, ra: 0, source: "equal temperature", formula: "equal temperature", page: "" };
    const raFilm = rayleigh(propsFilm, dT, L);
    const raBulk = rayleigh({
      beta: propsBulk.beta,
      nu: propsBulk.nu,
      pr: propsBulk.pr
    }, dT, L);
    if (propsWall && raBulk > 1e4 && raBulk < 1e9 && propsBulk.nu > 0 && propsWall.nu > 0) {
      const nu = 0.662 * Math.pow(raBulk, 0.25) * Math.pow(propsBulk.nu / propsWall.nu, 0.21);
      return {
        ok: true, h: nu * propsFilm.lambda / L, nu: nu, ra: raBulk,
        formula: "Nu = 0.662 (Gr Pr)^0.25 (nu_bulk / nu_wall)^0.21",
        source: "Akagi 1966, cooled tank wall, Eq. 7. Stated range Gr Pr about 10^4 to 10^9. Properties other than the viscosity ratio at the film temperature.",
        page: "Akagi 1966 Eq. 7",
        range: "10^4 < Ra_bulk < 10^9"
      };
    }
    if (raFilm > 0 && raFilm < 1e8) {
      const nu = 0.652 * Math.pow(raFilm, 0.25);
      return {
        ok: true, h: nu * propsFilm.lambda / L, nu: nu, ra: raFilm,
        formula: "Nu = 0.652 Ra^0.25",
        source: "TNO 86 M Eq. 1, laminar vertical. Used only for Ra_film < 10^8, and only when Akagi Eq. 7 is outside its bulk Rayleigh range.",
        page: "TNO 86 M Eq. 1",
        range: "Ra_film < 10^8"
      };
    }
    if (raFilm >= 1e8) {
      const nu = 0.129 * Math.pow(raFilm, 1 / 3);
      return {
        ok: true, h: nu * propsFilm.lambda / L, nu: nu, ra: raFilm,
        formula: "Nu = 0.129 Ra^(1/3)",
        source: "TNO 86 M Eq. 2, turbulent vertical. Used for Ra_film >= 10^8 when Akagi Eq. 7 is outside its bulk Rayleigh range.",
        page: "TNO 86 M Eq. 2",
        range: "Ra_film >= 10^8"
      };
    }
    return { ok: false, reason: "Cargo-side Rayleigh number could not be formed." };
  }

  const SHARQAWY_RANGE = "Sharqawy, Lienhard and Zubair, Desalination and Water Treatment 16 (2010) 354–380. Density Eq. (8): 0 < t < 180 °C and 0 < S < 0.16 kg/kg. Specific heat Eq. (9): 273.15 < T < 453.15 K and 0 < S < 180 g/kg. Thermal conductivity Eq. (13): 0 < t < 180 °C and 0 < S < 160 g/kg. Viscosity Eq. (22): 0 < t < 180 °C and 0 < S < 0.15 kg/kg. The calculation uses the intersection of the equations actually evaluated: 0 < temperature < 180 °C and 0 < salinity < 150 g/kg.";

  const UNESCO_FREEZE = "Fofonoff and Millard, Algorithms for computation of fundamental properties of seawater, Unesco Technical Papers in Marine Science 44 (1983), section 5, printed pp. 29–30. Formula proposed by Millero (Millero and Leung, 1976) from measurements by Doherty and Kester (1974), adopted by JPOTS (Unesco Report No. 28, 1978, Annex 6): tf = a0 S + a1 S^(3/2) + a2 S^2 + b p, with a0 = −0.0575, a1 = 1.710523×10^−3, a2 = −2.154996×10^−4, b = −7.53×10^−4. S is practical salinity and p is pressure in decibars. Surface pressure p = 0 was used. The formula is valid for practical salinity 4–40 at atmospheric pressure. The UNESCO table gives tf = −1.922 °C at S = 35 and p = 0. The entered salinity in g/kg is used as that practical-salinity argument.";

  function seawaterFreezingC(salinity) {
    const s = Number(salinity);
    return -0.0575 * s + 1.710523e-3 * Math.pow(s, 1.5) - 2.154996e-4 * s * s;
  }

  function freezingStop(tSea, salinity) {
    if (!Number.isFinite(tSea) || !Number.isFinite(salinity)) return null;
    if (!(salinity >= 4 && salinity <= 40)) {
      if (tSea <= 0) {
        return "Entered seawater temperature " + tSea + " °C is at or below 0 °C, and salinity " + salinity + " g/kg is outside the UNESCO freezing-point range 4–40. A freezing point was not invented, ice thickness was not invented, and liquid-seawater properties were not applied. " + UNESCO_FREEZE;
      }
      return null;
    }
    const tf = seawaterFreezingC(salinity);
    if (tSea < tf) {
      return "The sea is below the freezing point. Entered seawater temperature " + tSea + " °C is below the sourced freezing point " + tf.toFixed(3) + " °C at salinity " + salinity + " g/kg. Liquid-seawater properties were not applied. Ice thickness and ice conductivity were not invented. Formula: tf = −0.0575 S + 1.710523×10^−3 S^(3/2) − 2.154996×10^−4 S^2, with p = 0. Source: " + UNESCO_FREEZE;
    }
    return null;
  }

  function sharqawyStop(tSea, salinity, tFilm) {
    if (!Number.isFinite(tSea) || !(tSea > 0 && tSea < 180)) {
      return "Entered seawater temperature " + tSea + " °C is outside the cited Sharqawy range. " + SHARQAWY_RANGE;
    }
    if (!Number.isFinite(salinity) || !(salinity > 0 && salinity < 150)) {
      return "Entered salinity " + salinity + " g/kg is outside the cited Sharqawy range. " + SHARQAWY_RANGE;
    }
    if (tFilm != null && !(tFilm > 0 && tFilm < 180)) {
      return "Seawater film temperature " + Number(tFilm).toFixed(2) + " °C is outside the cited Sharqawy range. " + SHARQAWY_RANGE;
    }
    return null;
  }

  function flatPlateWind(re, pr) {
    if (!(pr > 0.6)) {
      return { ok: false, reason: "Air Prandtl number " + pr.toPrecision(4) + " is not above 0.60. Cengel Chapter 7 Eq. 7-19 states the laminar flat-plate relation for Pr > 0.60. Incropera 7th ed. Eq. 7.38 states 0.6 ≤ Pr ≤ 60." };
    }
    if (re > 0 && re < 5e5) {
      return {
        ok: true,
        nu: 0.664 * Math.pow(re, 0.5) * Math.pow(pr, 1 / 3),
        formula: "Nu = 0.664 Re_L^0.5 Pr^(1/3)",
        source: "Cengel, Heat and Mass Transfer: A Practical Approach, Chapter 7, printed p. 374, Eq. 7-21, average laminar flat plate, Re_L < 5×10^5. The local laminar relation Eq. 7-19 is stated for Pr > 0.60. Properties at the film temperature, Chapter 7 printed p. 371.",
        page: "Cengel Chapter 7, printed p. 374, Eq. 7-21",
        range: "Re_L < 5×10^5 and Pr > 0.60"
      };
    }
    if (re >= 5e5 && re <= 1e8 && pr >= 0.6 && pr <= 60) {
      return {
        ok: true,
        nu: (0.037 * Math.pow(re, 0.8) - 871) * Math.pow(pr, 1 / 3),
        formula: "Nu = (0.037 Re_L^0.8 − 871) Pr^(1/3)",
        source: "Incropera, Fundamentals of Heat and Mass Transfer, 7th edition, printed pp. 444–445, Eq. 7.38, mixed laminar and turbulent flat plate. For transition Reynolds number 5×10^5 the constant A is 871. Stated range 0.6 ≤ Pr ≤ 60 and Re_x,c ≤ Re_L ≤ 10^8. Properties at the film temperature, Eq. 7.2. Cengel Eq. 7-24 has the same formula but states an upper Reynolds number of 10^7; that Cengel limit was not extended. Radiation is not included in this convection coefficient.",
        page: "Incropera 7th edition, printed pp. 444–445, Eq. 7.38",
        range: "5×10^5 ≤ Re_L ≤ 10^8 and 0.6 ≤ Pr ≤ 60"
      };
    }
    return {
      ok: false,
      reason: "Flat-plate Reynolds number " + re.toExponential(3) + " and Prandtl number " + pr.toPrecision(4) + " are outside the sourced ranges: Cengel Eq. 7-21 for Re_L < 5×10^5, and Incropera 7th ed. Eq. 7.38 for 5×10^5 ≤ Re_L ≤ 10^8 and 0.6 ≤ Pr ≤ 60. No coefficient was extended past the stated range."
    };
  }

  function whiteCf(re) {
    const ln = Math.log(0.06 * re);
    return 0.455 / (ln * ln);
  }

  function lienhardLocalSt(re, pr) {
    const half = whiteCf(re) / 2;
    return half / (1 + 12.7 * (Math.pow(pr, 2 / 3) - 1) * Math.sqrt(half));
  }

  function bottomForcedAboveIncropera(reL, pr, props, speed, length) {
    // Used only above the Incropera Eq. 7.38 limit. Eq. 7.38 and Cengel Eq. 7-24 are not extended.
    if (!(pr >= 0.6)) {
      return { ok: false, reason: "Seawater Prandtl number " + pr.toPrecision(4) + " is below 0.6. Lienhard 6th ed. Eq. 6.58 is stated for Pr ≥ 0.6, and Eq. 6.111 is stated for Pr ≥ 0.5." };
    }
    if (!(reL > 1e8)) {
      return { ok: false, reason: "The Lienhard high-Reynolds bottom film was not applied because the Reynolds number is not above 10^8." };
    }
    const reCr = 5e5;
    const xCr = reCr * props.nu / speed;
    if (!(xCr > 0 && xCr < length)) {
      return { ok: false, reason: "The laminar leading length could not be formed for the bottom outer film." };
    }
    // Lienhard Eq. 6.58 local laminar Nu_x = 0.332 Re_x^0.5 Pr^(1/3), Pr ≥ 0.6.
    // Integrated from the leading edge to Re = 5×10^5, Eq. 6.65 gives Nu_avg = 0.664 Re^0.5 Pr^(1/3).
    const nuLam = 0.664 * Math.pow(reCr, 0.5) * Math.pow(pr, 1 / 3);
    const intLam = nuLam * props.lambda;
    const steps = 2000;
    const dx = (length - xCr) / steps;
    let intTurb = 0;
    for (let i = 0; i < steps; i += 1) {
      const x = xCr + (i + 0.5) * dx;
      const reX = speed * x / props.nu;
      const st = lienhardLocalSt(reX, pr);
      const hLocal = st * props.rho * props.cp * speed;
      intTurb += hLocal * dx;
    }
    const h = (intLam + intTurb) / length;
    if (!(h > 0)) return { ok: false, reason: "The bottom outer heat-transfer coefficient could not be formed." };
    return {
      ok: true,
      nu: h * length / props.lambda,
      h: h,
      formula: "Eq. 6.111 St = Nux/(Rex Pr) = (Cf/2) / [1 + 12.7 (Pr^(2/3) − 1) sqrt(Cf/2)], with Eq. 6.102 Cf = 0.455 / [ln(0.06 Re_x)]^2; plate average h = (1/L) ∫ h_x dx from Eq. 6.119, laminar leading length from Eq. 6.58",
      source: "Bottom outer surface above Re 10^8. Lienhard and Lienhard, A Heat Transfer Textbook, 6th edition, version 6.00, 19 April 2024, Phlogiston Press. Printed p. 322, Eq. 6.102: White Cf = 0.455 / [ln(0.06 Re_x)]^2, stated with 1–2% accuracy for any Re_x in a turbulent boundary layer on a flat plate. Printed p. 325, Eq. 6.111: local turbulent Reynolds–Colburn analogy, Pr ≥ 0.5, used with Eq. 6.102 to calculate the local heat-transfer coefficient. Stated for smooth walls, zero or mild pressure gradient, and uniform wall temperature or uniform heat flux. The textbook states that Eq. 6.111 agrees with data for water and for high-Pr oils. Characteristic length for the local coefficient is the distance x from the leading edge. Printed p. 334, Eq. 6.119: the average coefficient is the length integral of the local coefficient. Laminar local coefficient from printed p. 306, Eq. 6.58, Nu_x = 0.332 Re_x^0.5 Pr^(1/3), Pr ≥ 0.6. Free-stream turbulence intensity was not entered, so the transition Reynolds numbers Rel and Reu were not entered; transition is taken at Re_x = 5×10^5, the same transition used by the lower-Reynolds flat-plate method on this page. Example 6.7 evaluates water properties at the film temperature and applies Eqs. 6.102 and 6.111 to a ship hull in ocean water. Fluid is seawater. Incropera Eq. 7.38 and Cengel Eq. 7-24 were not extended past their stated Reynolds limits. Bottom roughness was not entered; the smooth-wall correlation was used. ln is the natural logarithm, as in the textbook example Cf = 0.003232 at Re_x = 2.371×10^6.",
      page: "Lienhard and Lienhard, A Heat Transfer Textbook, 6th edition, 2024, printed pp. 306, 322, 325 and 334, Eqs. 6.58, 6.102, 6.111 and 6.119",
      range: "Eq. 6.102: turbulent flat plate, any Re_x. Eq. 6.111: Pr ≥ 0.5. Eq. 6.58: laminar, Pr ≥ 0.6. Used only when the plate Reynolds number is above the Incropera Eq. 7.38 limit of 10^8."
    };
  }

  function filmPropsCargo(id, tFilm, tBulk, tWall, overrides) {
    const film = Cargoes.propertiesAt(id, tFilm, overrides);
    const bulk = Cargoes.propertiesAt(id, tBulk, overrides);
    const wall = Cargoes.propertiesAt(id, tWall, overrides);
    if (!film.ok) return film;
    if (!bulk.ok) return bulk;
    film.pr = film.mu * film.cp / film.lambda;
    bulk.pr = bulk.mu * bulk.cp / bulk.lambda;
    if (!wall.ok) {
      if (id === "tallow" || id === "palm-oil") {
        return { ok: true, film: film, bulk: bulk, wall: null, wallReason: wall.reason || (wall.missing && wall.missing.join(", ")) };
      }
      return wall;
    }
    wall.pr = wall.mu * wall.cp / wall.lambda;
    return { ok: true, film: film, bulk: bulk, wall: wall };
  }

  function outerH(kind, orientation, tWall, tAmb, L, salinity, wind) {
    if (Math.abs(tWall - tAmb) < 1e-9) return { ok: true, h: 0, source: "equal temperature", formula: "equal temperature", evalT: tAmb, propsText: "" };
    const tf = 0.5 * (tWall + tAmb);
    if (kind === "sea") {
      const frozen = freezingStop(tAmb, salinity);
      if (frozen) return { ok: false, reason: frozen };
      const stop = sharqawyStop(tAmb, salinity, tf);
      if (stop) return { ok: false, reason: stop };
    }
    if (kind === "air" && (tf < AIR_TABLE[0].t || tf > AIR_TABLE[AIR_TABLE.length - 1].t)) {
      return { ok: false, reason: "Air film temperature " + tf.toFixed(2) + " °C is outside the dry-air table −23.15 to 101.85 °C (Engineering ToolBox, 1 atm, 250–375 K). The table was not extrapolated." };
    }
    const props = kind === "sea" ? seawaterProps(tf, salinity) : airProps(tf);
    const propsText = propLine(props, tf, kind === "sea" ? "Seawater properties, Sharqawy Eqs. 8, 9, 13 and 22" : "Dry-air properties, Engineering ToolBox table");
    if (kind === "air") {
      if (!wind || wind.speed == null || !Number.isFinite(wind.speed)) {
        return { ok: false, reason: "Wind speed is missing. Air-side surfaces were not calculated as still air. Enter a wind speed, or enter 0 to use still-air natural convection." };
      }
      if (wind.speed < 0) return { ok: false, reason: "Wind speed cannot be negative." };
      if (wind.speed > 0) {
        const length = wind.flowLength > 0 ? wind.flowLength : L;
        const re = wind.speed * length / props.nu;
        const forced = flatPlateWind(re, props.pr);
        if (!forced.ok) return { ok: false, reason: forced.reason + " Calculated Reynolds number " + re.toExponential(3) + " at wind speed " + wind.speed + " m/s and flow length " + length.toFixed(2) + " m." };
        return {
          ok: true,
          h: forced.nu * props.lambda / length,
          re: re,
          formula: forced.formula,
          source: forced.source + " The entered value is wind speed, not ship-plus-wind relative speed. Ship speed was not entered. Wind direction was not entered; the flow length is the cargo-region length for the sides and deck, and the cargo breadth if an end were exposed to wind.",
          page: forced.page,
          range: forced.range,
          evalT: tf,
          propsText: propsText,
          length: length
        };
      }
    }
    const ra = rayleigh(props, tWall - tAmb, L);
    let corr;
    if (orientation === "vertical") corr = churchillChu(ra, props.pr);
    else if (orientation === "hot-up") corr = horizontalExternal(ra, true);
    else corr = horizontalExternal(ra, false);
    if (!corr.ok) {
      corr.ra = ra;
      corr.reason = (corr.reason || "") + " Calculated Rayleigh number " + ra.toExponential(3) + ".";
      return corr;
    }
    const still = kind === "air" ? " Wind speed was entered as 0, so this air film uses still-air natural convection." : "";
    return {
      ok: true,
      h: corr.nu * props.lambda / L,
      ra: ra,
      formula: corr.formula || corr.source,
      source: (corr.source || "") + still + (kind === "sea" ? " " + SHARQAWY_RANGE : " Air properties from the Engineering ToolBox dry-air table."),
      page: corr.page || corr.source,
      range: corr.range || "",
      provisional: false,
      evalT: tf,
      propsText: propsText
    };
  }

  function plateR(thicknessM, lambdaSteel) {
    return thicknessM / lambdaSteel;
  }

  function splitVertical(y0, y1, draft) {
    const wetTop = Math.min(y1, Math.max(y0, draft));
    const wet = Math.max(0, wetTop - y0);
    const dry = Math.max(0, y1 - Math.max(y0, draft));
    return { wet: wet, dry: dry, height: y1 - y0 };
  }

  function plateLength(area, length, breadth) {
    const perimeter = 2 * (length + breadth);
    return perimeter > 0 ? area / perimeter : 1e-6;
  }

  function areasFromModel(model, draft, fill) {
    const env = model.envelope;
    const L = env.L;
    const cargoB = env.cargoBreadth;
    const cargoH = env.cargoHeight;
    const dbH = env.dbHeight;
    const fillH = cargoH * Math.min(1, Math.max(0, fill));
    const liquidTop = dbH + fillH;
    const side = splitVertical(dbH, dbH + cargoH, draft);
    const sideLiquidTop = Math.min(dbH + cargoH, liquidTop);
    const sideLiquid = splitVertical(dbH, sideLiquidTop, draft);
    const sideUllageH = Math.max(0, dbH + cargoH - sideLiquidTop);
    const ullageSplit = splitVertical(sideLiquidTop, dbH + cargoH, draft);
    const endOuter = splitVertical(0, env.D, draft);
    const deckArea = L * cargoB;
    const bottomArea = L * cargoB;
    return {
      portLiquidWet: { area: L * sideLiquid.wet, length: Math.max(sideLiquid.wet, 1e-6), orientation: "vertical" },
      portLiquidDry: { area: L * sideLiquid.dry, length: Math.max(sideLiquid.dry, 1e-6), orientation: "vertical" },
      starboardLiquidWet: { area: L * sideLiquid.wet, length: Math.max(sideLiquid.wet, 1e-6), orientation: "vertical" },
      starboardLiquidDry: { area: L * sideLiquid.dry, length: Math.max(sideLiquid.dry, 1e-6), orientation: "vertical" },
      portUllage: { area: L * sideUllageH, length: Math.max(sideUllageH, 1e-6), orientation: "vertical" },
      starboardUllage: { area: L * sideUllageH, length: Math.max(sideUllageH, 1e-6), orientation: "vertical" },
      portUllageWet: { area: L * ullageSplit.wet, length: Math.max(ullageSplit.wet, 1e-6), orientation: "vertical" },
      portUllageDry: { area: L * ullageSplit.dry, length: Math.max(ullageSplit.dry, 1e-6), orientation: "vertical" },
      starboardUllageWet: { area: L * ullageSplit.wet, length: Math.max(ullageSplit.wet, 1e-6), orientation: "vertical" },
      starboardUllageDry: { area: L * ullageSplit.dry, length: Math.max(ullageSplit.dry, 1e-6), orientation: "vertical" },
      ullageH: sideUllageH,
      ullageSplit: ullageSplit,
      bottom: { area: bottomArea, length: Math.max(plateLength(bottomArea, L, cargoB), 1e-6), orientation: "hot-down", wet: draft > 0 },
      deck: { area: deckArea, length: Math.max(plateLength(deckArea, L, cargoB), 1e-6), orientation: "hot-up" },
      forward: { area: cargoB * cargoH, length: cargoH, orientation: "vertical" },
      aft: { area: cargoB * cargoH, length: cargoH, orientation: "vertical" },
      endOuterWet: { area: env.B * endOuter.wet, length: Math.max(endOuter.wet, 1e-6) },
      endOuterDry: { area: env.B * endOuter.dry, length: Math.max(endOuter.dry, 1e-6) },
      sideSplit: side,
      liquidSplit: sideLiquid,
      fillH: fillH,
      ullageHeight: Math.max(0, cargoH - fillH),
      liquidTop: liquidTop,
      endOuter: endOuter
    };
  }

  function spanningBridgeH(members, ids, area, gap, lambdaSteel) {
    if (!(area > 0) || !(gap > 0)) return 0;
    let steelArea = 0;
    ids.forEach(function (id) {
      const m = members.find(function (item) { return item.id === id; });
      if (!m || !m.present) return;
      const span = m.height_m || 0;
      if (span + 1e-6 < gap) return;
      steelArea += (m.placedCount || m.count || 0) * m.thickness_m * span;
    });
    return (steelArea / area) * lambdaSteel / gap;
  }

  function solveSeries(args) {
    let tInner = args.tInnerStart != null ? args.tInnerStart : 0.5 * (args.tHot + args.tCold);
    let tOuter = 0.5 * (args.tHot + args.tCold);
    let last = null;
    for (let i = 0; i < 50; i += 1) {
      const cargo = args.cargoH(tInner);
      if (!cargo.ok) return cargo;
      const outer = args.outerH(tOuter);
      if (!outer.ok) return outer;
      let hGap = 0;
      let gapNote = "single wall";
      let gapResult = null;
      if (args.gap) {
        const gap = args.gap(tInner, tOuter);
        if (!gap.ok) return gap;
        hGap = gap.h;
        gapNote = gap.note;
        gapResult = gap;
      }
      const rCargo = cargo.h > 0 ? 1 / cargo.h : 0;
      const rIn = plateR(args.tIn, args.lambdaSteel);
      const rGap = args.gap ? (hGap > 0 ? 1 / hGap : 1e12) : 0;
      const rOut = plateR(args.tOut, args.lambdaSteel);
      const rFilm = outer.h > 0 ? 1 / outer.h : 0;
      const rTot = rCargo + rIn + rGap + rOut + rFilm;
      if (!(rTot > 0)) return { ok: false, reason: "Thermal resistance could not be formed." };
      const q = (args.tHot - args.tCold) / rTot;
      const tInnerNew = args.tHot - q * rCargo;
      const tOuterNew = args.tCold + q * rFilm;
      last = {
        ok: true,
        qFlux: q,
        U: 1 / rTot,
        tInner: tInnerNew,
        tOuter: tOuterNew,
        hCargo: cargo.h,
        hOuter: outer.h,
        hGap: hGap,
        cargoSource: cargo.source,
        outerSource: outer.source,
        gapNote: gapNote,
        raCargo: cargo.ra,
        raOuter: outer.ra,
        trace: [traceFrom(cargo, "Cargo-side film"), traceFrom(outer, "Outer film"), gapResult ? traceFrom(gapResult, "Gap") : null].filter(Boolean)
      };
      if (Math.abs(tInnerNew - tInner) < 0.02 && Math.abs(tOuterNew - tOuter) < 0.02) break;
      tInner = 0.5 * (tInner + tInnerNew);
      tOuter = 0.5 * (tOuter + tOuterNew);
    }
    return last;
  }

  function plateThickness(model, id, fallback) {
    const plate = model.plates.find(function (p) { return p.id === id; });
    return plate && plate.thickness_m > 0 ? plate.thickness_m : fallback;
  }

  function solidLayerStop(phase, tWall, tCargo) {
    if (!phase) return null;
    if (phase.sfcUntabulated) {
      return phase.finding + " Inner wall " + Number(tWall).toFixed(2) + " °C, cargo " + Number(tCargo).toFixed(2) + " °C. This surface was stopped. Missing: tabulated solid-fat fraction at these temperatures, solid-layer thickness, and solid conductivity.";
    }
    if (phase.solidObservedAtOrBelow != null && phase.liquidPresentedAtOrAbove != null) {
      if (tWall <= phase.solidObservedAtOrBelow) {
        return "A solid layer is indicated on this surface because the inner wall " + Number(tWall).toFixed(2) + " °C is at or below the Cavalcanti Table 37 solid observation 40 °C for O-SB. Solid-layer thickness was not sourced. Solid conductivity for this O-SB layer was not sourced. ASHRAE beef-fat rows at 2 °C and −9 °C were not adopted as that conductivity. The liquid-only result was not reported as the surface heat loss. This surface is Unavailable.";
      }
      if (tWall < phase.liquidPresentedAtOrAbove) {
        return "Inner wall " + Number(tWall).toFixed(2) + " °C is between the Cavalcanti O-SB solid observation 40 °C and the Table 16 minimum liquid temperature 50 °C. The phase state of O-SB in that interval was not printed. 50 °C is not a freezing temperature. Solid-layer thickness and solid conductivity were not sourced. This surface is Unavailable.";
      }
      return null;
    }
    if (phase.solidBelow == null) return null;
    if (!(tCargo > phase.solidBelow)) {
      return "Cargo temperature is not above the sourced " + phase.solidBelowName + ". A liquid calculation was not applied.";
    }
    if (tWall < phase.solidBelow) {
      return "A solid layer is indicated because the inner wall is below the sourced " + phase.solidBelowName + ". Layer thickness is missing, so this surface was stopped. Solid conductivity was not used to invent a thickness.";
    }
    return null;
  }

  const TALLOW_SOLID_LAMBDA = 0.181;
  const TALLOW_AKTAY_LAMBDA = 0.2014;
  const TALLOW_REFERENCE_INTERFACE_C = 45;
  const TALLOW_EPS_CARGO_UPPER = 1;

  function tallowInterfaceC(input) {
    const entered = num(input && input.tallowInterfaceC, NaN);
    return Number.isFinite(entered) ? entered : TALLOW_REFERENCE_INTERFACE_C;
  }

  function tallowFilmC(tBulk, tInterface) {
    return 0.5 * (tBulk + tInterface);
  }

  function tallowSolidNote() {
    return "Solid-layer conductivity 0.181 W/(m·K) is the literature reference value from Umar et al. 2018, Table 2, printed p. 526, and Astika et al. 2021, Table 2, printed p. 20 (0.1810 W/(m·K)). It was not measured on Cavalcanti O-SB. Aktay 2025, Table 7, printed p. 41, beef fat 0.2014 W/(m·K) is a comparison value only, because the opened thesis does not clearly state the measurement temperature and phase. Aktay is not the calculation conductivity.";
  }

  const APO_REFERENCE_INTERFACE_C = Cargoes.APO_MELTING_END_C;

  function palmApoSelected(cargoId, overrides) {
    return cargoId === "palm-oil" && overrides && overrides.palmProduct === "palm-oil";
  }

  function palmInterfaceC(input) {
    const entered = num(input && input.palmInterfaceC, NaN);
    return Number.isFinite(entered) ? entered : APO_REFERENCE_INTERFACE_C;
  }

  function palmFilmC(tBulk, tInterface) {
    return 0.5 * (tBulk + tInterface);
  }

  function palmBottomModelOf(overrides) {
    const chosen = overrides && overrides.palmBottomModel;
    if (chosen === "ashrae-fat" || chosen === "okafor" || chosen === "auto") return chosen;
    return "auto";
  }

  function palmBottomMethodLabel(method) {
    if (method === "ashrae-fat") return "ASHRAE general fat model";
    if (method === "okafor") return "Okafor palm-oil conductivity, 25–75 °C";
    return "Automatic: Okafor if the mushy layer stays at or above 25 °C, otherwise ASHRAE general fat model";
  }

  function palmDeckRadiationOf(overrides) {
    const chosen = overrides && overrides.palmDeckRadiation;
    if (chosen === "spectral" || chosen === "conservative") return chosen;
    return "conservative";
  }

  function palmMushyNote() {
    return "Mushy-layer conductivity is the Okafor et al. palm-oil effective conductivity of semi-solid palm oil, not a pure solid phase and not the APO sample. Printed preprint p. 19: 0.181 W/(m·K) at 25 °C and 0.163 W/(m·K) at 75 °C. Intermediate Figure 9 readings used for piecewise linear interpolation: 0.1745 at 35 °C, 0.1691 at 45 °C, 0.1668 at 55 °C and 0.1644 at 65 °C. Below 25 °C there is no verified conductivity. Tallow solid conductivity 0.181 W/(m·K) is a tallow value and is not reused as a constant palm conductivity.";
  }

  function palmAshraeNote() {
    return "ASHRAE general fat model. Mushy-layer conductivity uses the Choi–Okos fat-component correlation printed in the 2018 ASHRAE Handbook—Refrigeration (SI), Chapter 19, Table 1, printed p. 19.1: k = 0.18071 − 2.7604×10^−4 T − 1.7749×10^−7 T², T in °C, k in W/(m·K), printed range −40 ≤ T ≤ 150 °C. The same handbook example on printed p. 19.11 uses 2.7604×10^−3 and prints kf = 0.2908 W/(m·K) at −40 °C. Phinney 2017 states that the 10^−3 fat group coefficient is an error and that the coefficient should be 10^−4. The calculation keeps Table 1. This is not an Okafor extrapolation and not a palm-oil sample measurement. The result is a sourced general fat-model result, not a palm-oil experimental verification. The Okafor 25–75 °C path remains a separate option.";
  }

  function palmBandFraction(tC) {
    const T = tC + 273.15;
    const c2 = 1.4388;
    const nu1 = 600;
    const nu2 = 4100;
    function integrand(x) {
      if (x < 1e-8) return x * x;
      if (x > 80) return 0;
      return x * x * x / Math.expm1(x);
    }
    const x1 = c2 * nu1 / T;
    const x2 = c2 * nu2 / T;
    const n = 20000;
    const h = (x2 - x1) / n;
    let sum = 0.5 * (integrand(x1) + integrand(x2));
    for (let i = 1; i < n; i += 1) sum += integrand(x1 + i * h);
    return (sum * h) / (Math.pow(Math.PI, 4) / 15);
  }

  function palmSpectralUnavailable(tCargo) {
    const band = palmBandFraction(tCargo);
    return "Spectral deck model is Unavailable. Wang, Tan, Ma and Liu, Applied Optics 56 (2017) 5156–5163, Figure 3 and Equation 10 could not be opened, so n and κ were not digitized and no spectral emissivity was invented. The cited measured band is 600–4100 cm^−1. At cargo temperature " + Number(tCargo).toFixed(2) + " °C that band covers " + (band * 100).toFixed(2) + "% of blackbody emission. A band fraction is not a total emissivity. 0.92 was not used as a total emissivity. Crude-oil 0.95 was not copied. A real total emissivity needs the missing long-wave optical data or a direct total-emissivity measurement. The conservative radiation option, εcargo = 1, remains available as a physical radiation upper bound.";
  }

  function palmCarriageStop(tCargo) {
    if (tCargo >= 32 && tCargo <= 40) {
      return "Cargo temperature " + Number(tCargo).toFixed(2) + " °C is inside the Codex CXC 36-1987 carriage range 32–40 °C. That range is a semi-solid bulk cargo. A separate model is required. The liquid path was not run.";
    }
    return null;
  }

  function solveLinear(matrix, rhs) {
    const n = rhs.length;
    const a = matrix.map(function (row, i) { return row.slice().concat([rhs[i]]); });
    for (let col = 0; col < n; col += 1) {
      let pivot = col;
      for (let row = col + 1; row < n; row += 1) {
        if (Math.abs(a[row][col]) > Math.abs(a[pivot][col])) pivot = row;
      }
      if (!(Math.abs(a[pivot][col]) > 1e-14)) return null;
      if (pivot !== col) {
        const tmp = a[col];
        a[col] = a[pivot];
        a[pivot] = tmp;
      }
      const div = a[col][col];
      for (let j = col; j <= n; j += 1) a[col][j] /= div;
      for (let row = 0; row < n; row += 1) {
        if (row === col) continue;
        const factor = a[row][col];
        for (let j = col; j <= n; j += 1) a[row][j] -= factor * a[col][j];
      }
    }
    return a.map(function (row) { return row[n]; });
  }

  function radiosityNetFlux(surfaces, view) {
    // Howell and Siegel, NASA SP-164 Vol. 2, printed p. 72, Eqs. 3-6 and 3-7.
    // qo,k - (1 - eps_k) * sum_j F_k-j qo,j = eps_k * sigma * T_k^4
    const n = surfaces.length;
    const matrix = [];
    const rhs = [];
    for (let k = 0; k < n; k += 1) {
      const row = [];
      for (let j = 0; j < n; j += 1) {
        row.push((k === j ? 1 : 0) - (1 - surfaces[k].eps) * view[k][j]);
      }
      matrix.push(row);
      rhs.push(surfaces[k].eps * SIGMA * Math.pow(kelvin(surfaces[k].tC), 4));
    }
    const qo = solveLinear(matrix, rhs);
    if (!qo) return null;
    return surfaces.map(function (surface, k) {
      let incident = 0;
      for (let j = 0; j < n; j += 1) incident += view[k][j] * qo[j];
      const qNetLoss = qo[k] - incident;
      return { qo: qo[k], qNetLoss: qNetLoss, qReceived: -qNetLoss };
    });
  }

  function rectanglePoints(kind, L, B, H, nL, nB, nH) {
    const pts = [];
    if (kind === "liquid" || kind === "deck") {
      const z = kind === "liquid" ? 0 : H;
      const nz = kind === "liquid" ? 1 : -1;
      for (let i = 0; i < nL; i += 1) {
        for (let j = 0; j < nB; j += 1) {
          pts.push({
            x: (i + 0.5) * L / nL,
            y: -B / 2 + (j + 0.5) * B / nB,
            z: z,
            nx: 0, ny: 0, nz: nz,
            area: (L / nL) * (B / nB)
          });
        }
      }
    } else if (kind === "port" || kind === "starboard") {
      const y = kind === "port" ? -B / 2 : B / 2;
      const ny = kind === "port" ? 1 : -1;
      for (let i = 0; i < nL; i += 1) {
        for (let k = 0; k < nH; k += 1) {
          pts.push({
            x: (i + 0.5) * L / nL,
            y: y,
            z: (k + 0.5) * H / nH,
            nx: 0, ny: ny, nz: 0,
            area: (L / nL) * (H / nH)
          });
        }
      }
    } else {
      const x = kind === "aft" ? 0 : L;
      const nx = kind === "aft" ? 1 : -1;
      for (let j = 0; j < nB; j += 1) {
        for (let k = 0; k < nH; k += 1) {
          pts.push({
            x: x,
            y: -B / 2 + (j + 0.5) * B / nB,
            z: (k + 0.5) * H / nH,
            nx: nx, ny: 0, nz: 0,
            area: (B / nB) * (H / nH)
          });
        }
      }
    }
    return pts;
  }

  function viewFactorRectangles(fromPts, toPts) {
    // NASA SP-164 Vol. 2, chapter 2: the configuration factor is the fraction of diffuse radiation leaving one surface that reaches the other, obtained by integration.
    let weighted = 0;
    let area = 0;
    fromPts.forEach(function (a) {
      let local = 0;
      toPts.forEach(function (b) {
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const dz = b.z - a.z;
        const r2 = dx * dx + dy * dy + dz * dz;
        if (!(r2 > 1e-12)) return;
        const r = Math.sqrt(r2);
        const cosA = (a.nx * dx + a.ny * dy + a.nz * dz) / r;
        const cosB = -(b.nx * dx + b.ny * dy + b.nz * dz) / r;
        if (cosA > 0 && cosB > 0) local += cosA * cosB * b.area / (Math.PI * r2);
      });
      weighted += local * a.area;
      area += a.area;
    });
    return area > 0 ? weighted / area : 0;
  }

  function ullageViewMatrix(L, B, H) {
    const kinds = ["liquid", "deck", "port", "starboard", "aft", "forward"];
    const nL = 10;
    const nB = 6;
    const nH = 3;
    const pts = kinds.map(function (kind) { return rectanglePoints(kind, L, B, H, nL, nB, nH); });
    const view = kinds.map(function () { return kinds.map(function () { return 0; }); });
    for (let i = 0; i < kinds.length; i += 1) {
      let rowSum = 0;
      for (let j = 0; j < kinds.length; j += 1) {
        if (i === j) continue;
        view[i][j] = Math.max(0, viewFactorRectangles(pts[i], pts[j]));
        rowSum += view[i][j];
      }
      if (rowSum > 0) {
        for (let j = 0; j < kinds.length; j += 1) view[i][j] /= rowSum;
      }
    }
    return { kinds: kinds, view: view };
  }

  function traceFrom(part, role) {
    if (!part) return null;
    return {
      role: role,
      formula: part.formula || part.source || "",
      source: part.source || "",
      page: part.page || "",
      range: part.range || "",
      provisional: !!part.provisional,
      evalT: part.evalT,
      propsText: part.propsText || "",
      ra: part.ra,
      re: part.re,
      h: part.h
    };
  }

  function calculate(input) {
    const model = input.model;
    const draft = num(input.draft, NaN);
    const tAir = num(input.tAir, NaN);
    const tSea = num(input.tSea, NaN);
    const cargoId = input.cargoId;
    const cargo = Cargoes.cargoById(cargoId);
    const tCargo = num(input.tCargo, cargo ? cargo.voyage : NaN);
    const fill = input.fill === "" || input.fill == null ? NaN : num(input.fill, NaN);
    const salinity = num(input.salinity, 35);
    const lambdaSteel = num(input.lambdaSteel, 52);
    const emissivity = num(input.emissivity, NaN);
    const coilDistanceMm = num(input.coilDistanceMm, 200);
    const overrides = input.overrides || {};
    const tFwd = num(input.tFwd, NaN);
    const tAft = num(input.tAft, NaN);
    const windSpeed = input.windSpeed === "" || input.windSpeed == null ? NaN : num(input.windSpeed, NaN);
    const shipSpeed = input.shipSpeed === "" || input.shipSpeed == null ? NaN : num(input.shipSpeed, NaN);
    const warnings = [];
    const missing = [];
    const phase = Cargoes.phaseOf(cargoId, overrides);

    if (!Number.isFinite(draft)) missing.push("draft");
    if (!Number.isFinite(tAir)) missing.push("air temperature");
    if (!Number.isFinite(tSea)) missing.push("sea temperature");
    if (!cargo) missing.push("cargo");
    if (!Number.isFinite(tCargo)) missing.push("cargo temperature");
    if (!Number.isFinite(fill)) missing.push("fill");
    else if (!(fill > 0 && fill <= 0.98)) missing.push("fill above 98%");

    const tempsEqual = Number.isFinite(tCargo) && Number.isFinite(tAir) && Number.isFinite(tSea)
      && Number.isFinite(tFwd) && Number.isFinite(tAft)
      && Math.abs(tCargo - tAir) < 1e-9 && Math.abs(tCargo - tSea) < 1e-9
      && Math.abs(tCargo - tFwd) < 1e-9 && Math.abs(tCargo - tAft) < 1e-9;

    const fillForAreas = Number.isFinite(fill) && fill > 0 && fill <= 0.98 ? fill : 0.98;
    const areas = model ? areasFromModel(model, Number.isFinite(draft) ? draft : 0, fillForAreas) : null;
    const env = model ? model.envelope : null;
    const members = model ? model.members : [];

    if (Number.isFinite(fill) && fill > 0.98) {
      return {
        ok: false,
        complete: false,
        reason: "Fill is above 98%. A typed or calculated fill above 98% was rejected and was not used.",
        missing: ["fill at or below 98%"],
        cargoId: cargoId,
        cargoLabel: cargo ? cargo.label : "",
        surfaces: [],
        totalKw: null,
        partialKw: null,
        areas: null,
        warnings: warnings.concat(phase ? [phase.finding] : []),
        phaseFinding: phase ? phase.finding : ""
      };
    }

    if (tempsEqual && areas && Number.isFinite(fill) && fill > 0 && fill <= 0.98) {
      const zeroSurfaces = [
        { id: "port-wet", label: "Port side, seawater", area: areas.portLiquidWet.area, qKw: 0, status: "equal temperature", wet: true },
        { id: "port-dry", label: "Port side, air", area: areas.portLiquidDry.area, qKw: 0, status: "equal temperature", wet: false },
        { id: "starboard-wet", label: "Starboard side, seawater", area: areas.starboardLiquidWet.area, qKw: 0, status: "equal temperature", wet: true },
        { id: "starboard-dry", label: "Starboard side, air", area: areas.starboardLiquidDry.area, qKw: 0, status: "equal temperature", wet: false },
        { id: "bottom", label: "Bottom", area: areas.bottom.area, qKw: 0, status: "equal temperature" },
        { id: "deck", label: "Deck", area: areas.deck.area, qKw: 0, status: "equal temperature" },
        { id: "forward", label: "Forward bulkhead / forward compartment", area: areas.forward.area, qKw: 0, status: "equal temperature" },
        { id: "aft", label: "Aft bulkhead / aft compartment", area: areas.aft.area, qKw: 0, status: "equal temperature" }
      ];
      if (areas.portUllage.area > 1e-6) {
        zeroSurfaces.push(
          { id: "port-ullage-wet", label: "Port ullage, seawater", area: areas.portUllageWet.area, qKw: 0, status: "equal temperature", wet: true },
          { id: "port-ullage-dry", label: "Port ullage, air", area: areas.portUllageDry.area, qKw: 0, status: "equal temperature", wet: false },
          { id: "starboard-ullage-wet", label: "Starboard ullage, seawater", area: areas.starboardUllageWet.area, qKw: 0, status: "equal temperature", wet: true },
          { id: "starboard-ullage-dry", label: "Starboard ullage, air", area: areas.starboardUllageDry.area, qKw: 0, status: "equal temperature", wet: false }
        );
      }
      return {
        ok: true,
        complete: true,
        cargoId: cargoId,
        cargoLabel: cargo ? cargo.label : "",
        surfaces: zeroSurfaces,
        totalKw: 0,
        partialKw: 0,
        areas: areas,
        warnings: ["Cargo, air, sea, and both compartment air temperatures are equal; heat loss is zero."],
        phaseFinding: phase ? phase.finding : "",
        missing: []
      };
    }

    const propMissing = cargo ? Cargoes.missingFor(cargoId, Object.assign({}, overrides, { temperatureC: tCargo })) : ["cargo"];
    if (!(emissivity > 0 && emissivity < 1)) missing.push("painted-steel emissivity");
    const blocked = missing.concat(propMissing);

    function blockedResult(reason) {
      return {
        ok: false,
        complete: false,
        reason: reason,
        missing: blocked,
        cargoId: cargoId,
        cargoLabel: cargo ? cargo.label : "",
        surfaces: [],
        totalKw: null,
        partialKw: null,
        areas: areas,
        warnings: warnings.concat(phase ? [phase.finding] : []),
        phaseFinding: phase ? phase.finding : ""
      };
    }

    if (Number.isFinite(fill) && fill > 0.98) {
      return blockedResult("Fill is above 98%. A typed or calculated fill above 98% was rejected and was not used.");
    }
    if (blocked.length) {
      return blockedResult("Missing input or property: " + blocked.join(", ") + ".");
    }

    const palmApo = palmApoSelected(cargoId, overrides);
    if (palmApo) {
      const carriageStop = palmCarriageStop(tCargo);
      if (carriageStop) return blockedResult(carriageStop + " " + (phase ? phase.finding : ""));
    }
    const bulkProps = Cargoes.propertiesAt(cargoId, tCargo, overrides);
    if (!bulkProps.ok && cargoId !== "tallow") {
      const why = (bulkProps.missing && bulkProps.missing.join(", ")) || bulkProps.reason || "cargo properties";
      return blockedResult("Cargo properties could not be evaluated: " + why + ".");
    }
    if (cargoId !== "tallow" && !palmApo && phase && !phase.sfcUntabulated && phase.solidBelow != null && !(tCargo > phase.solidBelow) && (phase.kind === "solid fat" || phase.kind === "freezing")) {
      return blockedResult("Cargo temperature is not above the sourced " + phase.solidBelowName + ". " + phase.finding);
    }

    const tInSide = plateThickness(model, "sideInnerHull", 0.01);
    const tOutSide = plateThickness(model, "sideShell", 0.012);
    const tInBot = plateThickness(model, "innerBottom", 0.01);
    const tOutBot = plateThickness(model, "bottomShell", 0.012);
    const tDeck = plateThickness(model, "deckPlate", 0.01);
    const tBulk = plateThickness(model, "endBulkheads", 0.01);
    const tEnd = plateThickness(model, "sideShell", 0.012);
    const stagnantM = coilDistanceMm > 0 ? 0.75 * coilDistanceMm / 1000 : 0;

    const surfaces = [];
    function addSurface(row) { surfaces.push(row); }

    function cargoVertical(tWall, length) {
      const tFilm = 0.5 * (tCargo + tWall);
      const packed = filmPropsCargo(cargoId, tFilm, tCargo, tWall, overrides);
      if (!packed.ok) return { ok: false, reason: packed.reason || (packed.missing && packed.missing.join(", ")) || "Cargo properties could not be evaluated at the film temperature." };
      const film = cargoVerticalFilm(packed.bulk, packed.film, packed.wall, tCargo - tWall, length);
      if (!film.ok) return film;
      film.evalT = tFilm;
      const gr = film.ra && packed.film.pr ? film.ra / packed.film.pr : null;
      film.propsText = [
        propLine(packed.film, tFilm, "Cargo film properties"),
        propLine(packed.bulk, tCargo, "Cargo bulk properties"),
        packed.wall ? propLine(packed.wall, tWall, "Cargo wall properties") : ("Wall properties were not evaluated. " + (packed.wallReason || "")),
        gr != null && Number.isFinite(gr) ? ("Gr " + gr.toExponential(3) + ", Pr " + Number(packed.film.pr).toPrecision(4) + ", Ra " + Number(film.ra).toExponential(3) + ", Nu " + Number(film.nu).toPrecision(4)) : "",
        packed.film.source || (packed.film.notes && packed.film.notes.join(" ")) || ""
      ].filter(Boolean).join(". ");
      if (cargoId === "tallow") {
        film.provisional = true;
        film.source = (film.source || "") + " Tallow reference calculation. " + ((packed.film.notes && packed.film.notes.join(" ")) || "");
      }
      if (palmApoSelected(cargoId, overrides)) {
        film.provisional = true;
        film.source = (film.source || "") + " APO crude-palm-oil reference calculation. Newtonian behaviour for natural convection is a model assumption. Viscosity was measured at 28 s^-1. " + ((packed.film.notes && packed.film.notes.join(" ")) || "");
      }
      return film;
    }

    function cargoHorizontal(tWall, length) {
      if (!(Math.abs(tCargo - tWall) > 1e-9)) return { ok: true, h: 0, source: "equal temperature", ra: 0 };
      const tFilm = 0.5 * (tCargo + tWall);
      const packed = filmPropsCargo(cargoId, tFilm, tCargo, tWall, overrides);
      if (!packed.ok) return { ok: false, reason: packed.reason || (packed.missing && packed.missing.join(", ")) || "Cargo properties could not be evaluated at the film temperature." };
      const ra = rayleigh(packed.film, tCargo - tWall, length);
      // Deck underside is a cold surface facing down, so the cargo sees the lower surface of a cold plate.
      const corr = horizontalExternal(ra, true);
      if (!corr.ok) {
        return { ok: false, reason: "Deck cargo-side horizontal liquid film: " + corr.reason + " Calculated Rayleigh number " + ra.toExponential(3) + ". TNO 86 M also notes that tank horizontal walls impede free end flow." };
      }
      return {
        ok: true,
        h: corr.nu * packed.film.lambda / length,
        ra: ra,
        formula: corr.formula,
        source: corr.source + ". TNO 86 M notes that tank horizontal walls impede free end flow, so this external-plate correlation is an approximation.",
        page: corr.page,
        range: corr.range,
        provisional: false,
        evalT: tFilm,
        propsText: propLine(packed.film, tFilm, "Cargo film properties") + ". " + (packed.film.source || "")
      };
    }

    function shipBottomOuter(tWall) {
      if (!areas.bottom.wet) {
        return { ok: false, reason: "The bottom is not in seawater. The bottom outer surface uses ship speed through water. A dry-bottom outer method was not substituted." };
      }
      if (!Number.isFinite(shipSpeed)) {
        return { ok: false, reason: "Ship speed is missing. The bottom outer surface was not calculated. Enter ship speed through water. Wind speed is a separate input and was not used as ship speed." };
      }
      if (shipSpeed < 0) return { ok: false, reason: "Ship speed through water cannot be negative." };
      if (shipSpeed === 0) {
        return { ok: false, reason: "Ship speed through water is 0. A still-water coefficient was not invented, and no sourced still-water method was opened for the bottom outer surface." };
      }
      if (Math.abs(tWall - tSea) < 1e-9) return { ok: true, h: 0, source: "equal temperature", formula: "equal temperature", evalT: tSea, propsText: "" };
      const tf = 0.5 * (tWall + tSea);
      const frozen = freezingStop(tSea, salinity);
      if (frozen) return { ok: false, reason: frozen };
      const stop = sharqawyStop(tSea, salinity, tf);
      if (stop) return { ok: false, reason: stop };
      const props = seawaterProps(tf, salinity);
      const length = env.L;
      const re = shipSpeed * length / props.nu;
      const forced = re > 1e8 ? bottomForcedAboveIncropera(re, props.pr, props, shipSpeed, length) : flatPlateWind(re, props.pr);
      if (!forced.ok) {
        return { ok: false, reason: forced.reason + " Calculated Reynolds number " + re.toExponential(3) + " at ship speed " + shipSpeed + " m/s and cargo-region length " + length.toFixed(2) + " m. " + SHARQAWY_RANGE };
      }
      return {
        ok: true,
        h: forced.h > 0 ? forced.h : forced.nu * props.lambda / length,
        re: re,
        formula: forced.formula,
        source: "Bottom outer surface, forced convection from ship speed through water. Pachis 2018 §3.3.3: the outer bottom is forced convection, and the relative speed is the ship speed with respect to the water. " + forced.source + " The entered value is ship speed through water, not wind speed. Flow length is the cargo-region length " + length.toFixed(2) + " m, because a distance from the bulb was not entered. Seawater properties at the film temperature. " + SHARQAWY_RANGE,
        page: forced.page,
        range: forced.range,
        evalT: tf,
        propsText: propLine(props, tf, "Seawater properties, Sharqawy Eqs. 8, 9, 13 and 22"),
        length: length
      };
    }

    function ullageDeckFilm(tWall) {
      const ullageH = areas.ullageHeight;
      if (!(ullageH > 0)) {
        return { ok: false, reason: "Ullage height is missing. Fill is at most 98%, so an ullage space is required." };
      }
      if (!(Math.abs(tCargo - tWall) > 1e-9)) {
        return { ok: true, h: 0, source: "equal temperature", formula: "equal temperature", ra: 0 };
      }
      const tFilm = 0.5 * (tCargo + tWall);
      if (tFilm < AIR_TABLE[0].t || tFilm > AIR_TABLE[AIR_TABLE.length - 1].t) {
        return { ok: false, reason: "Ullage film temperature " + tFilm.toFixed(2) + " °C is outside the dry-air table." };
      }
      const air = airProps(tFilm);
      const aspect = env.cargoBreadth / ullageH;
      const ra = rayleigh(air, tCargo - tWall, ullageH);
      const corr = ullageCavityNu(ra, air.pr, aspect);
      if (!corr.ok) {
        return { ok: false, reason: "Deck ullage convection stopped. " + corr.reason + " Characteristic length is ullage height " + ullageH.toFixed(3) + " m, not tank width and not L = A/P." };
      }
      const hConv = corr.nu * air.lambda / ullageH;
      const crude = cargoId === "crude-oil";
      let epsOil = null;
      let epsNote = "";
      if (crude) {
        epsOil = 0.95;
        epsNote = "Crude-oil free-surface emissivity 0.95 is from Robinson and Davis, as cited by Pachis 2018 §3.3.2.";
      } else if (palmApoSelected(cargoId, overrides)) {
        const deckOption = palmDeckRadiationOf(overrides);
        if (deckOption === "spectral") {
          return { ok: false, reason: palmSpectralUnavailable(tCargo) };
        }
        epsOil = 1;
        epsNote = "Conservative radiation. εcargo = 1 is a physical radiation upper bound, not a palm-oil measurement. Deck paint keeps its own emissivity " + emissivity + ". Crude-oil 0.95 was not copied. A real total emissivity needs the missing long-wave optical data or a direct total-emissivity measurement.";
      } else {
        return { ok: false, reason: "Deck ullage radiation stopped. Crude-oil emissivity 0.95 from Robinson and Davis, as cited by Pachis 2018 §3.3.2, was not copied onto " + cargo.label + ". A free-surface emissivity for this cargo was not entered." };
      }
      const hRad = radiationTwo(tCargo, tWall, epsOil, emissivity);
      return {
        ok: true,
        h: hConv + hRad,
        ra: ra,
        epsCargo: epsOil,
        radiativeUpperBound: palmApoSelected(cargoId, overrides),
        formula: corr.formula + "; h_conv = Nu lambda / H_ullage; h_rad = sigma (T1^4 − T2^4) / ((1/eps1 + 1/eps2 − 1)(T1 − T2)); h = h_conv + h_rad",
        source: "Deck underside faces the ullage gas. The full-tank liquid horizontal film was not used. Characteristic length is ullage height " + ullageH.toFixed(3) + " m. " + corr.source + " Gas convection and radiation are separate and then added. Radiation uses Pachis Eq. 3.3 with temperatures in kelvin. Ullage gas properties follow ambient air because the mixture is unknown, Pachis 2018 §3.3.2. " + epsNote + " Deck underside emissivity is the painted value " + emissivity + ", not the Pachis unpainted value 0.2. The entered cargo temperature is used as the free-surface temperature because a separate free-surface measurement was not entered. Air properties from the Engineering ToolBox dry-air table.",
        page: corr.page + "; Pachis Eq. 3.3",
        range: corr.range,
        evalT: tFilm,
        propsText: propLine(air, tFilm, "Ullage-gas properties taken as dry air") + ". h_conv " + hConv.toPrecision(4) + " W/m2K, h_rad " + hRad.toPrecision(4) + " W/m2K. εcargo " + epsOil + ". Aspect ratio breadth/height " + aspect.toFixed(1) + "."
      };
    }

    function ullageVerticalGas(tWall, length) {
      if (!(Math.abs(tCargo - tWall) > 1e-9)) return { ok: true, h: 0, source: "equal temperature", formula: "equal temperature", ra: 0 };
      const tFilm = 0.5 * (tCargo + tWall);
      if (tFilm < AIR_TABLE[0].t || tFilm > AIR_TABLE[AIR_TABLE.length - 1].t) {
        return { ok: false, reason: "Ullage side film temperature " + tFilm.toFixed(2) + " °C is outside the dry-air table." };
      }
      const air = airProps(tFilm);
      const ra = rayleigh(air, tCargo - tWall, length);
      const corr = churchillChu(ra, air.pr);
      if (!corr.ok) {
        return { ok: false, reason: "Side ullage stopped. " + corr.reason + " Calculated Rayleigh number " + ra.toExponential(3) + "." };
      }
      return {
        ok: true,
        h: corr.nu * air.lambda / length,
        nu: corr.nu,
        ra: ra,
        formula: "Nu = [0.825 + 0.387 Ra^(1/6) / (1 + (0.492/Pr)^(9/16))^(8/27)]^2",
        source: "Side ullage gas film, vertical plate. Churchill and Chu 1975; Incropera 7th ed., printed p. 605, Eq. 9.26, recommended over the entire range of Ra_L. Characteristic length is the ullage height " + length.toFixed(3) + " m. Ullage gas properties follow ambient air, Pachis 2018 §3.3.2. A liquid-cargo vertical correlation was not copied onto the ullage gas. Pachis neglected vertical ullage walls; that neglect was not used.",
        page: "Incropera 7th edition, printed p. 605, Eq. 9.26",
        range: "entire range of Ra_L",
        evalT: tFilm,
        propsText: propLine(air, tFilm, "Ullage-gas properties taken as dry air")
      };
    }

    function wingGap(tHotPlate, tColdPlate, area) {
      const tEval = 0.5 * (tHotPlate + tColdPlate);
      const air = airProps(tEval);
      const gap = env.wingWidth;
      const aspect = env.cargoHeight / gap;
      const ra = rayleigh(air, tHotPlate - tColdPlate, gap);
      let conv;
      if (!(Math.abs(tHotPlate - tColdPlate) > 1e-9)) conv = { ok: true, nu: 1, source: "equal wall temperature" };
      else conv = cavityVertical(Math.max(ra, 1e-12), air.pr, aspect);
      if (!conv.ok) {
        conv.reason = (conv.reason || "Vertical cavity stopped.") + " Calculated Rayleigh number " + ra.toExponential(3) + ", aspect ratio H/B " + aspect.toFixed(2) + ".";
        return conv;
      }
      const hConv = conv.nu * air.lambda / gap;
      const hRad = radiationH(tHotPlate, tColdPlate, emissivity);
      const hBridge = spanningBridgeH(members, ["wingStringers", "webFrames"], area, gap, lambdaSteel);
      return {
        ok: true,
        h: hConv + hRad + hBridge,
        formula: conv.source,
        source: conv.source + "; radiation h = sigma (T1+T2)(T1^2+T2^2) / (1/eps+1/eps-1), Pachis Eq. 3.3, emissivity " + emissivity + "; bridge only for members that close the gap. A wing fin model and a shape factor were not both added.",
        page: conv.source,
        evalT: tEval,
        ra: ra,
        propsText: propLine(air, tEval, "Wing-tank air properties") + ". Radiation uses the two plate temperatures and painted-steel emissivity " + emissivity + ".",
        note: conv.source + "; radiation Pachis Eq. 3.3; bridge only for members that close the gap. A wing fin model and a shape factor were not both added."
      };
    }

    function dbGap(tHotPlate, tColdPlate, area) {
      const tEval = 0.5 * (tHotPlate + tColdPlate);
      const air = airProps(tEval);
      const gap = env.dbHeight;
      let conv;
      if (!(Math.abs(tHotPlate - tColdPlate) > 1e-9) || tHotPlate >= tColdPlate) {
        conv = { ok: true, nu: 1, source: "horizontal cavity heated from above, stable layer, Nu = 1" };
      } else {
        const ra = rayleigh(air, tHotPlate - tColdPlate, gap);
        conv = hollands(ra);
        if (!conv.ok) conv = cavityHorizontalHeatedBelow(ra, air.pr);
      }
      if (!conv.ok) {
        conv.reason = (conv.reason || "Double-bottom cavity stopped.") + " Calculated Rayleigh number is outside the sourced cavity range.";
        return conv;
      }
      const hConv = conv.nu * air.lambda / gap;
      const hRad = radiationH(tHotPlate, tColdPlate, emissivity);
      const hBridge = spanningBridgeH(members, ["deepFloors", "girders"], area, gap, lambdaSteel);
      return {
        ok: true,
        h: hConv + hRad + hBridge,
        formula: conv.source,
        source: conv.source + "; empty double-bottom radiation is included, Pachis Eq. 3.3; bridge is limited to deep floors and girders that close the gap.",
        page: conv.source,
        evalT: tEval,
        propsText: propLine(air, tEval, "Double-bottom air properties") + ". Emissivity " + emissivity + ".",
        note: conv.source + "; empty double-bottom radiation is included; bridge is limited to deep floors and girders that close the gap."
      };
    }

    function outerPathFromInner(tInner, spec) {
      let tOuter = 0.5 * (tInner + spec.tCold);
      let last = null;
      for (let i = 0; i < 40; i += 1) {
        const outer = spec.outerH(tOuter);
        if (!outer.ok) return outer;
        let hGap = 0;
        let gapResult = null;
        if (spec.gap) {
          const gap = spec.gap(tInner, tOuter);
          if (!gap.ok) return gap;
          hGap = gap.h;
          gapResult = gap;
        }
        const rIn = plateR(spec.tIn, lambdaSteel);
        const rGap = spec.gap ? (hGap > 0 ? 1 / hGap : 1e12) : 0;
        const rOut = plateR(spec.tOut, lambdaSteel);
        const rFilm = outer.h > 0 ? 1 / outer.h : 0;
        const Rext = rIn + rGap + rOut + rFilm;
        if (!(Rext > 0)) return { ok: false, reason: "Thermal resistance from the inner plate to the outside could not be formed." };
        const q = (tInner - spec.tCold) / Rext;
        const tOuterNew = spec.tCold + q * rFilm;
        last = {
          ok: true,
          qFlux: q,
          Rext: Rext,
          tOuter: tOuterNew,
          outer: outer,
          gap: gapResult,
          hGap: hGap
        };
        if (Math.abs(tOuterNew - tOuter) < 0.02) break;
        tOuter = 0.5 * (tOuter + tOuterNew);
      }
      return last;
    }

    function wallForRequiredFlux(spec, qTarget) {
      if (!(qTarget > 0)) {
        const still = outerPathFromInner(spec.tCold, spec);
        if (!still || !still.ok) return still;
        still.tInner = spec.tCold;
        still.qFlux = 0;
        return still;
      }
      let lo = spec.tCold;
      let hi = Math.max(spec.tCold + 0.2, tCargo);
      let hiPath = outerPathFromInner(hi, spec);
      if (!hiPath || !hiPath.ok) return hiPath;
      let guard = 0;
      while (hiPath.qFlux < qTarget && guard < 12) {
        hi += 5;
        hiPath = outerPathFromInner(hi, spec);
        if (!hiPath || !hiPath.ok) return hiPath;
        guard += 1;
      }
      let best = hiPath;
      for (let i = 0; i < 40; i += 1) {
        const mid = 0.5 * (lo + hi);
        const path = outerPathFromInner(mid, spec);
        if (!path || !path.ok) return path;
        best = path;
        best.tInner = mid;
        if (path.qFlux > qTarget) hi = mid;
        else lo = mid;
        if (Math.abs(path.qFlux - qTarget) < 1e-4 * Math.max(1, Math.abs(qTarget))) break;
      }
      best.qFlux = qTarget;
      best.tInner = 0.5 * (lo + hi);
      const settled = outerPathFromInner(best.tInner, spec);
      if (!settled || !settled.ok) return settled;
      settled.tInner = best.tInner;
      settled.qFlux = qTarget;
      return settled;
    }

    function tallowLiquidFilmReady(tInterface) {
      const filmT = tallowFilmC(tCargo, tInterface);
      const packed = Cargoes.propertiesAt("tallow", filmT, overrides);
      if (packed && packed.ok) return { ok: true, filmT: filmT };
      const why = (packed && (packed.reason || (packed.missing && packed.missing.join(", ")))) || "liquid O-SB properties";
      return {
        ok: false,
        filmT: filmT,
        reason: "Liquid film temperature " + filmT.toFixed(2) + " °C is outside the Cavalcanti O-SB liquid table 50–80 °C. The table was not extended. " + why
      };
    }

    function solveTallowVertical(length, spec, tInterface) {
      const ready = tallowLiquidFilmReady(tInterface);
      if (!ready.ok) return ready;
      const film = cargoVertical(tInterface, length);
      if (!film.ok) return film;
      const qLiquid = film.h * (tCargo - tInterface);
      const atInterface = outerPathFromInner(tInterface, spec);
      if (!atInterface || !atInterface.ok) return atInterface;
      if (!(qLiquid > 0) || atInterface.qFlux <= qLiquid) {
        const single = solveSeries({
          tHot: tCargo,
          tCold: spec.tCold,
          tInnerStart: tCargo >= 50 && tCargo <= 80 ? Math.max(50, tCargo - 0.5) : null,
          tIn: spec.tIn,
          tOut: spec.tOut,
          lambdaSteel: lambdaSteel,
          cargoH: function (tWall) { return cargoVertical(tWall, length); },
          gap: spec.gap,
          outerH: spec.outerH
        });
        if (single && single.ok) {
          single.solidLayer = false;
          single.deltaM = 0;
          single.interfaceC = tInterface;
          single.phaseNote = "Single-phase liquid path. The solid-layer thickness was not positive at the reference interface " + tInterface + " °C, so the liquid calculation was kept. The old single-phase plate temperature was not held fixed as a solid-layer input.";
        }
        return single;
      }
      let hL = film.h;
      let q = qLiquid;
      let path = null;
      let Tw = tInterface;
      let delta = 0;
      for (let i = 0; i < 25; i += 1) {
        const filmNow = cargoVertical(tInterface, length);
        if (!filmNow.ok) return filmNow;
        hL = filmNow.h;
        q = hL * (tCargo - tInterface);
        path = wallForRequiredFlux(spec, q);
        if (!path || !path.ok) return path;
        Tw = path.tInner;
        delta = TALLOW_SOLID_LAMBDA * ((tInterface - spec.tCold) / q - path.Rext);
        if (Math.abs((path.Rext || 0) - (atInterface.Rext || 0)) < 1e-8 && i > 2) break;
        atInterface.Rext = path.Rext;
      }
      if (!(delta > 0)) {
        const single = solveSeries({
          tHot: tCargo,
          tCold: spec.tCold,
          tInnerStart: tCargo >= 50 && tCargo <= 80 ? Math.max(50, tCargo - 0.5) : null,
          tIn: spec.tIn,
          tOut: spec.tOut,
          lambdaSteel: lambdaSteel,
          cargoH: function (tWall) { return cargoVertical(tWall, length); },
          gap: spec.gap,
          outerH: spec.outerH
        });
        if (single && single.ok) {
          single.solidLayer = false;
          single.deltaM = delta;
          single.interfaceC = tInterface;
          single.phaseNote = "The solid-layer thickness was not positive, so the calculation returned to the single-phase liquid path.";
        }
        return single;
      }
      return {
        ok: true,
        qFlux: q,
        U: q / (tCargo - spec.tCold),
        tInner: Tw,
        tOuter: path.tOuter,
        hCargo: hL,
        solidLayer: true,
        deltaM: delta,
        interfaceC: tInterface,
        Rext: path.Rext,
        cargoSource: "Liquid-side natural convection to the liquid/solid interface. q = hL × (Tb − Ti). Film temperature " + ready.filmT.toFixed(2) + " °C. " + (film.source || ""),
        outerSource: path.outer && path.outer.source,
        gapNote: path.gap ? path.gap.note : "single wall",
        raCargo: film.ra,
        phaseNote: "Solid-layer reference solution. Interface " + tInterface + " °C is an explicitly labeled reference or sensitivity interface scenario, not a measured O-SB crystallization temperature. δ = λsolid × [(Ti − Te)/q − Rext] = " + (delta * 1000).toFixed(2) + " mm. Tw = Te + q × Rext = " + Tw.toFixed(2) + " °C. " + tallowSolidNote() + " Savino and Siegel, NASA TN D-4015, June 1967, printed pp. 6–7, Eq. 1, give a general steady phase-change energy balance for a frozen layer on a chilled wall. That report is not a tanker correlation validated for tallow. hL and the outside resistances were iterated with temperature.",
        trace: [
          traceFrom(film, "Liquid film to the interface"),
          {
            role: "Solid-layer heat balance",
            formula: "q = hL × (Tb − Ti); δ = λsolid × [(Ti − Te)/q − Rext]; Tw = Te + q × Rext; Q = q × A",
            source: "Steady liquid-to-interface convection and conduction through the solid layer and the outer resistance. " + tallowSolidNote() + " Savino and Siegel 1967, printed pp. 6–7, Eq. 1, cited only as a general steady phase-change energy balance, not as a tallow tanker correlation.",
            page: "Savino and Siegel, NASA TN D-4015, printed pp. 6–7, Eq. 1",
            propsText: "Tb " + tCargo + " °C, Ti " + tInterface + " °C, Te " + spec.tCold + " °C, hL " + hL.toPrecision(4) + " W/m2K, Rext " + path.Rext.toPrecision(4) + " m2K/W, λsolid 0.181 W/mK, δ " + (delta * 1000).toFixed(2) + " mm.",
            h: hL
          },
          path.outer ? traceFrom(path.outer, "Outer film") : null,
          path.gap ? traceFrom(path.gap, "Gap") : null
        ].filter(Boolean)
      };
    }

    function solveTallowBottom(spec, tInterface, lambdaLiquid) {
      const D = stagnantM;
      const atColdCheck = outerPathFromInner(0.5 * (tInterface + spec.tCold), spec);
      if (!atColdCheck || !atColdCheck.ok) return atColdCheck;
      let Rext = atColdCheck.Rext;
      let delta = 0;
      let q = 0;
      let Tw = tInterface;
      let path = atColdCheck;
      for (let i = 0; i < 30; i += 1) {
        const A = lambdaLiquid * (tCargo - tInterface);
        const B = tInterface - spec.tCold;
        delta = (B * D - A * Rext) / (A / TALLOW_SOLID_LAMBDA + B);
        if (!(delta > 0)) {
          return { ok: true, solidLayer: false, deltaM: delta, useSinglePhase: true };
        }
        if (delta >= D) {
          return {
            ok: false,
            reason: "Bottom solid-layer thickness " + (delta * 1000).toFixed(1) + " mm exceeds the stagnant-layer thickness D = " + (D * 1000).toFixed(1) + " mm. The steady two-layer model is not valid on this surface."
          };
        }
        q = lambdaLiquid * (tCargo - tInterface) / (D - delta);
        path = wallForRequiredFlux(spec, q);
        if (!path || !path.ok) return path;
        Tw = path.tInner;
        if (Math.abs(path.Rext - Rext) < 1e-7) {
          Rext = path.Rext;
          break;
        }
        Rext = path.Rext;
      }
      return {
        ok: true,
        qFlux: q,
        U: q / (tCargo - spec.tCold),
        tInner: Tw,
        tOuter: path.tOuter,
        solidLayer: true,
        deltaM: delta,
        interfaceC: tInterface,
        Rext: Rext,
        cargoSource: "Bottom two-layer conduction. Liquid side and solid side are in series. q = (Tb − Ti) / [(D − δ)/λliquid] = (Ti − Te) / [δ/λsolid + Rext]. D is the stagnant-layer thickness from the coil placement, TNO 86 M printed p. 9. δ is an output.",
        outerSource: path.outer && path.outer.source,
        gapNote: path.gap ? path.gap.note : "double bottom",
        phaseNote: "Bottom reference solid-layer solution at interface " + tInterface + " °C. δ = " + (delta * 1000).toFixed(2) + " mm, D = " + (D * 1000).toFixed(1) + " mm. Structural heat bridges stay on their own parallel paths in the double-bottom gap. " + tallowSolidNote(),
        trace: [
          {
            role: "Bottom two-layer balance",
            formula: "q = (Tb − Ti) / [(D − δ)/λliquid]; q = (Ti − Te) / [δ/λsolid + Rext]",
            source: "Stagnant liquid layer and solid fat layer in series. Liquid conductivity is the existing ASHRAE melted-beef-fat 0.190 W/(m·K) figure, not an O-SB measurement. " + tallowSolidNote() + " Savino and Siegel 1967 Eq. 1 is a general steady phase-change balance, not a tallow tanker correlation.",
            page: "TNO 86 M printed p. 9; Savino and Siegel, NASA TN D-4015, printed pp. 6–7, Eq. 1",
            propsText: "Tb " + tCargo + " °C, Ti " + tInterface + " °C, Te " + spec.tCold + " °C, D " + (D * 1000).toFixed(1) + " mm, δ " + (delta * 1000).toFixed(2) + " mm, λliquid " + lambdaLiquid + " W/mK, λsolid 0.181 W/mK, Rext " + Rext.toPrecision(4) + " m2K/W.",
            h: q / Math.max(tCargo - Tw, 1e-9)
          },
          path.outer ? traceFrom(path.outer, "Outer film") : null,
          path.gap ? traceFrom(path.gap, "Gap") : null
        ].filter(Boolean)
      };
    }

    function palmLiquidFilmReady(tInterface) {
      const filmT = palmFilmC(tCargo, tInterface);
      const packed = Cargoes.propertiesAt("palm-oil", filmT, overrides);
      if (packed && packed.ok) return { ok: true, filmT: filmT, packed: packed };
      const why = (packed && (packed.reason || (packed.missing && packed.missing.join(", ")))) || "APO liquid properties";
      return {
        ok: false,
        filmT: filmT,
        reason: "Liquid film temperature " + filmT.toFixed(3) + " °C is outside the APO viscosity table 40–80 °C. The table was not extended. " + why
      };
    }

    let palmBottomMethodUsed = null;

    function palmConductivityNote(method) {
      return method === "ashrae-fat" ? palmAshraeNote() : palmMushyNote();
    }

    function palmMushyThickness(Tw, tInterface, q, method) {
      if (!(q > 0)) return { ok: false, reason: "Mushy-layer heat flux was not positive." };
      if (method === "ashrae-fat") {
        if (Tw < Cargoes.CHOI_OKOS_FAT_T_MIN || Tw > Cargoes.CHOI_OKOS_FAT_T_MAX || tInterface < Cargoes.CHOI_OKOS_FAT_T_MIN || tInterface > Cargoes.CHOI_OKOS_FAT_T_MAX) {
          return { ok: false, reason: "ASHRAE general fat model stopped. Mushy-layer temperatures Tw " + Tw.toFixed(2) + " °C and Ti " + Number(tInterface).toFixed(2) + " °C are outside the printed Choi–Okos range −40 to 150 °C. The correlation was not extended." };
        }
        const ashraeIntegral = Cargoes.choiOkosFatIntegral(Tw, tInterface);
        if (!(ashraeIntegral > 0)) return { ok: false, reason: "The ASHRAE fat-property conductivity integral could not be formed from Tw to Ti." };
        return { ok: true, deltaM: ashraeIntegral / q, integral: ashraeIntegral, model: "ashrae-fat" };
      }
      if (Tw < Cargoes.PALM_MUSHY_LAMBDA[0].t) {
        return { ok: false, belowOkaforRange: true, reason: "Inner wall " + Tw.toFixed(2) + " °C is below 25 °C. Okafor palm-oil conductivity is verified only from 25 to 75 °C. Below 25 °C there is no verified data. The Okafor correlation was not extrapolated." + (palmBottomModelOf(overrides) === "okafor" ? " The Okafor-only path was selected, so the ASHRAE general fat model was not applied." : "") };
      }
      if (Tw > 75 || tInterface > 75 || tInterface < 25) {
        return { ok: false, reason: "Mushy-layer temperatures Tw " + Tw.toFixed(2) + " °C and Ti " + Number(tInterface).toFixed(2) + " °C are outside the verified Okafor conductivity range 25–75 °C." };
      }
      const integral = Cargoes.palmMushyIntegral(Tw, tInterface);
      if (!(integral > 0)) return { ok: false, reason: "The mushy-layer conductivity integral could not be formed from Tw to Ti." };
      return { ok: true, deltaM: integral / q, integral: integral, model: "okafor" };
    }

    function solvePalmVertical(length, spec, tInterface) {
      const ready = palmLiquidFilmReady(tInterface);
      if (!ready.ok) return ready;
      const film = cargoVertical(tInterface, length);
      if (!film.ok) return film;
      const qLiquid = film.h * (tCargo - tInterface);
      const atInterface = outerPathFromInner(tInterface, spec);
      if (!atInterface || !atInterface.ok) return atInterface;
      if (!(qLiquid > 0) || atInterface.qFlux <= qLiquid) {
        const single = solveSeries({
          tHot: tCargo,
          tCold: spec.tCold,
          tInnerStart: null,
          tIn: spec.tIn,
          tOut: spec.tOut,
          lambdaSteel: lambdaSteel,
          cargoH: function (tWall) { return cargoVertical(tWall, length); },
          gap: spec.gap,
          outerH: spec.outerH
        });
        if (single && single.ok) {
          single.solidLayer = false;
          single.deltaM = 0;
          single.interfaceC = tInterface;
          single.phaseNote = "Single-phase liquid path. The mushy-layer thickness was not positive at the APO reference interface " + tInterface + " °C, so the liquid calculation was kept.";
        }
        return single;
      }
      let hL = film.h;
      let q = qLiquid;
      let path = null;
      let Tw = tInterface;
      let delta = 0;
      let integral = 0;
      for (let i = 0; i < 25; i += 1) {
        const filmNow = cargoVertical(tInterface, length);
        if (!filmNow.ok) return filmNow;
        hL = filmNow.h;
        q = hL * (tCargo - tInterface);
        path = wallForRequiredFlux(spec, q);
        if (!path || !path.ok) return path;
        Tw = path.tInner;
        const thick = palmMushyThickness(Tw, tInterface, q, palmBottomModelOf(overrides) === "ashrae-fat" ? "ashrae-fat" : "okafor");
        if (!thick.ok) return thick;
        delta = thick.deltaM;
        integral = thick.integral;
        if (Math.abs((path.Rext || 0) - (atInterface.Rext || 0)) < 1e-8 && i > 2) break;
        atInterface.Rext = path.Rext;
      }
      if (!(delta > 0)) {
        const single = solveSeries({
          tHot: tCargo,
          tCold: spec.tCold,
          tInnerStart: null,
          tIn: spec.tIn,
          tOut: spec.tOut,
          lambdaSteel: lambdaSteel,
          cargoH: function (tWall) { return cargoVertical(tWall, length); },
          gap: spec.gap,
          outerH: spec.outerH
        });
        if (single && single.ok) {
          single.solidLayer = false;
          single.deltaM = delta;
          single.interfaceC = tInterface;
          single.phaseNote = "The mushy-layer thickness was not positive, so the calculation returned to the single-phase liquid path.";
        }
        return single;
      }
      return {
        ok: true,
        qFlux: q,
        U: q / (tCargo - spec.tCold),
        tInner: Tw,
        tOuter: path.tOuter,
        hCargo: hL,
        solidLayer: true,
        mushyLayer: true,
        deltaM: delta,
        interfaceC: tInterface,
        Rext: path.Rext,
        cargoSource: "Liquid-side natural convection to the liquid/mush interface. q = hL × (Tb − Ti). Film temperature " + ready.filmT.toFixed(3) + " °C. " + (film.source || ""),
        outerSource: path.outer && path.outer.source,
        gapNote: path.gap ? path.gap.note : "single wall",
        raCargo: film.ra,
        phaseNote: "Stationary mushy-layer reference solution. Interface " + tInterface + " °C is the APO printed Table 3 melting-range end, not a statement that the cargo is 100% solid below that temperature. q = hL × (Tb − Ti). Tw = Te + q × Rext = " + Tw.toFixed(2) + " °C. δ = [∫ λeff(T) dT from Tw to Ti] / q = " + (delta * 1000).toFixed(2) + " mm. Layer thickness comes from the heat balance. SFC percent was not converted into thickness. " + palmConductivityNote(palmBottomModelOf(overrides) === "ashrae-fat" ? "ashrae-fat" : "okafor") + " This is a physical reference calculation, not a ship-verified result. Real formation and thickness depend on voyage time, cooling rate and motion.",
        trace: [
          traceFrom(film, "Liquid film to the interface"),
          {
            role: "Mushy-layer heat balance",
            formula: "q = hL × (Tb − Ti); Tw = Te + q × Rext; δ = [∫ λeff(T) dT from Tw to Ti] / q; Q = q × A",
            source: "Steady liquid-to-interface convection and conduction through the mushy layer and the outer resistance. " + palmConductivityNote(palmBottomModelOf(overrides) === "ashrae-fat" ? "ashrae-fat" : "okafor"),
            page: "Almeida et al. 2021 printed Table 3; Okafor et al. preprint Figure 9 and printed p. 19",
            propsText: "Tb " + tCargo + " °C, Ti " + tInterface + " °C, Te " + spec.tCold + " °C, hL " + hL.toPrecision(4) + " W/m2K, Rext " + path.Rext.toPrecision(4) + " m2K/W, ∫λ dT " + integral.toPrecision(4) + " W/m, δ " + (delta * 1000).toFixed(2) + " mm.",
            h: hL
          },
          path.outer ? traceFrom(path.outer, "Outer film") : null,
          path.gap ? traceFrom(path.gap, "Gap") : null
        ].filter(Boolean)
      };
    }

    function solvePalmBottom(spec, tInterface, lambdaLiquid) {
      const selected = palmBottomModelOf(overrides);
      if (selected === "ashrae-fat") return solvePalmBottomWith(spec, tInterface, lambdaLiquid, "ashrae-fat", false);
      if (selected === "okafor") return solvePalmBottomWith(spec, tInterface, lambdaLiquid, "okafor", false);
      const okafor = solvePalmBottomWith(spec, tInterface, lambdaLiquid, "okafor", false);
      if (okafor && okafor.ok) return okafor;
      if (okafor && okafor.belowOkaforRange) {
        return solvePalmBottomWith(spec, tInterface, lambdaLiquid, "ashrae-fat", true);
      }
      return okafor;
    }

    function solvePalmBottomWith(spec, tInterface, lambdaLiquid, method, autoFallback) {
      const D = stagnantM;
      const atColdCheck = outerPathFromInner(0.5 * (tInterface + spec.tCold), spec);
      if (!atColdCheck || !atColdCheck.ok) return atColdCheck;
      let Rext = atColdCheck.Rext;
      let delta = 0;
      let q = 0;
      let Tw = tInterface;
      let path = atColdCheck;
      let integral = 0;
      for (let i = 0; i < 40; i += 1) {
        let lo = 1e-6;
        let hi = Math.max(1e-5, D - 1e-6);
        let matched = null;
        for (let k = 0; k < 40; k += 1) {
          const mid = 0.5 * (lo + hi);
          const qLiquid = lambdaLiquid * (tCargo - tInterface) / (D - mid);
          const trialPath = wallForRequiredFlux(spec, qLiquid);
          if (!trialPath || !trialPath.ok) return trialPath;
          const thick = palmMushyThickness(trialPath.tInner, tInterface, qLiquid, method);
          if (!thick.ok) return thick;
          matched = { delta: mid, q: qLiquid, path: trialPath, thick: thick };
          if (thick.deltaM > mid) lo = mid;
          else hi = mid;
          if (Math.abs(thick.deltaM - mid) < 1e-7) break;
        }
        if (!matched) return { ok: false, reason: "Bottom mushy-layer thickness could not be solved inside the stagnant layer." };
        delta = matched.thick.deltaM;
        q = matched.q;
        path = matched.path;
        Tw = path.tInner;
        integral = matched.thick.integral;
        if (!(delta > 0)) {
          return { ok: true, solidLayer: false, deltaM: delta, useSinglePhase: true };
        }
        if (delta >= D) {
          return {
            ok: false,
            reason: "Bottom mushy-layer thickness " + (delta * 1000).toFixed(1) + " mm exceeds the stagnant-layer thickness D = " + (D * 1000).toFixed(1) + " mm. The steady two-layer model is not valid on this surface."
          };
        }
        if (Math.abs(path.Rext - Rext) < 1e-7 && Math.abs(delta - matched.delta) < 1e-6) {
          Rext = path.Rext;
          break;
        }
        Rext = path.Rext;
        delta = matched.delta;
      }
      return {
        ok: true,
        qFlux: q,
        U: q / (tCargo - spec.tCold),
        tInner: Tw,
        tOuter: path.tOuter,
        solidLayer: true,
        mushyLayer: true,
        deltaM: delta,
        interfaceC: tInterface,
        Rext: Rext,
        cargoSource: "Bottom stagnant layer. Liquid part and mushy part are solved together. q = (Tb − Ti) / [(D − δ)/λliquid] = [∫ λeff(T) dT from Tw to Ti] / δ. D is the stagnant-layer thickness from the coil placement, TNO 86 M printed p. 9. δ is an output.",
        outerSource: path.outer && path.outer.source,
        gapNote: path.gap ? path.gap.note : "double bottom",
        bottomMethod: method,
        phaseNote: "Bottom method used: " + palmBottomMethodLabel(method) + ". " + (autoFallback ? "The default path left Okafor because the mushy-layer temperature fell below 25 °C. Wall temperature, layer thickness and heat flux were recalculated together with the ASHRAE general fat model on the whole mushy layer. The previous Okafor trial wall was not held fixed. " : "") + (palmBottomModelOf(overrides) === "okafor" ? "The Okafor-only path was selected. " : "") + "Bottom stationary mushy-layer reference solution at APO interface " + tInterface + " °C. δ = " + (delta * 1000).toFixed(2) + " mm, D = " + (D * 1000).toFixed(1) + " mm. Liquid and mushy parts were solved together inside the stagnant layer. SFC percent was not converted into thickness. " + palmConductivityNote(method) + " Liquid conductivity is the stored palm-oil figure 0.1649 W/(m·K), not an APO measurement. The Hoffmann 2016 palm-oil conductivity table was not reopened, so that stored value was not replaced. This is a physical reference calculation, not a ship-verified result and not a palm-oil experimental verification.",
        trace: [
          {
            role: "Bottom liquid and mushy balance",
            formula: "q = (Tb − Ti) / [(D − δ)/λliquid]; q = [∫ λeff(T) dT from Tw to Ti] / δ; Tw = Te + q × Rext",
            source: "Stagnant liquid layer and mushy layer in series. " + palmConductivityNote(method),
            page: "TNO 86 M printed p. 9; Almeida et al. 2021 printed Table 3; Okafor et al. preprint Figure 9",
            propsText: "Tb " + tCargo + " °C, Ti " + tInterface + " °C, Te " + spec.tCold + " °C, D " + (D * 1000).toFixed(1) + " mm, δ " + (delta * 1000).toFixed(2) + " mm, λliquid " + lambdaLiquid + " W/mK, ∫λ dT " + integral.toPrecision(4) + " W/m, Rext " + Rext.toPrecision(4) + " m2K/W.",
            h: q / Math.max(tCargo - Tw, 1e-9)
          },
          path.outer ? traceFrom(path.outer, "Outer film") : null,
          path.gap ? traceFrom(path.gap, "Gap") : null
        ].filter(Boolean)
      };
    }

    function solveTallowUllage(tInterfaceIgnored) {
      const H = areas.ullageHeight;
      if (!(H > 0)) return { ok: false, reason: "Ullage height is missing." };
      const L = env.L;
      const B = env.cargoBreadth;
      const geometry = ullageViewMatrix(L, B, H);
      const patches = [
        { id: "deck", label: "Deck", kind: "deck", area: areas.deck.area, length: areas.deck.length, wet: false, tCold: tAir, orientation: "hot-up" },
        { id: "port-ullage-wet", label: "Port ullage, seawater", kind: "port", area: areas.portUllageWet.area, length: areas.portUllageWet.length, wet: true, tCold: tSea, orientation: "vertical" },
        { id: "port-ullage-dry", label: "Port ullage, air", kind: "port", area: areas.portUllageDry.area, length: areas.portUllageDry.length, wet: false, tCold: tAir, orientation: "vertical" },
        { id: "starboard-ullage-wet", label: "Starboard ullage, seawater", kind: "starboard", area: areas.starboardUllageWet.area, length: areas.starboardUllageWet.length, wet: true, tCold: tSea, orientation: "vertical" },
        { id: "starboard-ullage-dry", label: "Starboard ullage, air", kind: "starboard", area: areas.starboardUllageDry.area, length: areas.starboardUllageDry.length, wet: false, tCold: tAir, orientation: "vertical" },
        { id: "aft-ullage", label: "Aft ullage strip", kind: "aft", area: B * H, length: H, wet: false, tCold: tAft, orientation: "vertical", bulkhead: true },
        { id: "forward-ullage", label: "Forward ullage strip", kind: "forward", area: B * H, length: H, wet: false, tCold: tFwd, orientation: "vertical", bulkhead: true }
      ].filter(function (patch) {
        if (patch.bulkhead && !Number.isFinite(patch.tCold)) return false;
        return patch.area > 1e-9;
      });
      const temps = {};
      patches.forEach(function (patch) {
        temps[patch.id] = 0.5 * (tCargo + patch.tCold);
      });
      function kindTemperature(kind) {
        const group = patches.filter(function (patch) { return patch.kind === kind; });
        let area = 0;
        let sum = 0;
        group.forEach(function (patch) {
          area += patch.area;
          sum += temps[patch.id] * patch.area;
        });
        return area > 0 ? sum / area : 0.5 * (tCargo + tAir);
      }
      let lastRows = null;
      for (let iter = 0; iter < 30; iter += 1) {
        const radSurfaces = [{ tC: tCargo, eps: TALLOW_EPS_CARGO_UPPER }].concat(geometry.kinds.slice(1).map(function (kind) {
          return { tC: kindTemperature(kind), eps: emissivity };
        }));
        const rad = radiosityNetFlux(radSurfaces, geometry.view);
        if (!rad) return { ok: false, reason: "Ullage radiation balance could not be solved." };
        const receivedByKind = {};
        geometry.kinds.forEach(function (kind, index) {
          if (kind === "liquid") return;
          receivedByKind[kind] = rad[index].qReceived;
        });
        const rows = [];
        let maxDT = 0;
        for (let p = 0; p < patches.length; p += 1) {
          const patch = patches[p];
          let hConv = 0;
          let convNote = "";
          let convTrace = null;
          if (patch.id === "deck") {
            const film = ullageDeckConvection(temps[patch.id]);
            if (!film.ok) return film;
            hConv = film.h;
            convNote = film.source;
            convTrace = traceFrom(film, "Deck ullage gas convection");
          } else {
            const film = ullageVerticalGas(temps[patch.id], patch.length);
            if (!film.ok) return film;
            hConv = film.h;
            convNote = film.source;
            convTrace = traceFrom(film, "Side ullage gas convection");
          }
          const qConv = hConv * (tCargo - temps[patch.id]);
          const kindArea = patch.kind === "deck" ? areas.deck.area
            : patch.kind === "port" ? areas.portUllage.area
            : patch.kind === "starboard" ? areas.starboardUllage.area
            : B * H;
          const qRad = receivedByKind[patch.kind] * (patch.area / Math.max(kindArea, 1e-9));
          const qFlux = qConv + qRad;
          const spec = {
            tCold: patch.tCold,
            tIn: patch.id === "deck" ? tDeck : (patch.bulkhead ? tBulk : tInSide),
            tOut: patch.id === "deck" || patch.bulkhead ? 0 : tOutSide,
            gap: patch.id === "deck" || patch.bulkhead ? null : function (a, b) { return wingGap(a, b, patch.area); },
            outerH: function (tWall) {
              if (patch.bulkhead) {
                if (Math.abs(tWall - patch.tCold) < 1e-9) return { ok: true, h: 0, source: "equal temperature", formula: "equal temperature" };
                const tf = 0.5 * (tWall + patch.tCold);
                if (tf < AIR_TABLE[0].t || tf > AIR_TABLE[AIR_TABLE.length - 1].t) {
                  return { ok: false, reason: "Compartment air film temperature " + tf.toFixed(2) + " °C is outside the dry-air table." };
                }
                const air = airProps(tf);
                const ra = rayleigh(air, tWall - patch.tCold, patch.length);
                const corr = churchillChu(ra, air.pr);
                if (!corr.ok) return corr;
                return {
                  ok: true,
                  h: corr.nu * air.lambda / patch.length,
                  ra: ra,
                  formula: "Nu = [0.825 + 0.387 Ra^(1/6) / (1 + (0.492/Pr)^(9/16))^(8/27)]^2",
                  source: corr.source + ". Compartment air is treated as still air at the entered compartment temperature.",
                  page: "Churchill and Chu 1975; Incropera Eq. 9.26",
                  evalT: tf,
                  propsText: propLine(air, tf, "Compartment-air film properties")
                };
              }
              if (patch.id === "deck") return outerH("air", "hot-up", tWall, tAir, areas.deck.length, salinity, { speed: windSpeed, flowLength: env.L });
              return outerH(patch.wet ? "sea" : "air", "vertical", tWall, patch.wet ? tSea : tAir, patch.length, salinity, { speed: windSpeed, flowLength: env.L });
            }
          };
          const path = wallForRequiredFlux(spec, Math.max(qFlux, 0));
          if (!path || !path.ok) return path;
          maxDT = Math.max(maxDT, Math.abs(path.tInner - temps[patch.id]));
          temps[patch.id] = 0.5 * (temps[patch.id] + path.tInner);
          const qParallel = SIGMA * (Math.pow(kelvin(tCargo), 4) - Math.pow(kelvin(temps.deck), 4)) / (1 / TALLOW_EPS_CARGO_UPPER + 1 / emissivity - 1);
          rows.push({
            id: patch.id,
            label: patch.label,
            area: patch.area,
            qKw: qFlux * patch.area / 1000,
            U: (tCargo - patch.tCold) !== 0 ? qFlux / (tCargo - patch.tCold) : 0,
            tInner: path.tInner,
            tOuter: path.tOuter,
            status: "calculated",
            wet: patch.wet,
            gasPath: true,
            solidLayer: false,
            solidLayerPath: false,
            epsCargo: patch.id === "deck" ? TALLOW_EPS_CARGO_UPPER : null,
            radiativeUpperBound: patch.id === "deck",
            bulkheadUllage: !!patch.bulkhead,
            reason: (patch.id === "deck"
              ? "Deck radiative upper bound for boiler sizing. εcargo = 1 is the physical upper bound of radiative emission for the given temperatures, not a measured tallow emissivity. Crude-oil emissivity 0.95 was not copied. Deck paint emissivity remains " + emissivity + ". "
              : "Ullage gas path. This surface touches the tank gas volume, not the liquid oil. No solid-oil layer was applied. ")
              + "Side and deck radiation were solved in the same enclosure balance. The full parallel-plate radiation was not loaded separately onto each surface. Gas convection for the ullage height is in parallel with radiation.",
            phase: "No solid-fat layer. Ullage surfaces use gas convection and radiation only.",
            sources: [convNote, path.outer && path.outer.source],
            trace: [
              convTrace,
              {
                role: "Ullage radiation",
                formula: "qrad = σ × (Ts^4 − Td^4) / (1/εcargo + 1/εdeck − 1) for the wide parallel liquid-to-deck pair; enclosure radiosities from NASA Eqs. 3-6 and 3-7; radiation and gas convection in parallel",
                source: "Howell and Siegel, Thermal Radiation Heat Transfer, Volume 2, NASA SP-164, 1969. Printed p. 73, Example 3-1: for infinite parallel plates all radiation leaving one plate arrives at the other, F12 = F21 = 1. Printed p. 74, Eq. 3-10: q1 = −q2 = σ(T1^4 − T2^4) / (1/ε1 + 1/ε2 − 1). Printed p. 72, Eqs. 3-6 and 3-7, gray-enclosure radiosities. Temperatures are kelvin. For tallow, εcargo = 1 is the blackbody upper bound, not a measured free-surface emissivity. Deck and painted ullage walls keep the painted-steel emissivity " + emissivity + ". Configuration factors were obtained by integrating the NASA chapter 2 definition over the ullage rectangles, then the side and deck shares were taken from the same radiosity balance. The deck parallel-plate flux at the current deck temperature is " + qParallel.toPrecision(4) + " W/m2 and was not also added in full to the side walls.",
                page: "Howell and Siegel, NASA SP-164 Vol. 2, printed pp. 72–74, Eqs. 3-6, 3-7 and 3-10",
                propsText: "Ts " + tCargo.toFixed(2) + " °C, wall " + path.tInner.toFixed(2) + " °C, q_conv " + qConv.toPrecision(4) + " W/m2, q_rad received " + qRad.toPrecision(4) + " W/m2, εcargo 1, εpaint " + emissivity + ".",
                h: hConv
              },
              path.outer ? traceFrom(path.outer, "Outer film") : null,
              path.gap ? traceFrom(path.gap, "Gap") : null
            ].filter(Boolean)
          });
        }
        lastRows = rows;
        if (maxDT < 0.03) break;
      }
      return { ok: true, rows: lastRows };
    }

    function ullageDeckConvection(tWall) {
      const ullageH = areas.ullageHeight;
      if (!(ullageH > 0)) return { ok: false, reason: "Ullage height is missing. Fill is at most 98%, so an ullage space is required." };
      if (!(Math.abs(tCargo - tWall) > 1e-9)) return { ok: true, h: 0, source: "equal temperature", formula: "equal temperature", ra: 0 };
      const tFilm = 0.5 * (tCargo + tWall);
      if (tFilm < AIR_TABLE[0].t || tFilm > AIR_TABLE[AIR_TABLE.length - 1].t) {
        return { ok: false, reason: "Ullage film temperature " + tFilm.toFixed(2) + " °C is outside the dry-air table." };
      }
      const air = airProps(tFilm);
      const aspect = env.cargoBreadth / ullageH;
      const ra = rayleigh(air, tCargo - tWall, ullageH);
      const corr = ullageCavityNu(ra, air.pr, aspect);
      if (!corr.ok) {
        return { ok: false, reason: "Deck ullage convection stopped. " + corr.reason + " Characteristic length is ullage height " + ullageH.toFixed(3) + " m, not tank width and not L = A/P." };
      }
      return {
        ok: true,
        h: corr.nu * air.lambda / ullageH,
        ra: ra,
        formula: corr.formula + "; h_conv = Nu lambda / H_ullage",
        source: "Deck underside faces the ullage gas. Characteristic length is ullage height " + ullageH.toFixed(3) + " m. " + corr.source + " Gas convection is added in parallel with the enclosure radiation. Ullage gas properties follow ambient air, Pachis 2018 §3.3.2.",
        page: corr.page,
        range: corr.range,
        evalT: tFilm,
        propsText: propLine(air, tFilm, "Ullage-gas properties taken as dry air")
      };
    }

    function finishSurface(row, phaseStop) {
      if (phaseStop) {
        row.qKw = null;
        row.status = "stopped";
        row.reason = phaseStop;
        row.phase = phaseStop;
        return false;
      }
      if (phase && phase.sfcUntabulated) {
        row.phase = phase.finding;
      } else if (phase && phase.kind === "wax") {
        row.phase = "Inner wall " + row.tInner.toFixed(2) + " °C is above the sourced pour point. Wax appearance temperature was not found. Pour point is not WAT, so absence of a wax layer is not claimed. A solid layer was not applied because its thickness was not sourced.";
      } else if (cargoId === "tallow") {
        row.phase = "Tallow reference path. The Cavalcanti 40 °C and 50 °C observations are not a precise crystallization temperature.";
      } else if (phase && phase.liquidPresentedAtOrAbove != null) {
        row.phase = "No solid layer was applied. Inner wall " + row.tInner.toFixed(2) + " °C is at or above the Cavalcanti Table 16 minimum liquid temperature 50 °C of O-SB. 50 °C is not a freezing temperature.";
      } else if (phase && phase.solidBelow != null) {
        row.phase = "No solid layer on this surface. Inner wall " + row.tInner.toFixed(2) + " °C is not below " + phase.solidBelowName + ".";
      } else if (phase) {
        row.phase = phase.finding;
      }
      if (cargoId === "tallow" && row.status === "calculated") {
        row.provisional = true;
        row.reason = (row.reason ? row.reason + " " : "") + "Provisional tallow reference result, not a verified O-SB result. Specific heat is the CHRIS 0.478 Btu/lb-°F figure printed for 190–260 °F, not an O-SB measurement at this film temperature. Liquid conductivity is the ASHRAE melted-beef-fat 0.190 W/(m·K) figure printed at 35 °C, not an O-SB measurement. Newtonian viscosity is a reference pre-calculation only from 50 to 80 °C.";
      }
      return true;
    }

    const tInterface = cargoId === "tallow" ? tallowInterfaceC(input) : (palmApo ? palmInterfaceC(input) : null);
    let tallowUllage = null;

    function sidePatch(id, label, patch, wet) {
      if (!(patch.area > 1e-9)) {
        addSurface({ id: id, label: label, area: 0, qKw: 0, status: "no area", wet: wet });
        return true;
      }
      const spec = {
        tCold: wet ? tSea : tAir,
        tIn: tInSide,
        tOut: tOutSide,
        gap: function (a, b) { return wingGap(a, b, patch.area); },
        outerH: function (tWall) {
          return outerH(wet ? "sea" : "air", "vertical", tWall, wet ? tSea : tAir, patch.length, salinity, { speed: windSpeed, flowLength: env.L });
        }
      };
      const solved = cargoId === "tallow"
        ? solveTallowVertical(patch.length, spec, tInterface)
        : palmApo
        ? solvePalmVertical(patch.length, spec, tInterface)
        : solveSeries({
          tHot: tCargo,
          tCold: spec.tCold,
          tInnerStart: null,
          tIn: tInSide,
          tOut: tOutSide,
          lambdaSteel: lambdaSteel,
          cargoH: function (tWall) { return cargoVertical(tWall, patch.length); },
          gap: spec.gap,
          outerH: spec.outerH
        });
      if (!solved || !solved.ok) {
        addSurface({ id: id, label: label, area: patch.area, qKw: null, status: "stopped", reason: (solved && solved.reason ? solved.reason : "could not be solved") + (phase && phase.sfcUntabulated ? " " + phase.finding : ""), wet: wet });
        return false;
      }
      const row = {
        id: id, label: label, area: patch.area, qKw: solved.qFlux * patch.area / 1000, U: solved.U,
        tInner: solved.tInner, tOuter: solved.tOuter, status: "calculated", wet: wet,
        sources: [solved.cargoSource, solved.outerSource, solved.gapNote],
        trace: solved.trace,
        solidLayer: !!solved.solidLayer,
        deltaM: solved.deltaM,
        interfaceC: solved.interfaceC
      };
      const ok = cargoId === "tallow" || palmApo
        ? finishSurface(row, null)
        : finishSurface(row, solidLayerStop(phase, solved.tInner, tCargo));
      if ((cargoId === "tallow" || palmApo) && solved.phaseNote) row.phase = solved.phaseNote;
      addSurface(row);
      return ok;
    }

    let allOk = true;
    allOk = sidePatch("port-wet", "Port side, seawater", areas.portLiquidWet, true) && allOk;
    allOk = sidePatch("port-dry", "Port side, air", areas.portLiquidDry, false) && allOk;
    allOk = sidePatch("starboard-wet", "Starboard side, seawater", areas.starboardLiquidWet, true) && allOk;
    allOk = sidePatch("starboard-dry", "Starboard side, air", areas.starboardLiquidDry, false) && allOk;

    function ullagePatch(id, label, patch, wet) {
      if (!(patch.area > 1e-9)) return true;
      const solved = solveSeries({
        tHot: tCargo,
        tCold: wet ? tSea : tAir,
        tIn: tInSide,
        tOut: tOutSide,
        lambdaSteel: lambdaSteel,
        cargoH: function (tWall) { return ullageVerticalGas(tWall, patch.length); },
        gap: function (a, b) { return wingGap(a, b, patch.area); },
        outerH: function (tWall) {
          return outerH(wet ? "sea" : "air", "vertical", tWall, wet ? tSea : tAir, patch.length, salinity, { speed: windSpeed, flowLength: env.L });
        }
      });
      if (!solved || !solved.ok) {
        addSurface({ id: id, label: label, area: patch.area, qKw: null, status: "stopped", reason: (solved && solved.reason ? solved.reason : "side ullage could not be solved") + (phase && phase.sfcUntabulated ? " " + phase.finding : ""), wet: wet });
        return false;
      }
      const row = {
        id: id, label: label, area: patch.area, qKw: solved.qFlux * patch.area / 1000, U: solved.U,
        tInner: solved.tInner, tOuter: solved.tOuter, status: "calculated", wet: wet,
        sources: [solved.cargoSource, solved.outerSource, solved.gapNote],
        trace: solved.trace
      };
      const ok = palmApo
        ? finishSurface(row, null)
        : finishSurface(row, solidLayerStop(phase, solved.tInner, tCargo));
      if (palmApo) {
        row.phase = "No mushy layer. This ullage surface touches the tank gas volume, not the liquid oil. A plate temperature on this surface does not start a palm-oil solidification check.";
        row.solidLayerPath = false;
        row.gasPath = true;
      }
      addSurface(row);
      return ok;
    }

    if (cargoId === "tallow") {
      tallowUllage = solveTallowUllage();
      if (!tallowUllage || !tallowUllage.ok) {
        ["port-ullage-wet", "port-ullage-dry", "starboard-ullage-wet", "starboard-ullage-dry"].forEach(function (id) {
          const wet = id.indexOf("wet") >= 0;
          const patch = id === "port-ullage-wet" ? areas.portUllageWet
            : id === "port-ullage-dry" ? areas.portUllageDry
            : id === "starboard-ullage-wet" ? areas.starboardUllageWet
            : areas.starboardUllageDry;
          if (!(patch.area > 1e-9)) return;
          addSurface({
            id: id,
            label: id.indexOf("port") >= 0 ? (wet ? "Port ullage, seawater" : "Port ullage, air") : (wet ? "Starboard ullage, seawater" : "Starboard ullage, air"),
            area: patch.area,
            qKw: null,
            status: "stopped",
            wet: wet,
            gasPath: true,
            solidLayerPath: false,
            reason: (tallowUllage && tallowUllage.reason) || "Tallow ullage gas and radiation balance could not be solved."
          });
        });
        allOk = false;
      } else {
        tallowUllage.rows.forEach(function (row) {
          if (row.bulkheadUllage || row.id === "deck") return;
          if (!(row.area > 1e-9)) return;
          finishSurface(row, null);
          row.phase = "No solid-fat layer. This ullage surface touches the tank gas volume, not the liquid oil. A plate temperature on this surface does not start a tallow solidification check.";
          row.solidLayerPath = false;
          row.gasPath = true;
          addSurface(row);
        });
      }
    } else if (areas.portUllage.area > 1e-6) {
      allOk = ullagePatch("port-ullage-wet", "Port ullage, seawater", areas.portUllageWet, true) && allOk;
      allOk = ullagePatch("port-ullage-dry", "Port ullage, air", areas.portUllageDry, false) && allOk;
      allOk = ullagePatch("starboard-ullage-wet", "Starboard ullage, seawater", areas.starboardUllageWet, true) && allOk;
      allOk = ullagePatch("starboard-ullage-dry", "Starboard ullage, air", areas.starboardUllageDry, false) && allOk;
    }

    if (!(stagnantM > 0)) {
      addSurface({ id: "bottom", label: "Bottom", area: areas.bottom.area, qKw: null, status: "stopped", reason: "Distance under the bottom heating coil is missing. TNO 86 M printed p. 9 takes the stagnant layer as about 3/4 of the coil-to-bottom distance." });
      allOk = false;
    } else {
      const lambdaCargo = bulkProps && bulkProps.ok ? bulkProps.lambda : null;
      if (!(lambdaCargo > 0)) {
        addSurface({ id: "bottom", label: "Bottom", area: areas.bottom.area, qKw: null, status: "stopped", reason: "Bottom: cargo conductivity could not be evaluated at the cargo temperature. " + ((bulkProps && (bulkProps.reason || (bulkProps.missing && bulkProps.missing.join(", ")))) || "cargo properties") });
        allOk = false;
      } else {
      const bottomSpec = {
        tCold: areas.bottom.wet ? tSea : tAir,
        tIn: tInBot,
        tOut: tOutBot,
        gap: function (a, b) { return dbGap(a, b, areas.bottom.area); },
        outerH: function (tWall) { return shipBottomOuter(tWall); }
      };
      let solved = null;
      if (palmApo) {
        const two = solvePalmBottom(bottomSpec, tInterface, lambdaCargo);
        if (two && two.ok && two.useSinglePhase) {
          solved = solveSeries({
            tHot: tCargo,
            tCold: bottomSpec.tCold,
            tIn: tInBot,
            tOut: tOutBot,
            lambdaSteel: lambdaSteel,
            cargoH: function () {
              return { ok: true, h: lambdaCargo / stagnantM, formula: "h = lambda / delta", source: "TNO 86 M printed p. 9, stagnant layer about 3/4 of coil-to-bottom distance, alpha ≈ lambda/delta", page: "TNO 86 M printed p. 9", ra: 0, evalT: tCargo, propsText: "Cargo lambda " + lambdaCargo + " W/mK at cargo temperature " + tCargo + " °C. Stagnant layer " + (stagnantM * 1000).toFixed(1) + " mm." };
            },
            gap: bottomSpec.gap,
            outerH: bottomSpec.outerH
          });
          if (solved && solved.ok) {
            solved.solidLayer = false;
            solved.phaseNote = "Bottom stayed on the stagnant liquid-layer model because the mushy-layer thickness was not positive.";
          }
        } else {
          solved = two;
        }
      } else if (cargoId === "tallow") {
        const two = solveTallowBottom(bottomSpec, tInterface, lambdaCargo);
        if (two && two.ok && two.useSinglePhase) {
          solved = solveSeries({
            tHot: tCargo,
            tCold: bottomSpec.tCold,
            tIn: tInBot,
            tOut: tOutBot,
            lambdaSteel: lambdaSteel,
            cargoH: function () {
              return { ok: true, h: lambdaCargo / stagnantM, formula: "h = lambda / delta", source: "TNO 86 M printed p. 9, stagnant layer about 3/4 of coil-to-bottom distance, alpha ≈ lambda/delta", page: "TNO 86 M printed p. 9", ra: 0, evalT: tCargo, propsText: "Cargo lambda " + lambdaCargo + " W/mK at cargo temperature " + tCargo + " °C. Stagnant layer " + (stagnantM * 1000).toFixed(1) + " mm." };
            },
            gap: bottomSpec.gap,
            outerH: bottomSpec.outerH
          });
          if (solved && solved.ok) {
            solved.solidLayer = false;
            solved.phaseNote = "Bottom stayed on the stagnant liquid-layer model because the solid-layer thickness was not positive.";
          }
        } else {
          solved = two;
        }
      } else {
        solved = solveSeries({
          tHot: tCargo,
          tCold: bottomSpec.tCold,
          tIn: tInBot,
          tOut: tOutBot,
          lambdaSteel: lambdaSteel,
          cargoH: function () {
            return { ok: true, h: lambdaCargo / stagnantM, formula: "h = lambda / delta", source: "TNO 86 M printed p. 9, stagnant layer about 3/4 of coil-to-bottom distance, alpha ≈ lambda/delta", page: "TNO 86 M printed p. 9", ra: 0, evalT: tCargo, propsText: "Cargo lambda " + lambdaCargo + " W/mK at cargo temperature " + tCargo + " °C. Stagnant layer " + (stagnantM * 1000).toFixed(1) + " mm." };
          },
          gap: bottomSpec.gap,
          outerH: bottomSpec.outerH
        });
      }
      if (!solved || !solved.ok) {
        addSurface({ id: "bottom", label: "Bottom", area: areas.bottom.area, qKw: null, status: "stopped", reason: (solved && solved.reason ? solved.reason : "could not be solved") + (phase && phase.sfcUntabulated ? " " + phase.finding : "") });
        allOk = false;
      } else {
        const row = { id: "bottom", label: "Bottom", area: areas.bottom.area, qKw: solved.qFlux * areas.bottom.area / 1000, U: solved.U, status: "calculated", tInner: solved.tInner, tOuter: solved.tOuter, sources: [solved.cargoSource, solved.outerSource, solved.gapNote], trace: solved.trace, solidLayer: !!solved.solidLayer, deltaM: solved.deltaM, interfaceC: solved.interfaceC, bottomMethod: solved.bottomMethod || null, bottomMethodLabel: solved.bottomMethod ? palmBottomMethodLabel(solved.bottomMethod) : null };
        if (palmApo && solved.bottomMethod) palmBottomMethodUsed = solved.bottomMethod;
        if (cargoId === "tallow" || palmApo) {
          finishSurface(row, null);
          if (solved.phaseNote) row.phase = solved.phaseNote;
          addSurface(row);
        } else {
          allOk = finishSurface(row, solidLayerStop(phase, solved.tInner, tCargo)) && allOk;
          addSurface(row);
        }
      }
      }
    }

    if (cargoId === "tallow") {
      const deckRow = tallowUllage && tallowUllage.ok ? tallowUllage.rows.find(function (row) { return row.id === "deck"; }) : null;
      if (!deckRow) {
        addSurface({ id: "deck", label: "Deck", area: areas.deck.area, qKw: null, status: "stopped", reason: (tallowUllage && tallowUllage.reason) || "Tallow deck ullage balance could not be solved.", gasPath: true, solidLayerPath: false });
        allOk = false;
      } else {
        finishSurface(deckRow, null);
        deckRow.phase = "No solid-fat layer. The deck faces the ullage gas. Deck radiation uses εcargo = 1 as the physical upper bound, not as a measured tallow emissivity.";
        deckRow.solidLayerPath = false;
        deckRow.gasPath = true;
        deckRow.epsCargo = 1;
        deckRow.radiativeUpperBound = true;
        addSurface(deckRow);
      }
    } else {
      const solved = solveSeries({
        tHot: tCargo,
        tCold: tAir,
        tIn: tDeck,
        tOut: 0,
        lambdaSteel: lambdaSteel,
        cargoH: function (tWall) { return ullageDeckFilm(tWall); },
        outerH: function (tWall) { return outerH("air", "hot-up", tWall, tAir, areas.deck.length, salinity, { speed: windSpeed, flowLength: env.L }); }
      });
      if (!solved || !solved.ok) {
        addSurface({ id: "deck", label: "Deck", area: areas.deck.area, qKw: null, status: "stopped", reason: (solved && solved.reason ? solved.reason : "could not be solved") + (phase && phase.sfcUntabulated ? " " + phase.finding : "") });
        allOk = false;
      } else {
        const row = { id: "deck", label: "Deck", area: areas.deck.area, qKw: solved.qFlux * areas.deck.area / 1000, U: solved.U, status: "calculated", tInner: solved.tInner, tOuter: solved.tOuter, sources: [solved.cargoSource, solved.outerSource], trace: solved.trace };
        if (palmApo) {
          finishSurface(row, null);
          row.phase = palmDeckRadiationOf(overrides) === "spectral"
            ? "No mushy layer. The deck faces the ullage gas. A deck temperature does not start a palm-oil solidification check."
            : "No mushy layer. The deck faces the ullage gas. A deck temperature does not start a palm-oil solidification check. Conservative radiation: εcargo = 1 is a physical radiation upper bound, not a palm-oil measurement. Deck paint keeps its own emissivity.";
          row.solidLayerPath = false;
          row.gasPath = true;
          row.epsCargo = palmDeckRadiationOf(overrides) === "conservative" ? 1 : null;
          row.radiativeUpperBound = palmDeckRadiationOf(overrides) === "conservative";
          addSurface(row);
        } else {
          allOk = finishSurface(row, solidLayerStop(phase, solved.tInner, tCargo)) && allOk;
          addSurface(row);
        }
      }
    }

    function endSurface(id, label, tComp) {
      const areaBulk = areas.forward.area;
      if (!Number.isFinite(tComp)) {
        addSurface({
          id: id,
          label: label,
          area: areaBulk,
          qKw: null,
          status: "stopped",
          reason: "The " + (id === "forward" ? "forward" : "aft") + " compartment air temperature is missing. A compartment air temperature was not invented."
        });
        allOk = false;
        return;
      }
      const liquidBulkArea = env.cargoBreadth * areas.fillH;
      const liquidBulkLength = Math.max(areas.fillH, 1e-6);
      const endOuter = function (tWall) {
          if (Math.abs(tWall - tComp) < 1e-9) return { ok: true, h: 0, source: "equal temperature", formula: "equal temperature" };
          const tf = 0.5 * (tWall + tComp);
          if (tf < AIR_TABLE[0].t || tf > AIR_TABLE[AIR_TABLE.length - 1].t) {
            return { ok: false, reason: "Compartment air film temperature " + tf.toFixed(2) + " °C is outside the dry-air table." };
          }
          const air = airProps(tf);
          const ra = rayleigh(air, tWall - tComp, areas.forward.length);
          const corr = churchillChu(ra, air.pr);
          if (!corr.ok) {
            corr.reason = corr.reason + " Calculated Rayleigh number " + ra.toExponential(3) + ".";
            return corr;
          }
          return {
            ok: true,
            h: corr.nu * air.lambda / areas.forward.length,
            ra: ra,
            formula: "Nu = [0.825 + 0.387 Ra^(1/6) / (1 + (0.492/Pr)^(9/16))^(8/27)]^2",
            source: corr.source + ". Compartment air is treated as still air at the entered compartment temperature. Wind speed is not applied inside the compartment. Bulkhead members stay on the compartment side. No sourced fin coefficient was applied to those members. Radiation to unentered compartment wall temperatures was not added.",
            page: "Churchill and Chu 1975; Incropera Eq. 9.26",
            evalT: tf,
            propsText: propLine(air, tf, "Compartment-air film properties")
          };
      };
      if (cargoId === "tallow" && (!tallowUllage || !tallowUllage.ok)) {
        addSurface({ id: id, label: label, area: areaBulk, qKw: null, status: "stopped", reason: "The bulkhead ullage strip could not be solved with the ullage gas and radiation balance. A solid-oil layer was not applied to that strip." });
        allOk = false;
        return;
      }
      const solved = cargoId === "tallow"
        ? solveTallowVertical(liquidBulkLength, { tCold: tComp, tIn: tBulk, tOut: 0, gap: null, outerH: endOuter }, tInterface)
        : palmApo
        ? solvePalmVertical(liquidBulkLength, { tCold: tComp, tIn: tBulk, tOut: 0, gap: null, outerH: endOuter }, tInterface)
        : solveSeries({
          tHot: tCargo,
          tCold: tComp,
          tInnerStart: null,
          tIn: tBulk,
          tOut: 0,
          lambdaSteel: lambdaSteel,
          cargoH: function (tWall) { return cargoVertical(tWall, areas.forward.length); },
          outerH: endOuter
        });
      if (!solved || !solved.ok) {
        addSurface({ id: id, label: label, area: areaBulk, qKw: null, status: "stopped", reason: (solved && solved.reason ? solved.reason : "bulkhead could not be solved") + (phase && phase.sfcUntabulated ? " " + phase.finding : "") });
        allOk = false;
        return;
      }
      let ullageAdd = tallowUllage && tallowUllage.ok
        ? tallowUllage.rows.find(function (row) { return row.id === (id === "forward" ? "forward-ullage" : "aft-ullage"); })
        : null;
      if (palmApo && areas.ullageHeight > 1e-9) {
        const ullageLength = Math.max(areas.ullageHeight, 1e-6);
        const ullageSolved = solveSeries({
          tHot: tCargo,
          tCold: tComp,
          tIn: tBulk,
          tOut: 0,
          lambdaSteel: lambdaSteel,
          cargoH: function (tWall) { return ullageVerticalGas(tWall, ullageLength); },
          outerH: function (tWall) {
            if (Math.abs(tWall - tComp) < 1e-9) return { ok: true, h: 0, source: "equal temperature", formula: "equal temperature" };
            const tf = 0.5 * (tWall + tComp);
            if (tf < AIR_TABLE[0].t || tf > AIR_TABLE[AIR_TABLE.length - 1].t) {
              return { ok: false, reason: "Compartment air film temperature " + tf.toFixed(2) + " °C is outside the dry-air table." };
            }
            const air = airProps(tf);
            const ra = rayleigh(air, tWall - tComp, ullageLength);
            const corr = churchillChu(ra, air.pr);
            if (!corr.ok) {
              corr.reason = corr.reason + " Calculated Rayleigh number " + ra.toExponential(3) + ".";
              return corr;
            }
            return {
              ok: true,
              h: corr.nu * air.lambda / ullageLength,
              ra: ra,
              formula: "Nu = [0.825 + 0.387 Ra^(1/6) / (1 + (0.492/Pr)^(9/16))^(8/27)]^2",
              source: corr.source + ". Bulkhead ullage strip. Characteristic length is the ullage height. Compartment air is treated as still air.",
              evalT: tf,
              propsText: propLine(air, tf, "Compartment-air film properties")
            };
          }
        });
        if (!ullageSolved || !ullageSolved.ok) {
          addSurface({ id: id, label: label, area: areaBulk, qKw: null, status: "stopped", reason: (ullageSolved && ullageSolved.reason) || "The bulkhead ullage strip could not be solved on the gas path." });
          allOk = false;
          return;
        }
        ullageAdd = {
          qKw: ullageSolved.qFlux * (env.cargoBreadth * areas.ullageHeight) / 1000,
          trace: ullageSolved.trace
        };
      }
      let qBulk = solved.qFlux * ((cargoId === "tallow" || palmApo) ? liquidBulkArea : areaBulk) / 1000;
      if (ullageAdd && Number.isFinite(ullageAdd.qKw)) qBulk += ullageAdd.qKw;
      const row = {
        id: id,
        label: label,
        area: areaBulk,
        qKw: qBulk,
        U: solved.U,
        status: "calculated",
        tCavity: tComp,
        tInner: solved.tInner,
        tOuter: solved.tOuter,
        solidLayer: !!solved.solidLayer,
        deltaM: solved.deltaM,
        sources: [solved.cargoSource, solved.outerSource, "Entered compartment air temperature " + tComp + " °C. Compartment length " + (id === "forward" ? env.fwdLength : env.aftLength) + " m was not used to invent an air temperature."].concat((cargoId === "tallow" || palmApo) ? ["Liquid-contact bulkhead area " + liquidBulkArea.toFixed(2) + " m² uses the liquid or mushy-layer path. The ullage strip " + (env.cargoBreadth * areas.ullageHeight).toFixed(2) + " m² uses the gas path and is included in this bulkhead heat loss."] : []),
        trace: (solved.trace || []).concat(ullageAdd && ullageAdd.trace ? ullageAdd.trace : [])
      };
      if (cargoId === "tallow" || palmApo) {
        finishSurface(row, null);
        if (solved.phaseNote) row.phase = solved.phaseNote;
        addSurface(row);
      } else {
        allOk = finishSurface(row, solidLayerStop(phase, solved.tInner, tCargo)) && allOk;
        addSurface(row);
      }
    }

    endSurface("forward", "Forward bulkhead / forward compartment", tFwd);
    endSurface("aft", "Aft bulkhead / aft compartment", tAft);

    const known = surfaces.filter(function (s) { return Number.isFinite(s.qKw); });
    const sum = known.reduce(function (acc, s) { return acc + s.qKw; }, 0);
    if (bulkProps.notes) warnings.push.apply(warnings, bulkProps.notes);
    if (phase) warnings.push(phase.finding);
    if (!Number.isFinite(windSpeed)) warnings.push("Wind speed is missing. Air-side outer films were not calculated as still air.");
    else if (windSpeed === 0) warnings.push("Wind speed was entered as 0 m/s. Air-side outer films use still-air natural convection. The entered value is wind speed, not ship-plus-wind relative speed.");
    else warnings.push("Entered wind speed " + windSpeed + " m/s is wind speed, not ship-plus-wind relative speed. Wind direction was not entered; the flow length is the cargo-region length. Air-side outer films use Cengel Eq. 7-21 below Re 5×10^5, and Incropera 7th ed. Eq. 7.38 from Re 5×10^5 through 10^8.");
    if (!Number.isFinite(shipSpeed)) warnings.push("Ship speed through water is missing. The bottom outer surface stopped. Wind speed was not used as ship speed.");
    else if (shipSpeed === 0) warnings.push("Ship speed through water was entered as 0. The bottom outer surface stopped because a still-water coefficient was not invented and no sourced still-water method was opened.");
    else warnings.push("Entered ship speed through water " + shipSpeed + " m/s is separate from wind speed. The bottom outer surface uses forced convection from that ship speed. Flow length is the cargo-region length, because a distance from the bulb was not entered. Through Re 10^8 the bottom uses Incropera Eq. 7.38. Above Re 10^8 the bottom uses Lienhard 6th ed. Eqs. 6.102 and 6.111. Eq. 7.38 was not extended past 10^8. Side seawater films remain natural convection.");
    warnings.push("If the entered seawater temperature is below the UNESCO/Millero freezing point for the entered salinity, seawater-contact surfaces stop.");
    warnings.push("Fill is limited to 98%. Ullage height is cargo height times (1 − fill). On the default cargo height 6.70 m, 98% fill gives ullage height 0.134 m.");
    warnings.push("Cargo, air, and seawater properties used in a film are evaluated at the film temperature. Garcia Rojas, Coimbra and Telis-Romero, International Journal of Food Properties 16 (2013) 1620–1629, Tables 2–5, soybean oil: dynamic viscosity 28.001 and 14.997 mPa·s and conductivity 0.154 and 0.155 W/mK at 40 and 60 °C. The user calculated Prandtl numbers 356 and 197. Soybean oil was not added to the cargo list. The finding is recorded only as a reason to keep film-temperature properties.");
    warnings.push("Wing tanks and the double bottom are empty.");
    warnings.push("Coil-to-bottom distance " + coilDistanceMm + " mm. Stagnant layer " + (stagnantM * 1000).toFixed(1) + " mm, taken as 3/4 of that distance (TNO 86 M printed p. 9).");
    warnings.push("Steel conductivity is the provisional editable default 52 W/mK (Pachis 2018 p. 38).");
    warnings.push("The cargo tank interior has no members, so no cargo-side fin effect was applied. Ordinary members in the wing tanks and double bottom were not given a separate fin multiplier. A shape factor and a fin model were not both added for the same contribution.");
    warnings.push("Painted-steel emissivity default 0.90 is from the BS 5422:2009 table reproduced by Rockwool: steel, black painted, 0.90. The same table gives paint, other colours 0.90, paint white 0.85, and paint black 0.95.");
    const stopped = surfaces.filter(function (row) { return row.status === "stopped"; });
    const provisional = (cargoId === "tallow" || palmApo) && surfaces.some(function (row) { return row.status === "calculated"; });
    if (!allOk) warnings.push("Some surfaces stopped, so a verified tank total is not given.");
    if (palmApo) {
      warnings.push("Ordinary crude palm oil uses the APO dataset. Lee red palm oil stays separate and was not mixed into this curve.");
      warnings.push("The 50 °C keeping-hot calculation is a ready-for-discharge cargo scenario. Codex CXC 36-1987 printed p. 10 Table 1: palm oil carriage 32–40 °C and loading/discharge 50–55 °C. A separate model is required for 32–40 °C semi-solid bulk cargo.");
      warnings.push("APO reference interface " + tInterface + " °C is the printed Table 3 melting-range end. Temperatures below 38.67 °C are not treated automatically as 100% solid. Zaliha et al. 2018 RBD palm oil completely melted at 43.0 °C; that 43 °C value is a separate refined-oil reference and is not combined with APO, palm olein, or palm stearin.");
      warnings.push(palmBottomMethodUsed === "ashrae-fat" || palmBottomModelOf(overrides) === "ashrae-fat" ? palmAshraeNote() : palmMushyNote());
      warnings.push("Bottom selection: " + palmBottomMethodLabel(palmBottomModelOf(overrides)) + ". Bottom method used: " + (palmBottomMethodUsed ? palmBottomMethodLabel(palmBottomMethodUsed) : "not calculated") + ".");
      if (palmBottomModelOf(overrides) === "okafor") warnings.push("The Okafor-only path was selected. It is not presented as the ASHRAE general fat model.");
      warnings.push(palmDeckRadiationOf(overrides) === "spectral"
        ? palmSpectralUnavailable(tCargo)
        : "Deck radiation option: conservative radiation. εcargo = 1 is a physical radiation upper bound, not a palm-oil measurement. Deck paint keeps its own emissivity. Crude-oil 0.95 was not copied. The measured band 600–4100 cm^−1 covers " + (palmBandFraction(tCargo) * 100).toFixed(2) + "% of blackbody emission at " + Number(tCargo).toFixed(2) + " °C. A real total emissivity needs the missing long-wave optical data or a direct total-emissivity measurement.");
      warnings.push("The solidified region is treated as a stationary conduction-weighted mushy layer. Real formation and thickness depend on voyage time, cooling rate and motion. This is a physical reference calculation, not a ship-verified result.");
      warnings.push("Port and starboard ullage, the deck gas path, and bulkhead ullage strips stay on the gas path. An ullage plate temperature does not start a palm-oil solidification check.");
      if (Math.abs(tCargo - 50) < 1e-9) warnings.push("Ready-for-discharge cargo scenario at 50 °C.");
    }
    if (cargoId === "tallow") {
      warnings.push("Tallow method: Cavalcanti 2008 O-SB density Table 37 and dynamic viscosity Table 16, linear density and ln(mu) versus 1/T(K). Newtonian approximation is a reference pre-calculation only from 50 to 80 °C. Specific heat is CHRIS 0.478, not O-SB. Liquid conductivity is ASHRAE melted beef fat 0.190 W/(m·K) at 35 °C, not O-SB. Sensitivity viscosity is the Smanalieva cow visceral fat relation from printed p. 29. The two viscosities are not exact upper and lower bounds for all tallow types.");
      warnings.push("Reference interface scenario " + tInterface + " °C. Cavalcanti observed O-SB solid at 40 °C and liquid at 50 °C. Those observations are not a precise crystallization temperature. Sensitivity scenarios are 40 °C and 50 °C. For bulk 55 °C and interface 45 °C, the liquid film temperature is 50 °C, which the Cavalcanti data covers. For the 40 °C scenario, the film temperature 47.5 °C is outside that data and was not extended. Physical validation needs the real cargo solid-fat fraction or a DSC cooling curve.");
      warnings.push(tallowSolidNote());
      warnings.push("Port and starboard ullage are the gas region above the liquid. A cold ullage plate does not start a solidification check. Ullage uses gas convection and radiation only. Deck radiation uses εcargo = 1 as the physical upper bound of radiative emission, not as a measured tallow emissivity. The reference result is not a verified O-SB result.");
      if (!(tCargo >= 50 && tCargo <= 80)) warnings.push("Cargo temperature " + tCargo + " °C is outside the Newtonian reference range 50–80 °C. Tallow surface results that need liquid O-SB properties are provisional or Unavailable.");
      if (tInterface === 40 && tCargo === 55) warnings.push("The 40 °C interface scenario has liquid film temperature 47.5 °C, which is outside the Cavalcanti O-SB liquid table. That scenario is marked and the data were not extended.");
    }

    const result = {
      ok: allOk,
      complete: allOk,
      cargoId: cargoId,
      cargoLabel: cargo.label,
      tCargo: tCargo,
      draft: draft,
      tAir: tAir,
      tSea: tSea,
      surfaces: surfaces,
      totalKw: allOk ? sum : null,
      partialKw: sum,
      areas: areas,
      warnings: warnings,
      phaseFinding: phase ? phase.finding : "",
      provisional: provisional,
      verifiedOsb: false,
      missing: [],
      tallowInterfaceC: cargoId === "tallow" ? tInterface : null,
      palmInterfaceC: palmApo ? tInterface : null,
      palmReadyForDischarge: palmApo && Math.abs(tCargo - 50) < 1e-9,
      palmBottomModel: palmApo ? palmBottomModelOf(overrides) : null,
      palmBottomSelectionLabel: palmApo ? palmBottomMethodLabel(palmBottomModelOf(overrides)) : null,
      palmBottomMethodUsed: palmApo ? palmBottomMethodUsed : null,
      palmBottomModelLabel: palmApo ? (palmBottomMethodUsed ? palmBottomMethodLabel(palmBottomMethodUsed) : palmBottomMethodLabel(palmBottomModelOf(overrides))) : null,
      palmDeckRadiation: palmApo ? palmDeckRadiationOf(overrides) : null,
      palmDeckRadiationLabel: palmApo ? (palmDeckRadiationOf(overrides) === "spectral" ? "Spectral model" : "Conservative radiation, εcargo = 1") : null,
      palmBandFraction: palmApo ? palmBandFraction(tCargo) : null,
      deckEpsCargo: palmApo && palmDeckRadiationOf(overrides) === "conservative" ? 1 : (cargoId === "tallow" ? 1 : null),
      tallowSolidLambda: cargoId === "tallow" ? TALLOW_SOLID_LAMBDA : null,
      tallowSolidLambdaOsb: cargoId === "tallow" ? false : null,
      tallowAktayLambda: cargoId === "tallow" ? TALLOW_AKTAY_LAMBDA : null,
      reason: allOk ? "" : stopped.map(function (row) {
        return row.label + ": " + (row.reason || "stopped");
      }).join(" ")
    };
    if (cargoId === "tallow") {
      const deckRow = surfaces.find(function (row) { return row.id === "deck"; });
      result.radiativeUpperBound = deckRow && deckRow.status === "calculated" ? {
        qKw: deckRow.qKw,
        epsCargo: 1,
        note: "Deck radiative upper bound. εcargo = 1 is the physical upper bound of radiative emission for the given temperatures, not a measured tallow emissivity."
      } : { qKw: null, epsCargo: 1, note: "Deck radiative upper bound was not calculated." };
      result.referenceScenario = {
        interfaceC: tInterface,
        label: "Reference interface scenario",
        verifiedOsb: false,
        partialKw: result.partialKw,
        totalKw: result.totalKw
      };
    }
    if (cargoId === "tallow" && !input.tallowSensitivity && !input.tallowInterfaceScenario) {
      const sensitivityOverrides = Object.assign({}, overrides, { tallowViscosity: "smanalieva" });
      delete sensitivityOverrides.viscosityCs;
      const sensitivity = calculate(Object.assign({}, input, { tallowSensitivity: true, overrides: sensitivityOverrides }));
      result.sensitivity = {
        totalKw: sensitivity.totalKw,
        partialKw: sensitivity.partialKw,
        complete: sensitivity.complete,
        provisional: sensitivity.provisional,
        reason: sensitivity.reason,
        surfaces: sensitivity.surfaces,
        mu55: Cargoes.tallowMuSmanalieva(55),
        note: "Sensitivity heat loss uses the Smanalieva cow visceral fat viscosity and the Cavalcanti O-SB density. It is not an exact upper or lower bound for all tallow types."
      };
      result.interfaceSensitivity = [40, 50].map(function (ti) {
        const scenario = calculate(Object.assign({}, input, { tallowInterfaceScenario: true, tallowInterfaceC: ti }));
        const filmT = tallowFilmC(tCargo, ti);
        const outside = !(filmT >= 50 && filmT <= 80);
        return {
          interfaceC: ti,
          filmC: filmT,
          outsideCavalcantiData: outside,
          partialKw: scenario.partialKw,
          totalKw: scenario.totalKw,
          complete: scenario.complete,
          surfaces: scenario.surfaces,
          note: outside
            ? ("Interface " + ti + " °C gives liquid film temperature " + filmT.toFixed(1) + " °C, which is outside the Cavalcanti O-SB liquid data. The data were not extended. Surfaces that need that film stay marked.")
            : ("Interface " + ti + " °C sensitivity scenario. Liquid film temperature " + filmT.toFixed(1) + " °C is inside the Cavalcanti O-SB liquid table. This is not a verified O-SB result.")
        };
      });
    }
    return result;
  }

  const KCAL_J = 4186.8;
  const SURFACE_ORDER = [
    "port-wet", "port-dry", "port-ullage-wet", "port-ullage-dry",
    "starboard-wet", "starboard-dry", "starboard-ullage-wet", "starboard-ullage-dry",
    "bottom", "deck", "forward", "aft"
  ];

  function kcalPerHour(kw) {
    return kw * 3600000 / KCAL_J;
  }

  function comparisonTemperature(cargo, customTemperatures) {
    const custom = customTemperatures && customTemperatures[cargo.id];
    const customNumber = custom === "" || custom == null ? NaN : Number(custom);
    if (Number.isFinite(customNumber)) return { tCargo: customNumber, custom: true };
    return { tCargo: cargo.unloading, custom: false };
  }

  function comparisonOverrides(cargoId, input) {
    const overrides = {};
    if (input.selectedCargoId === cargoId) {
      const entered = input.overrides || {};
      if (entered.rho > 0) overrides.rho = entered.rho;
      if (entered.beta > 0) overrides.beta = entered.beta;
      if (entered.viscosityCs > 0) overrides.viscosityCs = entered.viscosityCs;
    }
    if (cargoId === "palm-oil") {
      overrides.palmProduct = "palm-oil";
      const entered = input.overrides || {};
      if (input.selectedCargoId === "palm-oil") {
        if (entered.palmBottomModel) overrides.palmBottomModel = entered.palmBottomModel;
        if (entered.palmDeckRadiation) overrides.palmDeckRadiation = entered.palmDeckRadiation;
      }
    }
    if (cargoId === "molasses") {
      overrides.molassesType = input.molassesType || "";
      if (input.brix > 0) overrides.brix = input.brix;
    }
    return overrides;
  }

  function compare(input) {
    const model = input.model;
    const fill = input.fill;
    const draft = input.draft;
    const areas = Number.isFinite(fill) ? areasFromModel(model, Number.isFinite(draft) ? draft : 0, fill) : null;
    const surfaceIds = [];
    if (areas) {
      SURFACE_ORDER.forEach(function (id) {
        const patch = id === "port-wet" ? areas.portLiquidWet
          : id === "port-dry" ? areas.portLiquidDry
          : id === "port-ullage-wet" ? areas.portUllageWet
          : id === "port-ullage-dry" ? areas.portUllageDry
          : id === "starboard-wet" ? areas.starboardLiquidWet
          : id === "starboard-dry" ? areas.starboardLiquidDry
          : id === "starboard-ullage-wet" ? areas.starboardUllageWet
          : id === "starboard-ullage-dry" ? areas.starboardUllageDry
          : id === "bottom" ? areas.bottom
          : id === "deck" ? areas.deck
          : id === "forward" ? areas.forward
          : areas.aft;
        const ullage = id.indexOf("ullage") >= 0;
        if (ullage && !(areas.portUllage.area > 1e-6)) return;
        if (ullage && !(patch && patch.area > 1e-9)) return;
        if (patch) surfaceIds.push({ id: id, label: patch.label || id, area: patch.area });
      });
    }
    const labelById = {
      "port-wet": "Port side, seawater",
      "port-dry": "Port side, air",
      "port-ullage-wet": "Port ullage, seawater",
      "port-ullage-dry": "Port ullage, air",
      "starboard-wet": "Starboard side, seawater",
      "starboard-dry": "Starboard side, air",
      "starboard-ullage-wet": "Starboard ullage, seawater",
      "starboard-ullage-dry": "Starboard ullage, air",
      bottom: "Bottom",
      deck: "Deck",
      forward: "Forward bulkhead / forward compartment",
      aft: "Aft bulkhead / aft compartment"
    };
    surfaceIds.forEach(function (surface) { surface.label = labelById[surface.id] || surface.label; });

    const rows = Cargoes.CARGOS.map(function (cargo) {
      const temp = comparisonTemperature(cargo, input.customTemperatures);
      const overrides = comparisonOverrides(cargo.id, input);
      const result = calculate({
        model: model,
        draft: draft,
        tAir: input.tAir,
        tSea: input.tSea,
        tFwd: input.tFwd,
        tAft: input.tAft,
        windSpeed: input.windSpeed,
        shipSpeed: input.shipSpeed,
        cargoId: cargo.id,
        tCargo: temp.tCargo,
        fill: fill,
        salinity: input.salinity,
        lambdaSteel: input.lambdaSteel,
        emissivity: input.emissivity,
        coilDistanceMm: input.coilDistanceMm,
        overrides: overrides
      });
      const byId = {};
      (result.surfaces || []).forEach(function (row) { byId[row.id] = row; });
      const surfaces = surfaceIds.map(function (surface) {
        const row = byId[surface.id];
        if (row && row.status !== "stopped" && Number.isFinite(row.qKw)) {
          return { id: surface.id, available: true, qKw: row.qKw, kcalH: kcalPerHour(row.qKw) };
        }
        const reason = row && row.reason ? row.reason : (result.reason || ((result.missing && result.missing.length) ? ("Missing input or property: " + result.missing.join(", ") + ".") : "This surface was not calculated."));
        return { id: surface.id, available: false, reason: reason };
      });
      const totalAvailable = !!(result.complete && Number.isFinite(result.totalKw));
      const reasons = [];
      function addReason(text) {
        if (!text || reasons.indexOf(text) >= 0) return;
        reasons.push(text);
      }
      if (cargo.id === "molasses" && (!(overrides.molassesType === "cane" || overrides.molassesType === "beet") || !(overrides.brix > 0))) {
        addReason("Molasses type and Brix are required.");
      }
      if (result.missing && result.missing.length) addReason("Missing input or property: " + result.missing.join(", ") + ".");
      const stoppedLabels = {};
      surfaces.forEach(function (surface, index) {
        if (surface.available || !surface.reason) return;
        const key = String(surface.reason).replace(/Inner wall [0-9.]+ °C, cargo [0-9.]+ °C\.\s*/g, "").replace(/\s+/g, " ").trim();
        if (!stoppedLabels[key]) stoppedLabels[key] = [];
        stoppedLabels[key].push(surfaceIds[index].label);
      });
      Object.keys(stoppedLabels).forEach(function (reason) {
        if ((result.missing || []).length && reason.indexOf("Missing input or property") >= 0) return;
        addReason(stoppedLabels[reason].join(", ") + ": " + reason);
      });
      if (!totalAvailable && !(result.surfaces && result.surfaces.length)) addReason(result.reason);
      return {
        cargoId: cargo.id,
        label: cargo.label,
        tCargo: temp.tCargo,
        custom: temp.custom,
        surfaces: surfaces,
        totalAvailable: totalAvailable,
        totalKw: totalAvailable ? result.totalKw : null,
        totalKcalH: totalAvailable ? kcalPerHour(result.totalKw) : null,
        partialKw: result.partialKw,
        provisional: !!result.provisional,
        sensitivityKw: result.sensitivity ? result.sensitivity.totalKw : null,
        sensitivityPartialKw: result.sensitivity ? result.sensitivity.partialKw : null,
        sensitivityComplete: result.sensitivity ? result.sensitivity.complete : false,
        sensitivityNote: result.sensitivity ? result.sensitivity.note : "",
        referenceInterfaceC: result.tallowInterfaceC,
        radiativeUpperBoundKw: result.radiativeUpperBound ? result.radiativeUpperBound.qKw : null,
        interfaceSensitivity: result.interfaceSensitivity || null,
        verifiedOsb: false,
        reasons: reasons
      };
    });

    function highest(values) {
      const valid = values.filter(function (value) { return value != null && Number.isFinite(value); });
      if (!valid.length) return null;
      return Math.max.apply(null, valid);
    }
    const surfaceMax = surfaceIds.map(function (surface, index) {
      return highest(rows.map(function (row) { return row.surfaces[index].available ? row.surfaces[index].qKw : null; }));
    });
    const totalMax = highest(rows.map(function (row) { return row.totalAvailable ? row.totalKw : null; }));
    const winners = rows.filter(function (row) { return row.totalAvailable && totalMax != null && Math.abs(row.totalKw - totalMax) <= 1e-8 * Math.max(1, Math.abs(totalMax)); });
    const unavailable = rows.filter(function (row) { return !row.totalAvailable; }).map(function (row) {
      return { cargoId: row.cargoId, label: row.label, reasons: row.reasons };
    });
    return {
      surfaces: surfaceIds,
      rows: rows,
      surfaceMax: surfaceMax,
      totalMax: totalMax,
      winners: winners.map(function (row) { return row.label; }),
      unavailable: unavailable
    };
  }

  function stopReason(result) {
    if (result.reason) return result.reason;
    if (result.missing && result.missing.length) return "Missing input or property: " + result.missing.join(", ") + ".";
    const stopped = (result.surfaces || []).filter(function (row) { return row.status === "stopped"; });
    if (stopped.length) {
      return stopped.map(function (row) { return row.label + ": " + (row.reason || "stopped"); }).join(" ");
    }
    return "The voyage heat loss could not be calculated.";
  }

  function heatUp(input) {
    const boiler = input.boilerCapacityKw;
    const enteredSpare = input.sparePowerKw;
    const boilerEntered = Number.isFinite(boiler);
    const spareEntered = Number.isFinite(enteredSpare);
    const fill = input.fill;
    const volume = input.model && input.model.volumes ? input.model.volumes.cargo_m3 : NaN;
    const rows = Cargoes.CARGOS.map(function (cargo) {
      const temps = Cargoes.temperatureOf(cargo.id) || {};
      const carriage = cargo.voyage;
      const unloading = cargo.unloading;
      const overrides = comparisonOverrides(cargo.id, input);
      const voyage = calculate({
        model: input.model,
        draft: input.draft,
        tAir: input.tAir,
        tSea: input.tSea,
        tFwd: input.tFwd,
        tAft: input.tAft,
        windSpeed: input.windSpeed,
        shipSpeed: input.shipSpeed,
        cargoId: cargo.id,
        tCargo: carriage,
        fill: fill,
        salinity: input.salinity,
        lambdaSteel: input.lambdaSteel,
        emissivity: input.emissivity,
        coilDistanceMm: input.coilDistanceMm,
        overrides: overrides
      });
      const voyageAvailable = !!(voyage.complete && Number.isFinite(voyage.totalKw));
      const props = Cargoes.propertiesAt(cargo.id, carriage, overrides);
      const cpSource = Cargoes.specificHeatSource(cargo.id);
      let massKg = null;
      let massReason = "";
      let cp = null;
      if (props && props.ok && Number.isFinite(volume) && Number.isFinite(fill) && fill > 0 && fill <= 0.98) {
        massKg = volume * fill * props.rho;
        cp = props.cp;
      } else if (!(props && props.ok)) {
        massReason = "Density at the carriage temperature was not available, so cargo mass was not calculated. " + ((props && (props.reason || (props.missing && props.missing.join(", ")))) || "property table");
      } else {
        massReason = "Tank volume or fill was not available, so cargo mass was not calculated.";
      }
      const row = {
        cargoId: cargo.id,
        label: cargo.label,
        carriage: carriage,
        unloading: unloading,
        voyageAvailable: voyageAvailable,
        voyageKw: voyageAvailable ? voyage.totalKw : null,
        voyageKcalH: voyageAvailable ? kcalPerHour(voyage.totalKw) : null,
        voyageReason: voyageAvailable ? "" : stopReason(voyage),
        massKg: massKg,
        massReason: massReason,
        cp: cp,
        cpSource: cpSource ? cpSource.source : "",
        spareKw: null,
        spareSource: "",
        hours: null,
        heatUpAvailable: false,
        reason: "",
        latentNote: "Latent heat was not included. A sourced latent heat for this cargo in this temperature interval was not applied."
      };
      if (cargo.id === "tallow") {
        row.latentNote = "Latent heat was not included. Carriage " + carriage + " °C " + ((carriage >= 50 && carriage <= 80) ? "is inside the O-SB liquid table only if every film temperature is also inside 50–80 °C." : "is outside the O-SB liquid table 50–80 °C.") + " Cavalcanti Table 37 marks O-SB solid at 40 °C. A sourced latent heat for O-SB was not opened. Goodrum 54.4 °C is a Griffin-sample heating temperature at which complete melting was observed, not the O-SB solidification temperature.";
        row.voyageProvisional = !!voyage.provisional;
        row.sensitivityVoyageKw = voyage.sensitivity ? voyage.sensitivity.totalKw : null;
      }
      if (cargo.id === "palm-oil") {
        row.latentNote = "Latent heat was not included. Carriage " + carriage + " °C is inside the Codex 32–40 °C semi-solid bulk range. The liquid path was not run for that carriage range. MPOB TT No. 375 Table 1 still reports solid fat for the palm-oil SRM at 35 °C and 40 °C. A sourced latent heat was not applied.";
      }
      if (!voyageAvailable) {
        row.reason = "Unavailable. Voyage heat loss at the carriage temperature could not be calculated. " + row.voyageReason;
        return row;
      }
      if (!boilerEntered) {
        row.reason = "Boiler capacity is required.";
        return row;
      }
      const calculatedSpare = boiler - voyage.totalKw;
      row.calculatedSpareKw = calculatedSpare;
      if (spareEntered) {
        row.spareKw = enteredSpare;
        row.spareSource = "Entered spare power " + enteredSpare + " kW. Calculated spare power, boiler capacity minus voyage heat loss, is " + calculatedSpare.toFixed(2) + " kW.";
      } else {
        row.spareKw = calculatedSpare;
        row.spareSource = "Spare power is boiler capacity minus the voyage heat loss.";
      }
      if (!(row.spareKw > 0)) {
        row.reason = "The spare power does not cover the voyage heat loss.";
        return row;
      }
      if (!(massKg > 0) || !(cp > 0)) {
        row.reason = "Unavailable. " + (massReason || "Specific heat was not available.");
        return row;
      }
      const rise = unloading - carriage;
      if (!(rise > 0)) {
        row.hours = 0;
        row.heatUpAvailable = true;
        row.reason = rise === 0 ? "Already at the unloading temperature." : "The unloading temperature is below the carriage temperature.";
        return row;
      }
      row.hours = massKg * cp * rise / (row.spareKw * 1000) / 3600;
      row.heatUpAvailable = true;
      row.reason = "";
      return row;
    });
    return {
      boilerEntered: boilerEntered,
      spareEntered: spareEntered,
      note: boilerEntered
        ? "Heat-up uses the voyage heat loss at each cargo's carriage temperature, the same tank, and the same boundary conditions. Spare power is boiler capacity minus that voyage heat loss, unless a spare power was entered. Time is sensible heat divided by spare power."
        : "Boiler capacity is required. A boiler size was not invented.",
      rows: rows
    };
  }

  function palmAshraeBottomReference(lambdaLiquid) {
    const lam = lambdaLiquid > 0 ? lambdaLiquid : 0.1649;
    const D = 0.040;
    const Tb = 50;
    const Ti = 40;
    const Te = 10;
    const Rext = 0.040;
    let lo = 1e-6;
    let hi = D - 1e-6;
    let delta = 0.5 * (lo + hi);
    let q = 0;
    let Tw = Ti;
    for (let i = 0; i < 80; i += 1) {
      delta = 0.5 * (lo + hi);
      q = lam * (Tb - Ti) / (D - delta);
      Tw = Te + q * Rext;
      const integral = Cargoes.choiOkosFatIntegral(Tw, Ti);
      const thick = integral / q;
      if (thick > delta) lo = delta;
      else hi = delta;
    }
    delta = 0.5 * (lo + hi);
    q = lam * (Tb - Ti) / (D - delta);
    Tw = Te + q * Rext;
    return {
      qFlux: q,
      tInner: Tw,
      deltaM: delta,
      lambdaLiquid: lam,
      note: "Software verification example, not a ship result. Liquid conductivity " + lam + " W/(m·K). Mushy region uses the 2018 ASHRAE Table 1 fat correlation."
    };
  }

  root.HeatLossEngine = {
    calculate: calculate,
    palmAshraeBottomReference: palmAshraeBottomReference,
    compare: compare,
    heatUp: heatUp,
    areasFromModel: areasFromModel,
    seawaterProps: seawaterProps,
    airProps: airProps,
    kcalPerHour: kcalPerHour
  };
})(typeof window !== "undefined" ? window : globalThis);
