(function (root) {
  "use strict";

  const MEMBER_DEFS = [
    { id: "bottomShell", group: "bottom", region: "bottom", label: "Bottom shell", kind: "plate" },
    { id: "innerBottom", group: "bottom", region: "bottom", label: "Inner bottom", kind: "plate" },
    { id: "sideShell", group: "side", region: "side", label: "Side shell", kind: "plate" },
    { id: "sideInnerHull", group: "side", region: "side", label: "Side inner hull", kind: "plate" },
    { id: "deckPlate", group: "deck", region: "deck", label: "Deck plate", kind: "plate" },
    { id: "endBulkheads", group: "side", region: "cargo", label: "Cargo-region end bulkheads", kind: "plate" },
    { id: "fwdBulkheadTrans", group: "fwdBulkhead", region: "fwdComp", label: "Forward bulkhead transverse members", kind: "transverse", role: "ordinary", heightMode: "scantling", bulkhead: "forward" },
    { id: "fwdBulkheadLongs", group: "fwdBulkhead", region: "fwdComp", label: "Forward bulkhead longitudinal members", kind: "longitudinal", role: "ordinary", heightMode: "scantling", bulkhead: "forward" },
    { id: "aftBulkheadTrans", group: "aftBulkhead", region: "aftComp", label: "Aft bulkhead transverse members", kind: "transverse", role: "ordinary", heightMode: "scantling", bulkhead: "aft" },
    { id: "aftBulkheadLongs", group: "aftBulkhead", region: "aftComp", label: "Aft bulkhead longitudinal members", kind: "longitudinal", role: "ordinary", heightMode: "scantling", bulkhead: "aft" },
    { id: "floors", group: "bottom", region: "bottom", label: "Transverse frame", kind: "transverse", role: "ordinary", pair: "deepFloors", heightMode: "scantling" },
    { id: "deepFloors", group: "bottom", region: "bottom", label: "Deep floors", kind: "transverse", role: "deep", pair: "floors", ordinaryId: "floors", heightMode: "db" },
    { id: "girders", group: "bottom", region: "bottom", label: "Longitudinal girders", kind: "longitudinal", role: "deep", pair: "bottomLongs", ordinaryId: "bottomLongs", heightMode: "db" },
    { id: "bottomLongs", group: "bottom", region: "bottom", label: "Bottom longitudinals", kind: "longitudinal", role: "ordinary", pair: "girders", heightMode: "scantling" },
    { id: "innerBottomLongs", group: "bottom", region: "bottom", label: "Inner-bottom longitudinals", kind: "longitudinal", role: "ordinary", pair: "girders", heightMode: "scantling" },
    { id: "sideLongs", group: "side", region: "side", label: "Side longitudinals", kind: "longitudinal", role: "ordinary", pair: "wingStringers", heightMode: "scantling" },
    { id: "innerHullLongs", group: "side", region: "side", label: "Inner-hull longitudinals", kind: "longitudinal", role: "ordinary", pair: "wingStringers", heightMode: "scantling" },
    { id: "sideFrames", group: "side", region: "side", label: "Side transverse frames", kind: "transverse", role: "ordinary", pair: "webFrames", heightMode: "scantling" },
    { id: "webFrames", group: "side", region: "side", label: "Web frames", kind: "transverse", role: "deep", pair: "sideFrames", ordinaryId: "sideFrames", heightMode: "scantling" },
    { id: "wingStringers", group: "side", region: "side", label: "Wing stringer", kind: "longitudinal", role: "deep", pair: "sideLongs", ordinaryId: "sideLongs", heightMode: "wing" },
    { id: "deckLongs", group: "deck", region: "deck", label: "Deck longitudinals", kind: "longitudinal", role: "ordinary", pair: "deckGirders", heightMode: "scantling" },
    { id: "deckFrames", group: "deck", region: "deck", label: "Deck transverse frames", kind: "transverse", role: "ordinary", pair: "deepBeams", heightMode: "scantling" },
    { id: "deepBeams", group: "deck", region: "deck", label: "Deep deck beams", kind: "transverse", role: "deep", pair: "deckFrames", ordinaryId: "deckFrames", heightMode: "scantling" },
    { id: "deckGirders", group: "deck", region: "deck", label: "Deck girders", kind: "longitudinal", role: "deep", pair: "deckLongs", ordinaryId: "deckLongs", heightMode: "scantling" }
  ];

  const DEFAULTS = {
    L: 59.15,
    B: 14.6,
    D: 7.8,
    dbHeight: 1.1,
    wingWidth: 0.8,
    longSpacing: 600,
    transSpacing: 600,
    fwdLength: 6,
    aftLength: 6,
    deckMembers: "above",
    members: {
      bottomShell: { present: true, thickness: 12 },
      innerBottom: { present: true, thickness: 10 },
      sideShell: { present: true, thickness: 12 },
      sideInnerHull: { present: true, thickness: 10 },
      deckPlate: { present: true, thickness: 10 },
      endBulkheads: { present: true, thickness: 10 },
      fwdBulkheadTrans: { present: true, thickness: 10, height: 150 },
      fwdBulkheadLongs: { present: true, thickness: 12, height: 120 },
      aftBulkheadTrans: { present: true, thickness: 10, height: 150 },
      aftBulkheadLongs: { present: true, thickness: 12, height: 120 },
      floors: { present: false, thickness: 10, height: 150 },
      deepFloors: { present: true, every: 4, thickness: 12 },
      girders: { present: true, every: 3, thickness: 12 },
      bottomLongs: { present: true, thickness: 12, height: 120 },
      innerBottomLongs: { present: true, thickness: 12, height: 120 },
      sideLongs: { present: true, thickness: 12, height: 120 },
      innerHullLongs: { present: true, thickness: 12, height: 120 },
      sideFrames: { present: false, thickness: 10, height: 150 },
      webFrames: { present: true, every: 4, thickness: 12, height: 450 },
      wingStringers: { present: true, every: 3, thickness: 10 },
      deckLongs: { present: true, thickness: 12, height: 120 },
      deckFrames: { present: true, thickness: 10, height: 150 },
      deepBeams: { present: true, every: 4, thickness: 12, height: 400 },
      deckGirders: { present: true, every: 4, thickness: 12, height: 450 }
    }
  };

  function clone(value) {
    return JSON.parse(JSON.stringify(value));
  }

  function num(value, fallback) {
    const n = Number(value);
    return Number.isFinite(n) ? n : fallback;
  }

  function mmToM(mm) {
    return num(mm, 0) / 1000;
  }

  function mToMm(m) {
    return num(m, 0) * 1000;
  }

  function fitCount(length, spacing) {
    const span = Math.max(0, num(length, 0));
    const step = Math.max(0, num(spacing, 0));
    if (span <= 0 || step <= 0) return 0;
    return Math.max(0, Math.floor(span / step + 1e-9));
  }

  function gridStations(length, spacingM, origin, centered) {
    const span = Math.max(0, num(length, 0));
    const step = Math.max(0, num(spacingM, 0));
    const count = fitCount(span, step);
    if (count <= 0) return { count: 0, spacingM: step, fittedM: step, stations: [] };
    const used = (count - 1) * step;
    const start = (centered ? -span / 2 : num(origin, 0)) + (span - used) / 2;
    const stations = [];
    for (let i = 0; i < count; i += 1) stations.push(start + i * step);
    return { count: count, spacingM: step, fittedM: step, stations: stations };
  }

  function nearlySame(a, b) {
    return Math.abs(a - b) <= 1e-6;
  }

  function onAnyStation(value, stations) {
    return stations.some(function (station) { return nearlySame(value, station); });
  }

  function pickEvery(stations, every) {
    const step = Math.max(1, Math.floor(num(every, 1)));
    return stations.filter(function (_value, index) {
      return (index + 1) % step === 0;
    });
  }

  function omitStations(stations, occupied) {
    if (!occupied.length) return stations.slice();
    return stations.filter(function (value) { return !onAnyStation(value, occupied); });
  }

  function defById(id) {
    return MEMBER_DEFS.find(function (item) { return item.id === id; });
  }

  function memberState(params, id) {
    const src = (params.members && params.members[id]) || {};
    const def = DEFAULTS.members[id] || {};
    const presentDefault = def.present !== false;
    return {
      present: src.present == null ? presentDefault : src.present !== false && src.present !== "false",
      thicknessMm: Math.max(0, num(src.thickness, def.thickness || 0)),
      heightMm: Math.max(0, num(src.height, def.height || 0)),
      every: Math.max(1, Math.floor(num(src.every, def.every || 1)))
    };
  }

  function active(state) {
    return state.present && state.thicknessMm > 0;
  }

  function plateArea(id, L, B, D, cargoH) {
    if (id === "bottomShell" || id === "innerBottom" || id === "deckPlate") return B * L;
    if (id === "sideShell") return 2 * D * L;
    if (id === "sideInnerHull") return 2 * cargoH * L;
    if (id === "endBulkheads") return 2 * B * D;
    return 0;
  }

  function plateCount(id) {
    if (id === "sideShell" || id === "sideInnerHull" || id === "endBulkheads") return 2;
    return 1;
  }

  function plateDerived(id, env) {
    if (id === "bottomShell" || id === "deckPlate" || id === "innerBottom") {
      return { span_m: env.B, lengthEach_m: env.L, height_m: env.B };
    }
    if (id === "sideShell") {
      return { span_m: env.D, lengthEach_m: env.L, height_m: env.D };
    }
    if (id === "sideInnerHull") {
      return { span_m: env.cargoHeight, lengthEach_m: env.L, height_m: env.cargoHeight };
    }
    if (id === "endBulkheads") {
      return { span_m: env.B, lengthEach_m: env.B, height_m: env.D };
    }
    return { span_m: 0, lengthEach_m: 0, height_m: 0 };
  }

  function deckMemberY(env, memberHeight, deckThickness, above) {
    if (above) return env.D + memberHeight / 2;
    return env.D - deckThickness - memberHeight / 2;
  }

  function emptyRecord(def, state, spacingMm) {
    return {
      id: def.id,
      label: def.label,
      kind: def.kind,
      role: def.role || "plate",
      present: false,
      count: 0,
      placedCount: 0,
      spacing_m: mmToM(spacingMm),
      spacing_mm: spacingMm,
      fittedSpacing_m: mmToM(spacingMm),
      every: def.role === "deep" ? state.every : 0,
      thickness_m: mmToM(state.thicknessMm),
      thickness_mm: state.thicknessMm,
      height_m: mmToM(state.heightMm),
      height_mm: state.heightMm,
      span_m: 0,
      span_mm: 0,
      lengthEach_m: 0,
      totalLength_m: 0,
      area_m2: 0,
      webArea_m2: 0,
      stations: []
    };
  }

  function memberSpacingMm(def, transMm, longMm) {
    if (!def || def.kind === "plate") return 0;
    if (def.bulkhead) return longMm;
    return def.kind === "transverse" ? transMm : longMm;
  }

  function buildCargoGrid(env, transPlan, cargoLongPlan, hullLongPlan) {
    const lines = [];
    const L = env.L;
    const dbH = env.dbHeight;
    const cargoB = env.cargoBreadth;
    const cargoH = env.cargoHeight;
    const D = env.D;
    const half = cargoB / 2;
    const yTop = dbH;
    const yDeck = D;
    const inset = 0.012;

    function addLine(surface, x1, y1, z1, x2, y2, z2) {
      lines.push({
        surface: surface,
        region: "cargo",
        band: surface === "deck" ? "deck" : surface === "tankTop" ? "db" : "hold",
        x1: x1, y1: y1, z1: z1, x2: x2, y2: y2, z2: z2
      });
    }

    transPlan.stations.forEach(function (x) {
      addLine("tankTop", x, yTop + inset, -half, x, yTop + inset, half);
      addLine("deck", x, yDeck + inset, -half, x, yDeck + inset, half);
      addLine("innerHullPort", x, dbH, -half - inset, x, D, -half - inset);
      addLine("innerHullStarboard", x, dbH, half + inset, x, D, half + inset);
      addLine("aft", inset, dbH, -half, inset, D, -half);
      addLine("aft", inset, dbH, half, inset, D, half);
      addLine("forward", L - inset, dbH, -half, L - inset, D, -half);
      addLine("forward", L - inset, dbH, half, L - inset, D, half);
    });

    cargoLongPlan.stations.forEach(function (z) {
      addLine("tankTop", 0, yTop + inset, z, L, yTop + inset, z);
      addLine("deck", 0, yDeck + inset, z, L, yDeck + inset, z);
      addLine("aft", inset, dbH, z, inset, D, z);
      addLine("forward", L - inset, dbH, z, L - inset, D, z);
    });

    hullLongPlan.stations.forEach(function (y) {
      addLine("innerHullPort", 0, y, -half - inset, L, y, -half - inset);
      addLine("innerHullStarboard", 0, y, half + inset, L, y, half + inset);
      addLine("aft", inset, y, -half, inset, y, half);
      addLine("forward", L - inset, y, -half, L - inset, y, half);
    });

    addLine("tankTop", 0, yTop + inset, -half, L, yTop + inset, -half);
    addLine("tankTop", 0, yTop + inset, half, L, yTop + inset, half);
    addLine("tankTop", 0, yTop + inset, -half, 0, yTop + inset, half);
    addLine("tankTop", L, yTop + inset, -half, L, yTop + inset, half);
    addLine("deck", 0, yDeck + inset, -half, L, yDeck + inset, -half);
    addLine("deck", 0, yDeck + inset, half, L, yDeck + inset, half);
    addLine("deck", 0, yDeck + inset, -half, 0, yDeck + inset, half);
    addLine("deck", L, yDeck + inset, -half, L, yDeck + inset, half);
    addLine("innerHullPort", 0, dbH, -half - inset, L, dbH, -half - inset);
    addLine("innerHullPort", 0, D, -half - inset, L, D, -half - inset);
    addLine("innerHullPort", 0, dbH, -half - inset, 0, D, -half - inset);
    addLine("innerHullPort", L, dbH, -half - inset, L, D, -half - inset);
    addLine("innerHullStarboard", 0, dbH, half + inset, L, dbH, half + inset);
    addLine("innerHullStarboard", 0, D, half + inset, L, D, half + inset);
    addLine("innerHullStarboard", 0, dbH, half + inset, 0, D, half + inset);
    addLine("innerHullStarboard", L, dbH, half + inset, L, D, half + inset);
    addLine("aft", inset, dbH, -half, inset, dbH, half);
    addLine("aft", inset, D, -half, inset, D, half);
    addLine("forward", L - inset, dbH, -half, L - inset, dbH, half);
    addLine("forward", L - inset, D, -half, L - inset, D, half);

    return {
      surfaces: ["tankTop", "deck", "innerHullPort", "innerHullStarboard", "aft", "forward"],
      transSpacing_mm: mToMm(transPlan.spacingM),
      longSpacing_mm: mToMm(cargoLongPlan.spacingM),
      lineCount: lines.length,
      lines: lines
    };
  }

  function buildCargoModel(input) {
    const params = input || {};
    const L = Math.max(0.1, num(params.L, DEFAULTS.L));
    const B = Math.max(0.1, num(params.B, DEFAULTS.B));
    const D = Math.max(0.1, num(params.D, DEFAULTS.D));
    const dbH = Math.min(D - 0.05, Math.max(0.05, num(params.dbHeight, DEFAULTS.dbHeight)));
    const wing = Math.min(B / 2 - 0.05, Math.max(0.05, num(params.wingWidth, DEFAULTS.wingWidth)));
    const cargoB = B - 2 * wing;
    const cargoH = D - dbH;
    const longMm = Math.max(1, num(params.longSpacing, DEFAULTS.longSpacing));
    const transMm = Math.max(1, num(params.transSpacing, DEFAULTS.transSpacing));
    const fwdLen = Math.max(0, num(params.fwdLength, DEFAULTS.fwdLength));
    const aftLen = Math.max(0, num(params.aftLength, DEFAULTS.aftLength));
    const longM = mmToM(longMm);
    const transM = mmToM(transMm);
    const deckAbove = true;
    const warnings = [];
    const env = {
      L: L,
      B: B,
      D: D,
      dbHeight: dbH,
      wingWidth: wing,
      cargoBreadth: cargoB,
      cargoHeight: cargoH,
      fwdLength: fwdLen,
      aftLength: aftLen,
      xMin: -aftLen,
      xMax: L + fwdLen,
      totalLength: L + fwdLen + aftLen,
      longSpacing_mm: longMm,
      transSpacing_mm: transMm,
      deckMembers: deckAbove ? "above" : "below"
    };

    if (num(params.dbHeight, DEFAULTS.dbHeight) >= D) warnings.push("Double-bottom height cannot exceed depth; the value was limited.");
    if (2 * num(params.wingWidth, DEFAULTS.wingWidth) >= B) warnings.push("Wing-tank width does not fit in the hull; the value was limited.");

    const solids = [];
    const plates = [];
    const membersOut = [];
    const records = {};
    const deckState = memberState(params, "deckPlate");
    const deckT = Math.max(mmToM(deckState.thicknessMm), 0.004);

    function addSolid(solid) {
      solids.push(solid);
    }

    function wingZ(sign) {
      return sign * (cargoB / 2 + wing / 2);
    }

    function states() {
      const out = {};
      MEMBER_DEFS.forEach(function (def) {
        out[def.id] = memberState(params, def.id);
      });
      return out;
    }

    const st = states();

    const transPlan = gridStations(L, transM, 0, false);
    const bottomLongPlan = gridStations(B, longM, 0, true);
    const cargoLongPlan = gridStations(cargoB, longM, 0, true);
    const hullLongPlan = gridStations(cargoH, longM, dbH, false);
    const deckLongPlan = gridStations(B, longM, 0, true);

    const deepFloorStations = active(st.deepFloors) ? pickEvery(transPlan.stations, st.deepFloors.every) : [];
    const webFrameStations = active(st.webFrames) ? pickEvery(transPlan.stations, st.webFrames.every) : [];
    const deepBeamStations = active(st.deepBeams) ? pickEvery(transPlan.stations, st.deepBeams.every) : [];
    const girderStations = active(st.girders) ? pickEvery(bottomLongPlan.stations, st.girders.every) : [];
    const stringerStations = active(st.wingStringers) ? pickEvery(hullLongPlan.stations, st.wingStringers.every) : [];
    const deckGirderStations = active(st.deckGirders)
      ? pickEvery(deckLongPlan.stations.filter(function (z) { return Math.abs(z) <= cargoB / 2 + 1e-9; }), st.deckGirders.every)
      : [];

    const ordinaryFloorStations = active(st.floors) ? omitStations(transPlan.stations, deepFloorStations) : [];
    const ordinarySideFrameStations = active(st.sideFrames) ? omitStations(transPlan.stations, webFrameStations) : [];
    const ordinaryDeckFrameStations = active(st.deckFrames) ? omitStations(transPlan.stations, deepBeamStations) : [];
    const ordinaryBottomLongStations = active(st.bottomLongs) ? omitStations(bottomLongPlan.stations, girderStations) : [];
    const ordinaryInnerBottomLongStations = active(st.innerBottomLongs) ? omitStations(bottomLongPlan.stations, girderStations) : [];
    const ordinarySideLongStations = active(st.sideLongs) ? omitStations(hullLongPlan.stations, stringerStations) : [];
    const ordinaryInnerHullLongStations = active(st.innerHullLongs) ? omitStations(hullLongPlan.stations, stringerStations) : [];
    const ordinaryDeckLongStations = active(st.deckLongs) ? omitStations(deckLongPlan.stations, deckGirderStations) : [];

    MEMBER_DEFS.forEach(function (def) {
      const state = st[def.id];
      const spacingMm = memberSpacingMm(def, transMm, longMm);
      const record = emptyRecord(def, state, spacingMm);
      record.present = active(state);
      if (def.kind !== "plate") {
        if (def.bulkhead) {
          record.fittedSpacing_m = def.kind === "transverse" ? hullLongPlan.fittedM : cargoLongPlan.fittedM;
          record.stations = (def.kind === "transverse" ? hullLongPlan.stations : cargoLongPlan.stations).slice();
        } else {
          record.fittedSpacing_m = def.kind === "transverse" ? transPlan.fittedM : bottomLongPlan.fittedM;
          if (def.id === "floors" || def.id === "sideFrames" || def.id === "deckFrames" || def.id === "deepFloors" || def.id === "webFrames" || def.id === "deepBeams") {
            record.stations = transPlan.stations.slice();
          }
        }
      }
      records[def.id] = record;

      if (!active(state)) {
        membersOut.push(record);
        plates.push({
          id: def.id,
          label: def.label,
          present: false,
          count: 0,
          spacing_m: record.spacing_m,
          thickness_m: record.thickness_m,
          height_m: record.height_m,
          area_m2: 0
        });
        return;
      }

      if (def.kind === "plate") {
        const derived = plateDerived(def.id, env);
        const area = plateArea(def.id, L, B, D, cargoH);
        const count = plateCount(def.id);
        record.count = count;
        record.placedCount = count;
        record.span_m = derived.span_m;
        record.span_mm = mToMm(derived.span_m);
        record.lengthEach_m = derived.lengthEach_m;
        record.height_m = derived.height_m;
        record.height_mm = mToMm(derived.height_m);
        record.totalLength_m = record.lengthEach_m * count;
        record.area_m2 = area;
        plates.push({
          id: def.id,
          label: def.label,
          present: true,
          count: count,
          spacing_m: 0,
          thickness_m: record.thickness_m,
          height_m: record.height_m,
          area_m2: area
        });

        const t = Math.max(record.thickness_m, 0.004);
        if (def.id === "bottomShell") {
          addSolid({ role: "outer", kind: "plate", region: "bottom", band: "db", group: def.id, x: L / 2, y: t / 2, z: 0, sx: L, sy: t, sz: cargoB });
          addSolid({ role: "outer", kind: "plate", region: "wingStarboard", band: "db", group: def.id, x: L / 2, y: t / 2, z: wingZ(1), sx: L, sy: t, sz: wing });
          addSolid({ role: "outer", kind: "plate", region: "wingPort", band: "db", group: def.id, x: L / 2, y: t / 2, z: wingZ(-1), sx: L, sy: t, sz: wing });
        } else if (def.id === "innerBottom") {
          addSolid({ role: "inner", kind: "plate", region: "cargo", band: "db", group: def.id, x: L / 2, y: dbH - t / 2, z: 0, sx: L, sy: t, sz: cargoB });
          addSolid({ role: "inner", kind: "plate", region: "wingStarboard", band: "db", group: def.id, x: L / 2, y: dbH - t / 2, z: wingZ(1), sx: L, sy: t, sz: wing });
          addSolid({ role: "inner", kind: "plate", region: "wingPort", band: "db", group: def.id, x: L / 2, y: dbH - t / 2, z: wingZ(-1), sx: L, sy: t, sz: wing });
        } else if (def.id === "deckPlate") {
          addSolid({ role: "outer", kind: "plate", region: "deck", band: "deck", group: def.id, x: L / 2, y: D - t / 2, z: 0, sx: L, sy: t, sz: cargoB });
          addSolid({ role: "outer", kind: "plate", region: "deck", band: "deck", group: def.id, x: L / 2, y: D - t / 2, z: wingZ(1), sx: L, sy: t, sz: wing });
          addSolid({ role: "outer", kind: "plate", region: "deck", band: "deck", group: def.id, x: L / 2, y: D - t / 2, z: wingZ(-1), sx: L, sy: t, sz: wing });
        } else if (def.id === "sideShell") {
          addSolid({ role: "outer", kind: "plate", region: "wingStarboard", band: "hold", group: def.id, x: L / 2, y: D / 2, z: B / 2 - t / 2, sx: L, sy: D, sz: t });
          addSolid({ role: "outer", kind: "plate", region: "wingPort", band: "hold", group: def.id, x: L / 2, y: D / 2, z: -B / 2 + t / 2, sx: L, sy: D, sz: t });
        } else if (def.id === "sideInnerHull") {
          const z = cargoB / 2 + t / 2;
          addSolid({ role: "inner", kind: "plate", region: "wingStarboard", band: "hold", group: def.id, x: L / 2, y: dbH + cargoH / 2, z: z, sx: L, sy: cargoH, sz: t });
          addSolid({ role: "inner", kind: "plate", region: "wingPort", band: "hold", group: def.id, x: L / 2, y: dbH + cargoH / 2, z: -z, sx: L, sy: cargoH, sz: t });
        } else if (def.id === "endBulkheads") {
          addSolid({ role: "outer", kind: "plate", region: "cargo", band: "hold", group: def.id, x: t / 2, y: dbH + cargoH / 2, z: 0, sx: t, sy: cargoH, sz: cargoB });
          addSolid({ role: "outer", kind: "plate", region: "cargo", band: "hold", group: def.id, x: L - t / 2, y: dbH + cargoH / 2, z: 0, sx: t, sy: cargoH, sz: cargoB });
          addSolid({ role: "outer", kind: "plate", region: "bottom", band: "db", group: def.id, x: t / 2, y: dbH / 2, z: 0, sx: t, sy: dbH, sz: B });
          addSolid({ role: "outer", kind: "plate", region: "bottom", band: "db", group: def.id, x: L - t / 2, y: dbH / 2, z: 0, sx: t, sy: dbH, sz: B });
          addSolid({ role: "outer", kind: "plate", region: "wingStarboard", band: "hold", group: def.id, x: t / 2, y: dbH + cargoH / 2, z: wingZ(1), sx: t, sy: cargoH, sz: wing });
          addSolid({ role: "outer", kind: "plate", region: "wingStarboard", band: "hold", group: def.id, x: L - t / 2, y: dbH + cargoH / 2, z: wingZ(1), sx: t, sy: cargoH, sz: wing });
          addSolid({ role: "outer", kind: "plate", region: "wingPort", band: "hold", group: def.id, x: t / 2, y: dbH + cargoH / 2, z: wingZ(-1), sx: t, sy: cargoH, sz: wing });
          addSolid({ role: "outer", kind: "plate", region: "wingPort", band: "hold", group: def.id, x: L - t / 2, y: dbH + cargoH / 2, z: wingZ(-1), sx: t, sy: cargoH, sz: wing });
        }
        membersOut.push(record);
        return;
      }

      plates.push({
        id: def.id,
        label: def.label,
        present: true,
        count: 0,
        spacing_m: record.spacing_m,
        thickness_m: record.thickness_m,
        height_m: record.height_m,
        area_m2: 0
      });
    });

    function finishMember(id, extra) {
      const record = records[id];
      if (!record || !record.present) return;
      Object.keys(extra).forEach(function (key) { record[key] = extra[key]; });
      record.span_mm = mToMm(record.span_m);
      record.height_mm = mToMm(record.height_m);
      record.webArea_m2 = record.totalLength_m * record.height_m;
      record.area_m2 = record.webArea_m2;
      const plate = plates.find(function (item) { return item.id === id; });
      if (plate) {
        plate.count = record.count;
        plate.spacing_m = record.spacing_m;
        plate.height_m = record.height_m;
      }
      membersOut.push(record);
    }

    const floorT = Math.max(mmToM(st.floors.thicknessMm), 0.003);
    const deepFloorT = Math.max(mmToM(st.deepFloors.thicknessMm), 0.003);
    const ordinaryFloorH = Math.max(mmToM(st.floors.heightMm), 0.01);
    const floorH = dbH;

    function placeDeepFloors(stations, thickness) {
      stations.forEach(function (x) {
        addSolid({ role: "deep", kind: "transverse", region: "bottom", band: "db", group: "deepFloors", x: x, y: floorH / 2, z: 0, sx: thickness, sy: floorH, sz: cargoB });
        addSolid({ role: "deep", kind: "transverse", region: "wingStarboard", band: "db", group: "deepFloors", x: x, y: floorH / 2, z: wingZ(1), sx: thickness, sy: floorH, sz: wing });
        addSolid({ role: "deep", kind: "transverse", region: "wingPort", band: "db", group: "deepFloors", x: x, y: floorH / 2, z: wingZ(-1), sx: thickness, sy: floorH, sz: wing });
      });
    }

    if (records.floors.present) {
      ordinaryFloorStations.forEach(function (x) {
        addSolid({ role: "structure", kind: "transverse", region: "bottom", band: "db", group: "floors", x: x, y: ordinaryFloorH / 2, z: 0, sx: floorT, sy: ordinaryFloorH, sz: cargoB });
        addSolid({ role: "structure", kind: "transverse", region: "wingStarboard", band: "db", group: "floors", x: x, y: ordinaryFloorH / 2, z: wingZ(1), sx: floorT, sy: ordinaryFloorH, sz: wing });
        addSolid({ role: "structure", kind: "transverse", region: "wingPort", band: "db", group: "floors", x: x, y: ordinaryFloorH / 2, z: wingZ(-1), sx: floorT, sy: ordinaryFloorH, sz: wing });
      });
      finishMember("floors", {
        count: ordinaryFloorStations.length,
        placedCount: ordinaryFloorStations.length,
        spacing_m: transPlan.spacingM,
        spacing_mm: transMm,
        fittedSpacing_m: transPlan.fittedM,
        height_m: ordinaryFloorH,
        span_m: B,
        lengthEach_m: B,
        totalLength_m: ordinaryFloorStations.length * B,
        stations: ordinaryFloorStations
      });
    }
    if (records.deepFloors.present) {
      placeDeepFloors(deepFloorStations, deepFloorT);
      finishMember("deepFloors", {
        count: deepFloorStations.length,
        placedCount: deepFloorStations.length,
        spacing_m: transPlan.fittedM * st.deepFloors.every,
        spacing_mm: mToMm(transPlan.fittedM * st.deepFloors.every),
        fittedSpacing_m: transPlan.fittedM * st.deepFloors.every,
        every: st.deepFloors.every,
        height_m: floorH,
        span_m: B,
        lengthEach_m: B,
        totalLength_m: deepFloorStations.length * B,
        stations: deepFloorStations
      });
    }

    const girderH = dbH;
    const girderT = Math.max(mmToM(st.girders.thicknessMm), 0.003);
    if (records.girders.present) {
      girderStations.forEach(function (z) {
        const region = Math.abs(z) <= cargoB / 2 ? "bottom" : z > 0 ? "wingStarboard" : "wingPort";
        addSolid({ role: "deep", kind: "longitudinal", region: region, band: "db", group: "girders", x: L / 2, y: girderH / 2, z: z, sx: L, sy: girderH, sz: girderT });
      });
      finishMember("girders", {
        count: girderStations.length,
        placedCount: girderStations.length,
        spacing_m: bottomLongPlan.fittedM * st.girders.every,
        spacing_mm: mToMm(bottomLongPlan.fittedM * st.girders.every),
        fittedSpacing_m: bottomLongPlan.fittedM * st.girders.every,
        every: st.girders.every,
        height_m: girderH,
        span_m: girderH,
        lengthEach_m: L,
        totalLength_m: girderStations.length * L,
        stations: girderStations
      });
    }

    function placeLongs(id, stations, y, heightM, thicknessM) {
      stations.forEach(function (z) {
        const region = Math.abs(z) <= cargoB / 2 ? "bottom" : z > 0 ? "wingStarboard" : "wingPort";
        addSolid({ role: "structure", kind: "longitudinal", region: region, band: "db", group: id, x: L / 2, y: y, z: z, sx: L, sy: heightM, sz: thicknessM });
      });
    }

    if (records.bottomLongs.present) {
      const h = Math.max(mmToM(st.bottomLongs.heightMm), 0.01);
      const t = Math.max(mmToM(st.bottomLongs.thicknessMm), 0.003);
      placeLongs("bottomLongs", ordinaryBottomLongStations, h / 2, h, t);
      finishMember("bottomLongs", {
        count: ordinaryBottomLongStations.length,
        placedCount: ordinaryBottomLongStations.length,
        spacing_m: bottomLongPlan.spacingM,
        spacing_mm: longMm,
        fittedSpacing_m: bottomLongPlan.fittedM,
        height_m: h,
        span_m: L,
        lengthEach_m: L,
        totalLength_m: ordinaryBottomLongStations.length * L,
        stations: ordinaryBottomLongStations
      });
    }
    if (records.innerBottomLongs.present) {
      const h = Math.max(mmToM(st.innerBottomLongs.heightMm), 0.01);
      const t = Math.max(mmToM(st.innerBottomLongs.thicknessMm), 0.003);
      placeLongs("innerBottomLongs", ordinaryInnerBottomLongStations, dbH - h / 2, h, t);
      finishMember("innerBottomLongs", {
        count: ordinaryInnerBottomLongStations.length,
        placedCount: ordinaryInnerBottomLongStations.length,
        spacing_m: bottomLongPlan.spacingM,
        spacing_mm: longMm,
        fittedSpacing_m: bottomLongPlan.fittedM,
        height_m: h,
        span_m: L,
        lengthEach_m: L,
        totalLength_m: ordinaryInnerBottomLongStations.length * L,
        stations: ordinaryInnerBottomLongStations
      });
    }

    function placeSideLongs(id, stations, heightM, thicknessM, inner) {
      stations.forEach(function (y) {
        const zShell = B / 2 - heightM / 2;
        const zInner = cargoB / 2 + heightM / 2;
        if (inner) {
          addSolid({ role: "structure", kind: "longitudinal", region: "wingStarboard", band: "hold", group: id, x: L / 2, y: y, z: zInner, sx: L, sy: thicknessM, sz: heightM });
          addSolid({ role: "structure", kind: "longitudinal", region: "wingPort", band: "hold", group: id, x: L / 2, y: y, z: -zInner, sx: L, sy: thicknessM, sz: heightM });
        } else {
          addSolid({ role: "structure", kind: "longitudinal", region: "wingStarboard", band: "hold", group: id, x: L / 2, y: y, z: zShell, sx: L, sy: thicknessM, sz: heightM });
          addSolid({ role: "structure", kind: "longitudinal", region: "wingPort", band: "hold", group: id, x: L / 2, y: y, z: -zShell, sx: L, sy: thicknessM, sz: heightM });
        }
      });
    }

    if (records.sideLongs.present) {
      const h = Math.max(mmToM(st.sideLongs.heightMm), 0.01);
      const t = Math.max(mmToM(st.sideLongs.thicknessMm), 0.003);
      placeSideLongs("sideLongs", ordinarySideLongStations, h, t, false);
      finishMember("sideLongs", {
        count: ordinarySideLongStations.length * 2,
        placedCount: ordinarySideLongStations.length * 2,
        spacing_m: hullLongPlan.spacingM,
        spacing_mm: longMm,
        fittedSpacing_m: hullLongPlan.fittedM,
        height_m: h,
        span_m: L,
        lengthEach_m: L,
        totalLength_m: ordinarySideLongStations.length * 2 * L,
        stations: ordinarySideLongStations
      });
    }
    if (records.innerHullLongs.present) {
      const h = Math.max(mmToM(st.innerHullLongs.heightMm), 0.01);
      const t = Math.max(mmToM(st.innerHullLongs.thicknessMm), 0.003);
      placeSideLongs("innerHullLongs", ordinaryInnerHullLongStations, h, t, true);
      finishMember("innerHullLongs", {
        count: ordinaryInnerHullLongStations.length * 2,
        placedCount: ordinaryInnerHullLongStations.length * 2,
        spacing_m: hullLongPlan.spacingM,
        spacing_mm: longMm,
        fittedSpacing_m: hullLongPlan.fittedM,
        height_m: h,
        span_m: L,
        lengthEach_m: L,
        totalLength_m: ordinaryInnerHullLongStations.length * 2 * L,
        stations: ordinaryInnerHullLongStations
      });
    }

    function placeOrdinarySideFrames(stations, thicknessM, webH) {
      const depth = Math.min(webH, wing);
      stations.forEach(function (x) {
        addSolid({
          role: "structure", kind: "transverse", region: "wingStarboard", band: "hold", group: "sideFrames",
          x: x, y: dbH + cargoH / 2, z: B / 2 - depth / 2, sx: thicknessM, sy: cargoH, sz: depth
        });
        addSolid({
          role: "structure", kind: "transverse", region: "wingStarboard", band: "hold", group: "sideFrames",
          x: x, y: dbH + cargoH / 2, z: cargoB / 2 + depth / 2, sx: thicknessM, sy: cargoH, sz: depth
        });
        addSolid({
          role: "structure", kind: "transverse", region: "wingPort", band: "hold", group: "sideFrames",
          x: x, y: dbH + cargoH / 2, z: -B / 2 + depth / 2, sx: thicknessM, sy: cargoH, sz: depth
        });
        addSolid({
          role: "structure", kind: "transverse", region: "wingPort", band: "hold", group: "sideFrames",
          x: x, y: dbH + cargoH / 2, z: -(cargoB / 2 + depth / 2), sx: thicknessM, sy: cargoH, sz: depth
        });
      });
    }

    function placeDeepSideFrames(stations, thicknessM) {
      stations.forEach(function (x) {
        addSolid({
          role: "deep", kind: "transverse", region: "wingStarboard", band: "hold", group: "webFrames",
          x: x, y: dbH + cargoH / 2, z: wingZ(1), sx: thicknessM, sy: cargoH, sz: wing
        });
        addSolid({
          role: "deep", kind: "transverse", region: "wingPort", band: "hold", group: "webFrames",
          x: x, y: dbH + cargoH / 2, z: wingZ(-1), sx: thicknessM, sy: cargoH, sz: wing
        });
      });
    }

    if (records.sideFrames.present) {
      const t = Math.max(mmToM(st.sideFrames.thicknessMm), 0.003);
      const webH = Math.max(mmToM(st.sideFrames.heightMm), 0.01);
      placeOrdinarySideFrames(ordinarySideFrameStations, t, webH);
      finishMember("sideFrames", {
        count: ordinarySideFrameStations.length * 4,
        placedCount: ordinarySideFrameStations.length * 4,
        spacing_m: transPlan.spacingM,
        spacing_mm: transMm,
        fittedSpacing_m: transPlan.fittedM,
        height_m: webH,
        span_m: webH,
        lengthEach_m: cargoH,
        totalLength_m: ordinarySideFrameStations.length * 4 * cargoH,
        stations: ordinarySideFrameStations
      });
    }
    if (records.webFrames.present) {
      const t = Math.max(mmToM(st.webFrames.thicknessMm), 0.003);
      const webH = Math.max(mmToM(st.webFrames.heightMm), 0.01);
      placeDeepSideFrames(webFrameStations, t);
      finishMember("webFrames", {
        count: webFrameStations.length * 2,
        placedCount: webFrameStations.length * 2,
        spacing_m: transPlan.fittedM * st.webFrames.every,
        spacing_mm: mToMm(transPlan.fittedM * st.webFrames.every),
        fittedSpacing_m: transPlan.fittedM * st.webFrames.every,
        every: st.webFrames.every,
        height_m: webH,
        span_m: wing,
        lengthEach_m: cargoH,
        totalLength_m: webFrameStations.length * 2 * cargoH,
        stations: webFrameStations
      });
    }

    if (records.wingStringers.present) {
      const t = Math.max(mmToM(st.wingStringers.thicknessMm), 0.003);
      stringerStations.forEach(function (y) {
        addSolid({ role: "deep", kind: "longitudinal", region: "wingStarboard", band: "hold", group: "wingStringers", x: L / 2, y: y, z: wingZ(1), sx: L, sy: t, sz: wing });
        addSolid({ role: "deep", kind: "longitudinal", region: "wingPort", band: "hold", group: "wingStringers", x: L / 2, y: y, z: wingZ(-1), sx: L, sy: t, sz: wing });
      });
      finishMember("wingStringers", {
        count: stringerStations.length * 2,
        placedCount: stringerStations.length * 2,
        spacing_m: hullLongPlan.fittedM * st.wingStringers.every,
        spacing_mm: mToMm(hullLongPlan.fittedM * st.wingStringers.every),
        fittedSpacing_m: hullLongPlan.fittedM * st.wingStringers.every,
        every: st.wingStringers.every,
        height_m: wing,
        span_m: wing,
        lengthEach_m: L,
        totalLength_m: stringerStations.length * 2 * L,
        stations: stringerStations
      });
    }

    if (records.deckLongs.present) {
      const h = Math.max(mmToM(st.deckLongs.heightMm), 0.01);
      const t = Math.max(mmToM(st.deckLongs.thicknessMm), 0.003);
      const y = deckMemberY(env, h, deckT, deckAbove);
      ordinaryDeckLongStations.forEach(function (z) {
        const region = Math.abs(z) <= cargoB / 2 ? "deck" : z > 0 ? "wingStarboard" : "wingPort";
        addSolid({ role: "structure", kind: "longitudinal", region: region, band: "deck", group: "deckLongs", x: L / 2, y: y, z: z, sx: L, sy: h, sz: t });
      });
      finishMember("deckLongs", {
        count: ordinaryDeckLongStations.length,
        placedCount: ordinaryDeckLongStations.length,
        spacing_m: deckLongPlan.spacingM,
        spacing_mm: longMm,
        fittedSpacing_m: deckLongPlan.fittedM,
        height_m: h,
        span_m: L,
        lengthEach_m: L,
        totalLength_m: ordinaryDeckLongStations.length * L,
        stations: ordinaryDeckLongStations
      });
    }

    function placeDeckFrames(id, stations, thicknessM, heightM, role) {
      const y = deckMemberY(env, heightM, deckT, deckAbove);
      stations.forEach(function (x) {
        addSolid({ role: role, kind: "transverse", region: "deck", band: "deck", group: id, x: x, y: y, z: 0, sx: thicknessM, sy: heightM, sz: cargoB });
        addSolid({ role: role, kind: "transverse", region: "wingStarboard", band: "deck", group: id, x: x, y: y, z: wingZ(1), sx: thicknessM, sy: heightM, sz: wing });
        addSolid({ role: role, kind: "transverse", region: "wingPort", band: "deck", group: id, x: x, y: y, z: wingZ(-1), sx: thicknessM, sy: heightM, sz: wing });
      });
    }

    if (records.deckFrames.present) {
      const t = Math.max(mmToM(st.deckFrames.thicknessMm), 0.003);
      const h = Math.max(mmToM(st.deckFrames.heightMm), 0.01);
      placeDeckFrames("deckFrames", ordinaryDeckFrameStations, t, h, "structure");
      finishMember("deckFrames", {
        count: ordinaryDeckFrameStations.length,
        placedCount: ordinaryDeckFrameStations.length,
        spacing_m: transPlan.spacingM,
        spacing_mm: transMm,
        fittedSpacing_m: transPlan.fittedM,
        height_m: h,
        span_m: B,
        lengthEach_m: B,
        totalLength_m: ordinaryDeckFrameStations.length * B,
        stations: ordinaryDeckFrameStations
      });
    }
    if (records.deepBeams.present) {
      const t = Math.max(mmToM(st.deepBeams.thicknessMm), 0.003);
      const h = Math.max(mmToM(st.deepBeams.heightMm), 0.01);
      placeDeckFrames("deepBeams", deepBeamStations, t, h, "deep");
      finishMember("deepBeams", {
        count: deepBeamStations.length,
        placedCount: deepBeamStations.length,
        spacing_m: transPlan.fittedM * st.deepBeams.every,
        spacing_mm: mToMm(transPlan.fittedM * st.deepBeams.every),
        fittedSpacing_m: transPlan.fittedM * st.deepBeams.every,
        every: st.deepBeams.every,
        height_m: h,
        span_m: B,
        lengthEach_m: B,
        totalLength_m: deepBeamStations.length * B,
        stations: deepBeamStations
      });
    }

    if (records.deckGirders.present) {
      const t = Math.max(mmToM(st.deckGirders.thicknessMm), 0.003);
      const h = Math.max(mmToM(st.deckGirders.heightMm), 0.01);
      const y = deckMemberY(env, h, deckT, deckAbove);
      deckGirderStations.forEach(function (z) {
        addSolid({ role: "deep", kind: "longitudinal", region: "deck", band: "deck", group: "deckGirders", x: L / 2, y: y, z: z, sx: L, sy: h, sz: t });
      });
      finishMember("deckGirders", {
        count: deckGirderStations.length,
        placedCount: deckGirderStations.length,
        spacing_m: deckLongPlan.fittedM * st.deckGirders.every,
        spacing_mm: mToMm(deckLongPlan.fittedM * st.deckGirders.every),
        fittedSpacing_m: deckLongPlan.fittedM * st.deckGirders.every,
        every: st.deckGirders.every,
        height_m: h,
        span_m: h,
        lengthEach_m: L,
        totalLength_m: deckGirderStations.length * L,
        stations: deckGirderStations
      });
    }

    const bulkT = Math.max(mmToM(st.endBulkheads.thicknessMm), 0.004);

    function placeBulkheadMembers(transId, longId, bulkX, outward, region) {
      const transStations = hullLongPlan.stations;
      const longStations = cargoLongPlan.stations;
      if (records[transId].present) {
        const t = Math.max(mmToM(st[transId].thicknessMm), 0.003);
        const h = Math.max(mmToM(st[transId].heightMm), 0.01);
        const x = bulkX + outward * (bulkT + h / 2);
        transStations.forEach(function (y) {
          addSolid({
            role: "structure", kind: "transverse", region: region, band: "hold", group: transId,
            x: x, y: y, z: 0, sx: h, sy: t, sz: cargoB
          });
        });
        finishMember(transId, {
          count: transStations.length,
          placedCount: transStations.length,
          spacing_m: hullLongPlan.spacingM,
          spacing_mm: longMm,
          fittedSpacing_m: hullLongPlan.fittedM,
          height_m: h,
          span_m: cargoB,
          lengthEach_m: cargoB,
          totalLength_m: transStations.length * cargoB,
          stations: transStations
        });
      }
      if (records[longId].present) {
        const t = Math.max(mmToM(st[longId].thicknessMm), 0.003);
        const h = Math.max(mmToM(st[longId].heightMm), 0.01);
        const x = bulkX + outward * (bulkT + h / 2);
        longStations.forEach(function (z) {
          addSolid({
            role: "structure", kind: "longitudinal", region: region, band: "hold", group: longId,
            x: x, y: dbH + cargoH / 2, z: z, sx: h, sy: cargoH, sz: t
          });
        });
        finishMember(longId, {
          count: longStations.length,
          placedCount: longStations.length,
          spacing_m: cargoLongPlan.spacingM,
          spacing_mm: longMm,
          fittedSpacing_m: cargoLongPlan.fittedM,
          height_m: h,
          span_m: cargoH,
          lengthEach_m: cargoH,
          totalLength_m: longStations.length * cargoH,
          stations: longStations
        });
      }
    }

    placeBulkheadMembers("aftBulkheadTrans", "aftBulkheadLongs", 0, -1, "aftComp");
    placeBulkheadMembers("fwdBulkheadTrans", "fwdBulkheadLongs", L, 1, "fwdComp");

    function addCompartment(region, bandGroup, xCenter, length, outerX) {
      if (length <= 0) return;
      const shellT = Math.max(mmToM(st.sideShell.thicknessMm), 0.004);
      const bottomT = Math.max(mmToM(st.bottomShell.thicknessMm), 0.004);
      const deckPlateT = Math.max(mmToM(st.deckPlate.thicknessMm), 0.004);
      const endT = Math.max(mmToM(st.endBulkheads.thicknessMm), 0.004);
      addSolid({ role: "outer", kind: "plate", region: region, band: "db", group: bandGroup, x: xCenter, y: bottomT / 2, z: 0, sx: length, sy: bottomT, sz: B });
      addSolid({ role: "outer", kind: "plate", region: region, band: "deck", group: bandGroup, x: xCenter, y: D - deckPlateT / 2, z: 0, sx: length, sy: deckPlateT, sz: B });
      addSolid({ role: "outer", kind: "plate", region: region, band: "hold", group: bandGroup, x: xCenter, y: D / 2, z: B / 2 - shellT / 2, sx: length, sy: D, sz: shellT });
      addSolid({ role: "outer", kind: "plate", region: region, band: "hold", group: bandGroup, x: xCenter, y: D / 2, z: -B / 2 + shellT / 2, sx: length, sy: D, sz: shellT });
      addSolid({ role: "outer", kind: "plate", region: region, band: "hold", group: bandGroup, x: outerX, y: D / 2, z: 0, sx: endT, sy: D, sz: B });
    }

    addCompartment("aftComp", "aftCompartment", -aftLen / 2, aftLen, -aftLen + Math.max(mmToM(st.endBulkheads.thicknessMm), 0.004) / 2);
    addCompartment("fwdComp", "fwdCompartment", L + fwdLen / 2, fwdLen, L + fwdLen - Math.max(mmToM(st.endBulkheads.thicknessMm), 0.004) / 2);

    function compartmentPlate(id, label, length) {
      const area = length > 0 ? (2 * (B * length + D * length + B * D) ) : 0;
      plates.push({
        id: id,
        label: label,
        present: length > 0,
        count: length > 0 ? 1 : 0,
        spacing_m: 0,
        thickness_m: mmToM(st.sideShell.thicknessMm),
        height_m: D,
        area_m2: area
      });
    }
    compartmentPlate("aftCompartment", "Aft compartment plating", aftLen);
    compartmentPlate("fwdCompartment", "Forward compartment plating", fwdLen);

    MEMBER_DEFS.forEach(function (def) {
      if (def.kind === "plate") return;
      const record = records[def.id];
      if (record.present && record.placedCount <= 0) warnings.push(def.label + ": no member remains on this surface.");
    });

    membersOut.sort(function (a, b) {
      const ia = MEMBER_DEFS.findIndex(function (def) { return def.id === a.id; });
      const ib = MEMBER_DEFS.findIndex(function (def) { return def.id === b.id; });
      return ia - ib;
    });
    MEMBER_DEFS.forEach(function (def) {
      if (!membersOut.some(function (item) { return item.id === def.id; })) membersOut.push(records[def.id]);
    });

    const volumes = {
      cargo_m3: cargoB * cargoH * L,
      wingPort_m3: wing * cargoH * L,
      wingStarboard_m3: wing * cargoH * L,
      doubleBottom_m3: B * dbH * L,
      prism_m3: L * B * D,
      aftCompartment_m3: aftLen * B * D,
      fwdCompartment_m3: fwdLen * B * D,
      total_m3: L * B * D + aftLen * B * D + fwdLen * B * D
    };

    const derived = {
      floorHeight_mm: mToMm(dbH),
      girderHeight_mm: mToMm(dbH),
      wingSpan_mm: mToMm(wing),
      stringerWidth_mm: mToMm(wing),
      innerHullHeight_mm: mToMm(cargoH),
      cargoBreadth_mm: mToMm(cargoB),
      deckBeamSpan_mm: mToMm(B),
      cargoHeight_mm: mToMm(cargoH),
      ordinaryBottomWeb_mm: st.floors.heightMm,
      ordinarySideWeb_mm: st.sideFrames.heightMm,
      longSpacing_mm: longMm,
      transSpacing_mm: transMm,
      fwdLength_mm: mToMm(fwdLen),
      aftLength_mm: mToMm(aftLen),
      bulkheadSpan_mm: mToMm(cargoB),
      bulkheadHeight_mm: mToMm(cargoH)
    };

    const grid = buildCargoGrid(env, transPlan, cargoLongPlan, hullLongPlan);

    return {
      envelope: env,
      derived: derived,
      solids: solids,
      plates: plates,
      members: membersOut,
      volumes: volumes,
      grid: grid,
      warnings: warnings,
      heatLossReady: {
        units: { length: "m", area: "m2", volume: "m3" },
        envelope: env,
        derived_mm: derived,
        plates: plates,
        members: membersOut.map(function (m) {
          return {
            id: m.id,
            label: m.label,
            kind: m.kind,
            present: m.present,
            count: m.count,
            placedCount: m.placedCount,
            spacing_m: m.spacing_m,
            spacing_mm: m.spacing_mm,
            fittedSpacing_m: m.fittedSpacing_m,
            every: m.every || 0,
            thickness_m: m.thickness_m,
            height_m: m.height_m,
            span_m: m.span_m,
            lengthEach_m: m.lengthEach_m,
            totalLength_m: m.totalLength_m,
            area_m2: m.area_m2,
            webArea_m2: m.webArea_m2
          };
        }),
        volumes: volumes,
        compartments: {
          aft: {
            id: "aftCompartment",
            label: "Aft compartment",
            length_m: aftLen,
            breadth_m: B,
            height_m: D,
            volume_m3: volumes.aftCompartment_m3,
            provisionalDefault_m: DEFAULTS.aftLength,
            provisional: true
          },
          forward: {
            id: "fwdCompartment",
            label: "Forward compartment",
            length_m: fwdLen,
            breadth_m: B,
            height_m: D,
            volume_m3: volumes.fwdCompartment_m3,
            provisionalDefault_m: DEFAULTS.fwdLength,
            provisional: true
          }
        },
        grid: {
          surfaces: grid.surfaces,
          transSpacing_mm: grid.transSpacing_mm,
          longSpacing_mm: grid.longSpacing_mm,
          lineCount: grid.lineCount
        }
      }
    };
  }

  root.CargoModel = {
    MEMBER_DEFS: MEMBER_DEFS,
    DEFAULTS: DEFAULTS,
    clone: clone,
    fitCount: fitCount,
    gridStations: gridStations,
    pickEvery: pickEvery,
    build: buildCargoModel,
    defById: defById
  };
})(typeof window !== "undefined" ? window : globalThis);
