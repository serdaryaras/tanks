(function (root) {
  "use strict";

  const MEMBER_DEFS = [
    { id: "bottomShell", group: "bottom", region: "bottom", label: "Dip kaplaması", kind: "plate" },
    { id: "innerBottom", group: "bottom", region: "bottom", label: "İç dip kaplaması", kind: "plate" },
    { id: "sideShell", group: "side", region: "side", label: "Borda kaplaması", kind: "plate" },
    { id: "sideInnerHull", group: "side", region: "side", label: "Borda iç cidarı", kind: "plate" },
    { id: "deckPlate", group: "deck", region: "deck", label: "Güverte kaplaması", kind: "plate" },
    { id: "endBulkheads", group: "side", region: "cargo", label: "Kargo bölgesi uç perdeleri", kind: "plate" },
    { id: "floors", group: "bottom", region: "bottom", label: "Enine döşekler", kind: "transverse", role: "ordinary", pair: "deepFloors" },
    { id: "deepFloors", group: "bottom", region: "bottom", label: "Derin döşekler", kind: "transverse", role: "deep", pair: "floors", ordinaryId: "floors" },
    { id: "girders", group: "bottom", region: "bottom", label: "Boyuna kirişler / tulani", kind: "longitudinal", role: "deep", pair: "bottomLongs", ordinaryId: "bottomLongs" },
    { id: "bottomLongs", group: "bottom", region: "bottom", label: "Dip boyuna postaları", kind: "longitudinal", role: "ordinary", pair: "girders" },
    { id: "innerBottomLongs", group: "bottom", region: "bottom", label: "İç dip boyuna postaları", kind: "longitudinal", role: "ordinary", pair: "girders" },
    { id: "sideLongs", group: "side", region: "side", label: "Borda boyuna postaları", kind: "longitudinal", role: "ordinary", pair: "wingStringers" },
    { id: "innerHullLongs", group: "side", region: "side", label: "İç cidar boyuna postaları", kind: "longitudinal", role: "ordinary", pair: "wingStringers" },
    { id: "sideFrames", group: "side", region: "side", label: "Borda enine postaları", kind: "transverse", role: "ordinary", pair: "webFrames" },
    { id: "webFrames", group: "side", region: "side", label: "Derin postalar", kind: "transverse", role: "deep", pair: "sideFrames", ordinaryId: "sideFrames" },
    { id: "wingStringers", group: "side", region: "side", label: "Ara güverte / stringer", kind: "longitudinal", role: "deep", pair: "sideLongs", ordinaryId: "sideLongs" },
    { id: "deckLongs", group: "deck", region: "deck", label: "Güverte boyuna postaları", kind: "longitudinal", role: "ordinary", pair: "deckGirders" },
    { id: "deckFrames", group: "deck", region: "deck", label: "Güverte enine postaları", kind: "transverse", role: "ordinary", pair: "deepBeams" },
    { id: "deepBeams", group: "deck", region: "deck", label: "Derin güverte kemereleri", kind: "transverse", role: "deep", pair: "deckFrames", ordinaryId: "deckFrames" },
    { id: "deckGirders", group: "deck", region: "deck", label: "Boyuna güverte kirişleri", kind: "longitudinal", role: "deep", pair: "deckLongs", ordinaryId: "deckLongs" }
  ];

  const DEFAULTS = {
    L: 59.15,
    B: 14.6,
    D: 7.8,
    dbHeight: 1.1,
    wingWidth: 0.8,
    deckMembers: "below",
    members: {
      bottomShell: { present: true, thickness: 12 },
      innerBottom: { present: true, thickness: 10 },
      sideShell: { present: true, thickness: 12 },
      sideInnerHull: { present: true, thickness: 10 },
      deckPlate: { present: true, thickness: 10 },
      endBulkheads: { present: true, thickness: 10 },
      floors: { present: true, spacing: 680, thickness: 10 },
      deepFloors: { present: true, every: 4, thickness: 12 },
      girders: { present: true, every: 3, thickness: 12 },
      bottomLongs: { present: true, spacing: 680, thickness: 12, height: 120 },
      innerBottomLongs: { present: true, spacing: 680, thickness: 12, height: 120 },
      sideLongs: { present: true, spacing: 680, thickness: 12, height: 120 },
      innerHullLongs: { present: true, spacing: 680, thickness: 12, height: 120 },
      sideFrames: { present: true, spacing: 680, thickness: 10, height: 150 },
      webFrames: { present: true, every: 4, thickness: 12, height: 450 },
      wingStringers: { present: true, every: 3, thickness: 10 },
      deckLongs: { present: true, spacing: 680, thickness: 12, height: 120 },
      deckFrames: { present: true, spacing: 680, thickness: 10, height: 150 },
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
    return Math.max(1, Math.floor(span / step + 1e-9));
  }

  function equalInside(length, count, centered) {
    const n = Math.max(0, Math.floor(num(count, 0)));
    const span = Math.max(0, num(length, 0));
    if (n <= 0 || span <= 0) return [];
    const gap = span / (n + 1);
    const values = [];
    for (let i = 1; i <= n; i += 1) {
      values.push(centered ? -span / 2 + i * gap : i * gap);
    }
    return values;
  }

  function equalAlong(y0, y1, count) {
    return equalInside(y1 - y0, count, false).map(function (offset) {
      return y0 + offset;
    });
  }

  function actualSpacing(length, count) {
    const n = Math.max(0, Math.floor(num(count, 0)));
    const span = Math.max(0, num(length, 0));
    if (n <= 0 || span <= 0) return 0;
    return span / (n + 1);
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
    return {
      present: src.present !== false && src.present !== "false",
      spacingMm: Math.max(0, num(src.spacing, def.spacing || 0)),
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
    if (id === "bottomShell" || id === "deckPlate") {
      return { span_m: env.B, lengthEach_m: env.L, height_m: env.B };
    }
    if (id === "innerBottom") {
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

  function emptyRecord(def, state) {
    return {
      id: def.id,
      label: def.label,
      kind: def.kind,
      role: def.role || "plate",
      present: false,
      count: 0,
      placedCount: 0,
      spacing_m: mmToM(state.spacingMm),
      spacing_mm: state.spacingMm,
      fittedSpacing_m: mmToM(state.spacingMm),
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

  function buildCargoModel(input) {
    const params = input || {};
    const L = Math.max(0.1, num(params.L, DEFAULTS.L));
    const B = Math.max(0.1, num(params.B, DEFAULTS.B));
    const D = Math.max(0.1, num(params.D, DEFAULTS.D));
    const dbH = Math.min(D - 0.05, Math.max(0.05, num(params.dbHeight, DEFAULTS.dbHeight)));
    const wing = Math.min(B / 2 - 0.05, Math.max(0.05, num(params.wingWidth, DEFAULTS.wingWidth)));
    const cargoB = B - 2 * wing;
    const cargoH = D - dbH;
    const deckAbove = params.deckMembers === "above";
    const warnings = [];
    const env = {
      L: L,
      B: B,
      D: D,
      dbHeight: dbH,
      wingWidth: wing,
      cargoBreadth: cargoB,
      cargoHeight: cargoH,
      deckMembers: deckAbove ? "above" : "below"
    };

    if (num(params.dbHeight, DEFAULTS.dbHeight) >= D) warnings.push("Çift dip yüksekliği derinliği aşamaz; sınırlandı.");
    if (2 * num(params.wingWidth, DEFAULTS.wingWidth) >= B) warnings.push("Kanat tankı genişliği tekneye sığmıyor; sınırlandı.");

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

    function ordinaryStations(id, length, alongHeight) {
      const state = st[id];
      const spacingM = mmToM(state.spacingMm);
      const count = fitCount(length, spacingM);
      const stations = alongHeight ? equalAlong(dbH, D, count) : equalInside(length, count, id !== "floors" && id !== "sideFrames" && id !== "deckFrames");
      return { count: count, spacingM: spacingM, fittedM: actualSpacing(length, count), stations: stations };
    }

    const floorPlan = ordinaryStations("floors", L, false);
    const sideFramePlan = ordinaryStations("sideFrames", L, false);
    const deckFramePlan = ordinaryStations("deckFrames", L, false);
    const bottomLongPlan = ordinaryStations("bottomLongs", B, false);
    bottomLongPlan.stations = equalInside(B, bottomLongPlan.count, true);
    const innerBottomLongPlan = ordinaryStations("innerBottomLongs", B, false);
    innerBottomLongPlan.stations = equalInside(B, innerBottomLongPlan.count, true);
    const sideLongPlan = ordinaryStations("sideLongs", cargoH, true);
    const innerHullLongPlan = ordinaryStations("innerHullLongs", cargoH, true);
    const deckLongPlan = ordinaryStations("deckLongs", B, false);
    deckLongPlan.stations = equalInside(B, deckLongPlan.count, true);

    const deepFloorStations = active(st.deepFloors) ? pickEvery(floorPlan.stations, st.deepFloors.every) : [];
    const webFrameStations = active(st.webFrames) ? pickEvery(sideFramePlan.stations, st.webFrames.every) : [];
    const deepBeamStations = active(st.deepBeams) ? pickEvery(deckFramePlan.stations, st.deepBeams.every) : [];
    const girderStations = active(st.girders) ? pickEvery(bottomLongPlan.stations, st.girders.every) : [];
    const stringerStations = active(st.wingStringers) ? pickEvery(sideLongPlan.stations, st.wingStringers.every) : [];
    const deckGirderStations = active(st.deckGirders)
      ? pickEvery(deckLongPlan.stations.filter(function (z) { return Math.abs(z) <= cargoB / 2 + 1e-9; }), st.deckGirders.every)
      : [];

    const ordinaryFloorStations = active(st.floors) ? omitStations(floorPlan.stations, deepFloorStations) : [];
    const ordinarySideFrameStations = active(st.sideFrames) ? omitStations(sideFramePlan.stations, webFrameStations) : [];
    const ordinaryDeckFrameStations = active(st.deckFrames) ? omitStations(deckFramePlan.stations, deepBeamStations) : [];
    const ordinaryBottomLongStations = active(st.bottomLongs) ? omitStations(bottomLongPlan.stations, girderStations) : [];
    const ordinaryInnerBottomLongStations = active(st.innerBottomLongs) ? omitStations(innerBottomLongPlan.stations, girderStations) : [];
    const ordinarySideLongStations = active(st.sideLongs) ? omitStations(sideLongPlan.stations, stringerStations) : [];
    const ordinaryInnerHullLongStations = active(st.innerHullLongs) ? omitStations(innerHullLongPlan.stations, stringerStations) : [];
    const ordinaryDeckLongStations = active(st.deckLongs) ? omitStations(deckLongPlan.stations, deckGirderStations) : [];

    MEMBER_DEFS.forEach(function (def) {
      const state = st[def.id];
      const record = emptyRecord(def, state);
      record.present = active(state);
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
          addSolid({ role: "outer", kind: "plate", region: "bottom", band: "db", group: def.id, x: L / 2, y: t / 2, z: 0, sx: L, sy: t, sz: B });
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
          addSolid({ role: "outer", kind: "plate", region: "cargo", band: "hold", group: def.id, x: t / 2, y: D / 2, z: 0, sx: t, sy: D, sz: cargoB });
          addSolid({ role: "outer", kind: "plate", region: "cargo", band: "hold", group: def.id, x: L - t / 2, y: D / 2, z: 0, sx: t, sy: D, sz: cargoB });
          addSolid({ role: "outer", kind: "plate", region: "wingStarboard", band: "hold", group: def.id, x: t / 2, y: D / 2, z: wingZ(1), sx: t, sy: D, sz: wing });
          addSolid({ role: "outer", kind: "plate", region: "wingStarboard", band: "hold", group: def.id, x: L - t / 2, y: D / 2, z: wingZ(1), sx: t, sy: D, sz: wing });
          addSolid({ role: "outer", kind: "plate", region: "wingPort", band: "hold", group: def.id, x: t / 2, y: D / 2, z: wingZ(-1), sx: t, sy: D, sz: wing });
          addSolid({ role: "outer", kind: "plate", region: "wingPort", band: "hold", group: def.id, x: L - t / 2, y: D / 2, z: wingZ(-1), sx: t, sy: D, sz: wing });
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
    const floorH = dbH;

    function placeFloors(id, stations, thickness, role) {
      stations.forEach(function (x) {
        addSolid({ role: role, kind: "transverse", region: "cargo", band: "db", group: id, x: x, y: floorH / 2, z: 0, sx: thickness, sy: floorH, sz: cargoB });
        addSolid({ role: role, kind: "transverse", region: "wingStarboard", band: "db", group: id, x: x, y: floorH / 2, z: wingZ(1), sx: thickness, sy: floorH, sz: wing });
        addSolid({ role: role, kind: "transverse", region: "wingPort", band: "db", group: id, x: x, y: floorH / 2, z: wingZ(-1), sx: thickness, sy: floorH, sz: wing });
      });
    }

    if (records.floors.present) {
      placeFloors("floors", ordinaryFloorStations, floorT, "structure");
      finishMember("floors", {
        count: ordinaryFloorStations.length,
        placedCount: ordinaryFloorStations.length,
        spacing_m: floorPlan.spacingM,
        spacing_mm: st.floors.spacingMm,
        fittedSpacing_m: floorPlan.fittedM,
        height_m: floorH,
        span_m: B,
        lengthEach_m: B,
        totalLength_m: ordinaryFloorStations.length * B,
        stations: ordinaryFloorStations
      });
    }
    if (records.deepFloors.present) {
      placeFloors("deepFloors", deepFloorStations, deepFloorT, "deep");
      finishMember("deepFloors", {
        count: deepFloorStations.length,
        placedCount: deepFloorStations.length,
        spacing_m: floorPlan.fittedM * st.deepFloors.every,
        spacing_mm: mToMm(floorPlan.fittedM * st.deepFloors.every),
        fittedSpacing_m: floorPlan.fittedM * st.deepFloors.every,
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
        const region = Math.abs(z) <= cargoB / 2 ? "cargo" : z > 0 ? "wingStarboard" : "wingPort";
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
        const region = Math.abs(z) <= cargoB / 2 ? "cargo" : z > 0 ? "wingStarboard" : "wingPort";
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
        spacing_mm: st.bottomLongs.spacingMm,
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
        spacing_m: innerBottomLongPlan.spacingM,
        spacing_mm: st.innerBottomLongs.spacingMm,
        fittedSpacing_m: innerBottomLongPlan.fittedM,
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
        spacing_m: sideLongPlan.spacingM,
        spacing_mm: st.sideLongs.spacingMm,
        fittedSpacing_m: sideLongPlan.fittedM,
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
        spacing_m: innerHullLongPlan.spacingM,
        spacing_mm: st.innerHullLongs.spacingMm,
        fittedSpacing_m: innerHullLongPlan.fittedM,
        height_m: h,
        span_m: L,
        lengthEach_m: L,
        totalLength_m: ordinaryInnerHullLongStations.length * 2 * L,
        stations: ordinaryInnerHullLongStations
      });
    }

    function placeSideFrames(id, stations, thicknessM, role) {
      stations.forEach(function (x) {
        addSolid({
          role: role,
          kind: "transverse",
          region: "wingStarboard",
          band: "hold",
          group: id,
          x: x,
          y: dbH + cargoH / 2,
          z: wingZ(1),
          sx: thicknessM,
          sy: cargoH,
          sz: wing
        });
        addSolid({
          role: role,
          kind: "transverse",
          region: "wingPort",
          band: "hold",
          group: id,
          x: x,
          y: dbH + cargoH / 2,
          z: wingZ(-1),
          sx: thicknessM,
          sy: cargoH,
          sz: wing
        });
      });
    }

    if (records.sideFrames.present) {
      const t = Math.max(mmToM(st.sideFrames.thicknessMm), 0.003);
      const webH = Math.max(mmToM(st.sideFrames.heightMm), 0.01);
      placeSideFrames("sideFrames", ordinarySideFrameStations, t, "structure");
      finishMember("sideFrames", {
        count: ordinarySideFrameStations.length * 2,
        placedCount: ordinarySideFrameStations.length * 2,
        spacing_m: sideFramePlan.spacingM,
        spacing_mm: st.sideFrames.spacingMm,
        fittedSpacing_m: sideFramePlan.fittedM,
        height_m: webH,
        span_m: wing,
        lengthEach_m: cargoH,
        totalLength_m: ordinarySideFrameStations.length * 2 * cargoH,
        stations: ordinarySideFrameStations
      });
    }
    if (records.webFrames.present) {
      const t = Math.max(mmToM(st.webFrames.thicknessMm), 0.003);
      const webH = Math.max(mmToM(st.webFrames.heightMm), 0.01);
      placeSideFrames("webFrames", webFrameStations, t, "deep");
      finishMember("webFrames", {
        count: webFrameStations.length * 2,
        placedCount: webFrameStations.length * 2,
        spacing_m: sideFramePlan.fittedM * st.webFrames.every,
        spacing_mm: mToMm(sideFramePlan.fittedM * st.webFrames.every),
        fittedSpacing_m: sideFramePlan.fittedM * st.webFrames.every,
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
        spacing_m: sideLongPlan.fittedM * st.wingStringers.every,
        spacing_mm: mToMm(sideLongPlan.fittedM * st.wingStringers.every),
        fittedSpacing_m: sideLongPlan.fittedM * st.wingStringers.every,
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
        spacing_mm: st.deckLongs.spacingMm,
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
        spacing_m: deckFramePlan.spacingM,
        spacing_mm: st.deckFrames.spacingMm,
        fittedSpacing_m: deckFramePlan.fittedM,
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
        spacing_m: deckFramePlan.fittedM * st.deepBeams.every,
        spacing_mm: mToMm(deckFramePlan.fittedM * st.deepBeams.every),
        fittedSpacing_m: deckFramePlan.fittedM * st.deepBeams.every,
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

    MEMBER_DEFS.forEach(function (def) {
      if (def.kind === "plate") return;
      const record = records[def.id];
      if (record.present && record.placedCount <= 0) warnings.push(def.label + ": bu yüzeye yerleşen eleman kalmadı.");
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
      prism_m3: L * B * D
    };

    const derived = {
      floorHeight_mm: mToMm(dbH),
      girderHeight_mm: mToMm(dbH),
      wingSpan_mm: mToMm(wing),
      stringerWidth_mm: mToMm(wing),
      innerHullHeight_mm: mToMm(cargoH),
      cargoBreadth_mm: mToMm(cargoB),
      deckBeamSpan_mm: mToMm(B),
      cargoHeight_mm: mToMm(cargoH)
    };

    return {
      envelope: env,
      derived: derived,
      solids: solids,
      plates: plates,
      members: membersOut,
      volumes: volumes,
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
        volumes: volumes
      }
    };
  }

  root.CargoModel = {
    MEMBER_DEFS: MEMBER_DEFS,
    DEFAULTS: DEFAULTS,
    clone: clone,
    fitCount: fitCount,
    equalInside: equalInside,
    pickEvery: pickEvery,
    build: buildCargoModel
  };
})(typeof window !== "undefined" ? window : globalThis);
