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

  // Engineering ToolBox, kuru hava, 1 atm, 250–375 K.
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
  // Eq.8 yoğunluk S kg/kg; Eq.9 cp S g/kg; Eq.13 iletkenlik S g/kg, sonuç mW; Eq.22–23 viskozite S kg/kg.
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
    // Budiša vd. 2023, basılı s.567, Tablo 1, Denklem 7. 10^4 ≤ Ra < 10^13. Film sıcaklığı.
    if (ra < 1e4 || ra >= 1e13) return { ok: false, reason: "Düşey dış yüzey Churchill–Chu aralığı 10^4 ≤ Ra < 10^13 dışında." };
    const nu = Math.pow(0.825 + 0.387 * Math.pow(ra, 1 / 6) / Math.pow(1 + Math.pow(0.492 / pr, 9 / 16), 8 / 27), 2);
    return { ok: true, nu: nu, source: "Budiša vd. 2023 Tablo 1 Denklem 7" };
  }

  function horizontalExternal(ra, hotUpperOrColdLower) {
    // Budiša vd. 2023 Tablo 1 Denklem 8.1–8.3
    if (hotUpperOrColdLower) {
      if (ra >= 1e4 && ra < 1e7) return { ok: true, nu: 0.54 * Math.pow(ra, 0.25), source: "Budiša vd. 2023 Denklem 8.1" };
      if (ra >= 1e7 && ra < 1e11) return { ok: true, nu: 0.15 * Math.pow(ra, 1 / 3), source: "Budiša vd. 2023 Denklem 8.2" };
      return { ok: false, reason: "Yatay dış yüzey Denklem 8.1–8.2 Ra aralığı dışında." };
    }
    if (ra >= 1e5 && ra < 1e11) return { ok: true, nu: 0.27 * Math.pow(ra, 0.25), source: "Budiša vd. 2023 Denklem 8.3" };
    return { ok: false, reason: "Yatay dış yüzey Denklem 8.3 Ra aralığı dışında." };
  }

  function cavityVertical(ra, pr, aspectHB) {
    // Budiša 2023 Denklem 9.1–9.2; Pachis 2018 A.13–A.14. Karakteristik boy cidar aralığı.
    const group = ra * pr / (0.2 + pr);
    if (aspectHB >= 1 && aspectHB < 2) {
      if (pr < 1e-3 || pr > 1e5 || group < 1e3) return { ok: false, reason: "Düşey boşluk Catton 9.1 / A.14 geçerlilik aralığı dışında." };
      return { ok: true, nu: 0.18 * Math.pow(group, 0.29), source: "Budiša 2023 Denklem 9.1 / Pachis A.14" };
    }
    if (aspectHB >= 2 && aspectHB <= 10) {
      if (pr > 1e5 || ra < 1e3 || ra > 1e10) return { ok: false, reason: "Düşey boşluk Catton 9.2 / A.13 geçerlilik aralığı dışında." };
      return { ok: true, nu: 0.22 * Math.pow(group, 0.28) * Math.pow(aspectHB, -0.25), source: "Budişa 2023 Denklem 9.2 / Pachis A.13" };
    }
    return { ok: false, reason: "Düşey boşluk H/B oranı Catton 1–10 aralığı dışında." };
  }

  function cavityHorizontalHeatedBelow(ra, pr) {
    // Pachis 2018 A.22 Globe–Dropkin, 3e5 ≲ Ra ≲ 7e9
    if (ra < 3e5 || ra > 7e9) return { ok: false, reason: "Alttan ısıtılan yatay boşluk Globe–Dropkin aralığı dışında." };
    return { ok: true, nu: 0.069 * Math.pow(ra, 1 / 3) * Math.pow(pr, 0.074), source: "Pachis 2018 A.22 Globe–Dropkin" };
  }

  function hollands(ra) {
    // Budiša 2023 Denklem 10; Pachis 2018 A.23. Ra < 10^8; köşeli parantez negatifse sıfır.
    if (!(ra < 1e8)) return { ok: false, reason: "Hollands yatay boşluk bağıntısı Ra < 10^8 ister." };
    const a = Math.max(0, 1 - 1708 / Math.max(ra, 1e-9));
    const b = Math.max(0, Math.pow(ra, 1 / 3) / 18 - 1);
    return { ok: true, nu: 1 + 1.44 * a + b, source: "Budişa 2023 Denklem 10 / Pachis A.23 Hollands" };
  }

  function radiationH(t1C, t2C, eps) {
    const t1 = kelvin(t1C);
    const t2 = kelvin(t2C);
    const denom = 1 / eps + 1 / eps - 1;
    return SIGMA * (t1 + t2) * (t1 * t1 + t2 * t2) / denom;
  }

  function cargoVerticalFilm(propsBulk, propsFilm, propsWall, dT, L) {
    if (!(Math.abs(dT) > 1e-9)) return { ok: true, h: 0, nu: 0, ra: 0, source: "eşit sıcaklık" };
    const raFilm = rayleigh(propsFilm, dT, L);
    const raBulk = rayleigh({
      beta: propsBulk.beta,
      nu: propsBulk.nu,
      pr: propsBulk.pr
    }, dT, L);
    // Akagi 1966 s.S4 Denklem 7: 10^4 < GrPr < 10^9; viskozite dışındakiler film sıcaklığında.
    // Kargo içi elemansız olduğu için L yüzey yüksekliğidir; stiffener aralığı kullanılmaz.
    if (raBulk > 1e4 && raBulk < 1e9 && propsBulk.nu > 0 && propsWall.nu > 0) {
      const nu = 0.662 * Math.pow(raBulk, 0.25) * Math.pow(propsBulk.nu / propsWall.nu, 0.21);
      return { ok: true, h: nu * propsFilm.lambda / L, nu: nu, ra: raBulk, source: "Akagi 1966 Denklem 7" };
    }
    // TNO 86 M basılı s.8 Denklem 1–2; film sıcaklığı; geçiş 10^8–10^9.
    if (raFilm > 0 && raFilm < 1e8) {
      const nu = 0.652 * Math.pow(raFilm, 0.25);
      return { ok: true, h: nu * propsFilm.lambda / L, nu: nu, ra: raFilm, source: "TNO 86 M Denklem 1, laminer düşey" };
    }
    if (raFilm >= 1e8) {
      const nu = 0.129 * Math.pow(raFilm, 1 / 3);
      return { ok: true, h: nu * propsFilm.lambda / L, nu: nu, ra: raFilm, source: "TNO 86 M Denklem 2, türbülanslı düşey" };
    }
    return { ok: false, reason: "Kargo tarafı Ra hesaplanamadı." };
  }

  function filmPropsCargo(id, tFilm, tBulk, tWall, overrides) {
    const film = Cargoes.propertiesAt(id, tFilm, overrides);
    const bulk = Cargoes.propertiesAt(id, tBulk, overrides);
    const wall = Cargoes.propertiesAt(id, tWall, overrides);
    if (!film.ok) return film;
    if (!bulk.ok) return bulk;
    if (!wall.ok) return wall;
    film.pr = film.mu * film.cp / film.lambda;
    film.beta = film.beta;
    bulk.pr = bulk.mu * bulk.cp / bulk.lambda;
    wall.pr = wall.mu * wall.cp / wall.lambda;
    return { ok: true, film: film, bulk: bulk, wall: wall };
  }

  function outerH(kind, orientation, tWall, tAmb, L, salinity) {
    if (Math.abs(tWall - tAmb) < 1e-9) return { ok: true, h: 0, source: "eşit sıcaklık" };
    const tf = 0.5 * (tWall + tAmb);
    if (kind === "sea" && (tf <= 0 || tf >= 180 || salinity <= 0 || salinity >= 160)) {
      return { ok: false, reason: "Deniz suyu özellikleri Sharqawy geçerlilik aralığı dışında." };
    }
    const props = kind === "sea" ? seawaterProps(tf, salinity) : airProps(tf);
    const ra = rayleigh(props, tWall - tAmb, L);
    let corr;
    if (orientation === "vertical") corr = churchillChu(ra, props.pr);
    else if (orientation === "hot-up") corr = horizontalExternal(ra, true);
    else corr = horizontalExternal(ra, false);
    if (!corr.ok) return corr;
    return { ok: true, h: corr.nu * props.lambda / L, ra: ra, source: corr.source };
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
    const endOuter = splitVertical(0, env.D, draft);
    return {
      portLiquidWet: { area: L * sideLiquid.wet, length: Math.max(sideLiquid.wet, 1e-6), orientation: "vertical" },
      portLiquidDry: { area: L * sideLiquid.dry, length: Math.max(sideLiquid.dry, 1e-6), orientation: "vertical" },
      starboardLiquidWet: { area: L * sideLiquid.wet, length: Math.max(sideLiquid.wet, 1e-6), orientation: "vertical" },
      starboardLiquidDry: { area: L * sideLiquid.dry, length: Math.max(sideLiquid.dry, 1e-6), orientation: "vertical" },
      portUllage: { area: L * sideUllageH, length: Math.max(sideUllageH, 1e-6), orientation: "vertical" },
      starboardUllage: { area: L * sideUllageH, length: Math.max(sideUllageH, 1e-6), orientation: "vertical" },
      bottom: { area: L * cargoB, length: Math.max(Math.min(L, cargoB), 1e-6), orientation: "hot-down", wet: draft > 0 },
      deck: { area: L * cargoB, length: Math.max(Math.min(L, cargoB), 1e-6), orientation: "hot-up" },
      forward: { area: cargoB * cargoH, length: cargoH, orientation: "vertical" },
      aft: { area: cargoB * cargoH, length: cargoH, orientation: "vertical" },
      endOuterWet: { area: env.B * endOuter.wet, length: Math.max(endOuter.wet, 1e-6) },
      endOuterDry: { area: env.B * endOuter.dry, length: Math.max(endOuter.dry, 1e-6) },
      sideSplit: side,
      liquidSplit: sideLiquid,
      fillH: fillH,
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
    let tInner = 0.5 * (args.tHot + args.tCold);
    let tOuter = 0.5 * (args.tHot + args.tCold);
    let last = null;
    for (let i = 0; i < 50; i += 1) {
      const cargo = args.cargoH(tInner);
      if (!cargo.ok) return cargo;
      const outer = args.outerH(tOuter);
      if (!outer.ok) return outer;
      let hGap = 0;
      let gapNote = "tek cidar";
      if (args.gap) {
        const gap = args.gap(tInner, tOuter);
        if (!gap.ok) return gap;
        hGap = gap.h;
        gapNote = gap.note;
      }
      const rCargo = cargo.h > 0 ? 1 / cargo.h : 0;
      const rIn = plateR(args.tIn, args.lambdaSteel);
      const rGap = args.gap ? (hGap > 0 ? 1 / hGap : 1e12) : 0;
      const rOut = plateR(args.tOut, args.lambdaSteel);
      const rFilm = outer.h > 0 ? 1 / outer.h : 0;
      const rTot = rCargo + rIn + rGap + rOut + rFilm;
      if (!(rTot > 0)) return { ok: false, reason: "Isıl direnç kurulamadı." };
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
        raCargo: cargo.ra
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

  function calculate(input) {
    const model = input.model;
    const draft = num(input.draft, NaN);
    const tAir = num(input.tAir, NaN);
    const tSea = num(input.tSea, NaN);
    const cargoId = input.cargoId;
    const cargo = Cargoes.cargoById(cargoId);
    const tCargo = num(input.tCargo, cargo ? cargo.voyage : NaN);
    const fill = num(input.fill, 1);
    const salinity = num(input.salinity, 35);
    const lambdaSteel = num(input.lambdaSteel, 52);
    const emissivity = num(input.emissivity, NaN);
    const bottomLayerM = num(input.bottomLayerMm, 0) / 1000;
    const overrides = input.overrides || {};
    const warnings = [];
    const missing = [];

    if (!Number.isFinite(draft)) missing.push("draft");
    if (!Number.isFinite(tAir)) missing.push("hava sıcaklığı");
    if (!Number.isFinite(tSea)) missing.push("deniz suyu sıcaklığı");
    if (!cargo) missing.push("kargo");
    if (!Number.isFinite(tCargo)) missing.push("kargo sıcaklığı");

    const tempsEqual = Number.isFinite(tCargo) && Number.isFinite(tAir) && Number.isFinite(tSea)
      && Math.abs(tCargo - tAir) < 1e-9 && Math.abs(tCargo - tSea) < 1e-9;

    const areas = model ? areasFromModel(model, Number.isFinite(draft) ? draft : 0, fill) : null;
    const env = model ? model.envelope : null;
    const members = model ? model.members : [];

    if (tempsEqual && areas) {
      const zeroSurfaces = [
        { id: "port-wet", label: "İskele, deniz", area: areas.portLiquidWet.area, qKw: 0, status: "eşit sıcaklık", wet: true },
        { id: "port-dry", label: "İskele, hava", area: areas.portLiquidDry.area, qKw: 0, status: "eşit sıcaklık", wet: false },
        { id: "starboard-wet", label: "Sancak, deniz", area: areas.starboardLiquidWet.area, qKw: 0, status: "eşit sıcaklık", wet: true },
        { id: "starboard-dry", label: "Sancak, hava", area: areas.starboardLiquidDry.area, qKw: 0, status: "eşit sıcaklık", wet: false },
        { id: "bottom", label: "Dip", area: areas.bottom.area, qKw: 0, status: "eşit sıcaklık" },
        { id: "deck", label: "Güverte", area: areas.deck.area, qKw: 0, status: "eşit sıcaklık" },
        { id: "forward", label: "Baş perde / baş kompartman", area: areas.forward.area, qKw: 0, status: "eşit sıcaklık" },
        { id: "aft", label: "Kıç perde / kıç kompartman", area: areas.aft.area, qKw: 0, status: "eşit sıcaklık" }
      ];
      return {
        ok: true,
        complete: true,
        cargoId: cargoId,
        cargoLabel: cargo ? cargo.label : "",
        surfaces: zeroSurfaces,
        totalKw: 0,
        partialKw: 0,
        areas: areas,
        warnings: ["Kargo, hava ve deniz sıcaklıkları eşit; ısı kaybı sıfırdır."],
        missing: []
      };
    }

    const propMissing = cargo ? Cargoes.missingFor(cargoId, overrides) : ["kargo"];
    if (!(emissivity > 0 && emissivity < 1)) missing.push("boyalı çelik emisivitesi");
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
        warnings: warnings
      };
    }

    if (blocked.length) {
      return blockedResult("Eksik girdi veya özellik: " + blocked.join(", ") + ".");
    }

    const tInSide = plateThickness(model, "sideInnerHull", 0.01);
    const tOutSide = plateThickness(model, "sideShell", 0.012);
    const tInBot = plateThickness(model, "innerBottom", 0.01);
    const tOutBot = plateThickness(model, "bottomShell", 0.012);
    const tDeck = plateThickness(model, "deckPlate", 0.01);
    const tBulk = plateThickness(model, "endBulkheads", 0.01);
    const tEnd = plateThickness(model, "sideShell", 0.012);

    const surfaces = [];
    function addSurface(row) { surfaces.push(row); }

    function cargoVertical(tWall, length) {
      const tFilm = 0.5 * (tCargo + tWall);
      const packed = filmPropsCargo(cargoId, tFilm, tCargo, tWall, overrides);
      if (!packed.ok) return packed;
      return cargoVerticalFilm(packed.bulk, packed.film, packed.wall, tCargo - tWall, length);
    }

    function wingGap(tHotPlate, tColdPlate, area) {
      const air = airProps(0.5 * (tHotPlate + tColdPlate));
      const gap = env.wingWidth;
      const aspect = env.cargoHeight / gap;
      const ra = rayleigh(air, tHotPlate - tColdPlate, gap);
      let conv;
      if (!(Math.abs(tHotPlate - tColdPlate) > 1e-9)) conv = { ok: true, nu: 1, source: "eşit cidar" };
      else conv = cavityVertical(Math.max(ra, 1e-12), air.pr, aspect);
      if (!conv.ok) return conv;
      const hConv = conv.nu * air.lambda / gap;
      const hRad = radiationH(tHotPlate, tColdPlate, emissivity);
      const hBridge = spanningBridgeH(members, ["wingStringers", "webFrames"], area, gap, lambdaSteel);
      return {
        ok: true,
        h: hConv + hRad + hBridge,
        note: conv.source + "; ışınım Pachis 3.3; köprü yalnız aralığı kapatan eleman. Kanat fin modeli ve şekil katsayısı birlikte eklenmedi."
      };
    }

    function dbGap(tHotPlate, tColdPlate, area) {
      const air = airProps(0.5 * (tHotPlate + tColdPlate));
      const gap = env.dbHeight;
      let conv;
      if (!(Math.abs(tHotPlate - tColdPlate) > 1e-9) || tHotPlate >= tColdPlate) {
        conv = { ok: true, nu: 1, source: "üstten ısıtılan yatay boşluk, kararlı katman iletimi Nu=1" };
      } else {
        const ra = rayleigh(air, tHotPlate - tColdPlate, gap);
        conv = hollands(ra);
        if (!conv.ok) conv = cavityHorizontalHeatedBelow(ra, air.pr);
      }
      if (!conv.ok) return conv;
      const hConv = conv.nu * air.lambda / gap;
      const hRad = radiationH(tHotPlate, tColdPlate, emissivity);
      const hBridge = spanningBridgeH(members, ["deepFloors", "girders"], area, gap, lambdaSteel);
      return { ok: true, h: hConv + hRad + hBridge, note: conv.source + "; boş çift dipte ışınım açık; köprü aralığı kapatan derin döşek ve tülani." };
    }

    function sidePatch(id, label, patch, wet) {
      if (!(patch.area > 1e-9)) {
        addSurface({ id: id, label: label, area: 0, qKw: 0, status: "alan yok", wet: wet });
        return true;
      }
      const solved = solveSeries({
        tHot: tCargo,
        tCold: wet ? tSea : tAir,
        tIn: tInSide,
        tOut: tOutSide,
        lambdaSteel: lambdaSteel,
        cargoH: function (tWall) { return cargoVertical(tWall, patch.length); },
        gap: function (a, b) { return wingGap(a, b, patch.area); },
        outerH: function (tWall) {
          return outerH(wet ? "sea" : "air", "vertical", tWall, wet ? tSea : tAir, patch.length, salinity);
        }
      });
      if (!solved || !solved.ok) {
        addSurface({ id: id, label: label, area: patch.area, qKw: null, status: "durdu", reason: solved && solved.reason ? solved.reason : "çözülemedi", wet: wet });
        return false;
      }
      addSurface({
        id: id, label: label, area: patch.area, qKw: solved.qFlux * patch.area / 1000, U: solved.U,
        tInner: solved.tInner, tOuter: solved.tOuter, status: "hesaplandı", wet: wet,
        sources: [solved.cargoSource, solved.outerSource, solved.gapNote]
      });
      return true;
    }

    let allOk = true;
    allOk = sidePatch("port-wet", "İskele, deniz", areas.portLiquidWet, true) && allOk;
    allOk = sidePatch("port-dry", "İskele, hava", areas.portLiquidDry, false) && allOk;
    allOk = sidePatch("starboard-wet", "Sancak, deniz", areas.starboardLiquidWet, true) && allOk;
    allOk = sidePatch("starboard-dry", "Sancak, hava", areas.starboardLiquidDry, false) && allOk;

    if (areas.portUllage.area > 1e-6) {
      warnings.push("Doluluk %100’ün altında; ullage düşey alanı durduruldu çünkü ullage gazı özellikleri HeatlossTNO’da yok.");
      addSurface({ id: "port-ullage", label: "İskele ullage", area: areas.portUllage.area, qKw: null, status: "durdu", reason: "Ullage gaz özellikleri yok." });
      addSurface({ id: "starboard-ullage", label: "Sancak ullage", area: areas.starboardUllage.area, qKw: null, status: "durdu", reason: "Ullage gaz özellikleri yok." });
      allOk = false;
    }

    if (!(bottomLayerM > 0)) {
      addSurface({ id: "bottom", label: "Dip", area: areas.bottom.area, qKw: null, status: "durdu", reason: "Dip için durgun tabaka kalınlığı yok. TNO 86 M basılı s.9 δ’yi kangal–dip mesafesinin yaklaşık 3/4’ü alır; bu modelde kangal yok, kalınlık uydurulmadı." });
      allOk = false;
    } else {
      const lambdaCargo = Cargoes.propertiesAt(cargoId, tCargo, overrides).lambda;
      const solved = solveSeries({
        tHot: tCargo,
        tCold: areas.bottom.wet ? tSea : tAir,
        tIn: tInBot,
        tOut: tOutBot,
        lambdaSteel: lambdaSteel,
        cargoH: function () { return { ok: true, h: lambdaCargo / bottomLayerM, source: "TNO 86 M durgun tabaka iletimi, α≈λ/δ", ra: 0 }; },
        gap: function (a, b) { return dbGap(a, b, areas.bottom.area); },
        outerH: function (tWall) {
          return outerH(areas.bottom.wet ? "sea" : "air", "hot-down", tWall, areas.bottom.wet ? tSea : tAir, areas.bottom.length, salinity);
        }
      });
      if (!solved || !solved.ok) {
        addSurface({ id: "bottom", label: "Dip", area: areas.bottom.area, qKw: null, status: "durdu", reason: solved && solved.reason });
        allOk = false;
      } else {
        addSurface({ id: "bottom", label: "Dip", area: areas.bottom.area, qKw: solved.qFlux * areas.bottom.area / 1000, U: solved.U, status: "hesaplandı", tInner: solved.tInner, tOuter: solved.tOuter });
      }
    }

    if (fill >= 0.999) {
      addSurface({ id: "deck", label: "Güverte", area: areas.deck.area, qKw: null, status: "durdu", reason: "Dolu tankta güverteye değen kargo için yatay sıvı bağıntısı bu turda açılan kaynaklarda seçilmedi." });
      allOk = false;
    } else {
      addSurface({ id: "deck", label: "Güverte", area: areas.deck.area, qKw: null, status: "durdu", reason: "Ullage gaz özellikleri HeatlossTNO’da yok; Pachis’in ullage≈hava kabulü kargo gazı yerine kullanılmadı." });
      allOk = false;
    }

    function endSurface(id, label, lengthComp) {
      if (!(lengthComp > 0)) {
        addSurface({ id: id, label: label, area: areas.forward.area, qKw: null, status: "durdu", reason: "Kompartman boyu yok." });
        allOk = false;
        return;
      }
      const areaBulk = areas.forward.area;
      let tComp = 0.5 * (tCargo + 0.5 * (tAir + tSea));
      let tBulkWall = 0.5 * (tCargo + tComp);
      let tEndInner = tComp;
      let lastQ = null;
      let fail = null;
      for (let i = 0; i < 40; i += 1) {
        const cargoFilm = cargoVertical(tBulkWall, areas.forward.length);
        if (!cargoFilm.ok) { fail = cargoFilm.reason; break; }
        const air = airProps(0.5 * (tBulkWall + tEndInner));
        const aspect = env.D / lengthComp;
        const ra = rayleigh(air, tBulkWall - tEndInner, lengthComp);
        const conv = cavityVertical(Math.max(ra, 1e-12), air.pr, aspect);
        if (!conv.ok) { fail = conv.reason; break; }
        const hGap = conv.nu * air.lambda / lengthComp + radiationH(tBulkWall, tEndInner, emissivity);
        const wet = areas.endOuterWet;
        const dry = areas.endOuterDry;
        let qOut = 0;
        if (wet.area > 1e-9) {
          const outerWet = outerH("sea", "vertical", tComp, tSea, wet.length, salinity);
          if (!outerWet.ok) { fail = outerWet.reason; break; }
          const rWet = plateR(tEnd, lambdaSteel) + (outerWet.h > 0 ? 1 / outerWet.h : 0);
          qOut += wet.area * (tEndInner - tSea) / Math.max(rWet, 1e-12);
        }
        if (dry.area > 1e-9) {
          const outerDry = outerH("air", "vertical", tComp, tAir, dry.length, salinity);
          if (!outerDry.ok) { fail = outerDry.reason; break; }
          const rDry = plateR(tEnd, lambdaSteel) + (outerDry.h > 0 ? 1 / outerDry.h : 0);
          qOut += dry.area * (tEndInner - tAir) / Math.max(rDry, 1e-12);
        }
        const rIn = 1 / cargoFilm.h + plateR(tBulk, lambdaSteel) + 1 / hGap;
        const qIn = areaBulk * (tCargo - tEndInner) / rIn;
        lastQ = qIn;
        const tBulkNew = tCargo - (qIn / areaBulk) / cargoFilm.h;
        const tEndNew = tBulkNew - (qIn / areaBulk) * (plateR(tBulk, lambdaSteel) + 1 / hGap);
        const tCompNew = 0.5 * (tBulkNew + tEndNew);
        if (Math.abs(qIn - qOut) < 1 && Math.abs(tBulkNew - tBulkWall) < 0.03) {
          tBulkWall = tBulkNew;
          tEndInner = tEndNew;
          tComp = tCompNew;
          lastQ = 0.5 * (qIn + qOut);
          break;
        }
        tBulkWall = 0.5 * (tBulkWall + tBulkNew);
        tEndInner = 0.5 * (tEndInner + tEndNew);
        tComp = 0.5 * (tComp + tCompNew);
        lastQ = qIn;
      }
      if (fail || lastQ == null) {
        addSurface({ id: id, label: label, area: areaBulk, qKw: null, status: "durdu", reason: fail || "kompartman dengesi kurulamadı" });
        allOk = false;
        return;
      }
      addSurface({
        id: id, label: label, area: areaBulk, qKw: lastQ / 1000, status: "hesaplandı", tCavity: tComp,
        sources: ["Kargo tarafı düşey film", "kompartman Catton boşluğu ve ışınım", "dış uç draft ile ıslak/kuru"]
      });
    }

    endSurface("forward", "Baş perde / baş kompartman", env.fwdLength);
    endSurface("aft", "Kıç perde / kıç kompartman", env.aftLength);

    const known = surfaces.filter(function (s) { return Number.isFinite(s.qKw); });
    const sum = known.reduce(function (acc, s) { return acc + s.qKw; }, 0);
    const packed = Cargoes.propertiesAt(cargoId, tCargo, overrides);
    if (packed.ok && packed.notes) warnings.push.apply(warnings, packed.notes);
    warnings.push("Gemi hızı ve rüzgâr girilmedi; dış film doğal taşınımdır.");
    warnings.push("Kanat tankı ve çift dip boş kabul edildi.");
    warnings.push("Faz ve akma noktası HeatlossTNO listesinde yok; katı tabaka direnci uygulanmadı.");
    warnings.push("Çelik λ geçici 52 W/mK (Pachis 2018 s.38) ve düzenlenebilir.");
    warnings.push("Kargo içi elemansızdır; kargo tarafı fin etkisi uygulanmadı. Kanat ve çift dipteki adi eleman fin etkisi ayrıca çarpan olarak eklenmedi.");
    if (!allOk) warnings.push("Bazı yüzeyler durduğu için tank toplamı doğrulanmış sonuç olarak verilmedi.");

    return {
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
      missing: [],
      reason: allOk ? "" : "Eksik yöntem parçası veya duran yüzey var."
    };
  }

  root.HeatLossEngine = {
    calculate: calculate,
    areasFromModel: areasFromModel,
    seawaterProps: seawaterProps,
    airProps: airProps
  };
})(typeof window !== "undefined" ? window : globalThis);
