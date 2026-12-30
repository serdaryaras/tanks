(function (root) {
  "use strict";

  const MEMBER_DEFS = [
    { id: "bottomShell", group: "plates", label: "Dip kaplaması", kind: "plate" },
    { id: "innerBottom", group: "plates", label: "İç dip kaplaması", kind: "plate" },
    { id: "sideShell", group: "plates", label: "Borda kaplaması", kind: "plate" },
    { id: "sideInnerHull", group: "plates", label: "Borda iç cidarı", kind: "plate" },
    { id: "deckPlate", group: "plates", label: "Güverte kaplaması", kind: "plate" },
    { id: "endBulkheads", group: "plates", label: "Kargo bölgesi uç perdeleri", kind: "plate" },
    { id: "floors", group: "bottom", label: "Enine döşekler", kind: "transverse", axis: "length" },
    { id: "girders", group: "bottom", label: "Boyuna kirişler", kind: "longitudinal", axis: "breadth" },
    { id: "bottomLongs", group: "bottom", label: "Dip boyuna postaları", kind: "longitudinal", axis: "breadth" },
    { id: "innerBottomLongs", group: "bottom", label: "İç dip boyuna postaları", kind: "longitudinal", axis: "breadth" },
    { id: "sideLongs", group: "side", label: "Borda boyuna postaları", kind: "longitudinal", axis: "height" },
    { id: "innerHullLongs", group: "side", label: "İç cidar boyuna postaları", kind: "longitudinal", axis: "height" },
    { id: "sideFrames", group: "side", label: "Borda enine postaları", kind: "transverse", axis: "length" },
    { id: "webFrames", group: "side", label: "Derin postalar", kind: "transverse", axis: "length" },
    { id: "wingStringers", group: "side", label: "Ara güverte / stringer", kind: "longitudinal", axis: "height" },
    { id: "deckLongs", group: "deck", label: "Güverte boyuna postaları", kind: "longitudinal", axis: "breadth" },
    { id: "deckFrames", group: "deck", label: "Güverte enine postaları", kind: "transverse", axis: "length" },
    { id: "deepBeams", group: "deck", label: "Derin güverte kemereleri", kind: "transverse", axis: "length" },
    { id: "deckGirders", group: "deck", label: "Boyuna güverte kirişleri", kind: "longitudinal", axis: "breadth" }
  ];

  const DEFAULTS = {
    L: 59.15,
    B: 14.6,
    D: 7.8,
    dbHeight: 1.1,
    wingWidth: 0.8,
    deckMembers: "below",
    members: {
      bottomShell: { present: true, spacing: 59.15, thickness: 0.012, height: 14.6 },
      innerBottom: { present: true, spacing: 59.15, thickness: 0.01, height: 14.6 },
      sideShell: { present: true, spacing: 14.6, thickness: 0.012, height: 7.8 },
      sideInnerHull: { present: true, spacing: 13.0, thickness: 0.01, height: 6.7 },
      deckPlate: { present: true, spacing: 59.15, thickness: 0.01, height: 14.6 },
      endBulkheads: { present: true, spacing: 59.15, thickness: 0.01, height: 7.8 },
      floors: { present: true, spacing: 0.68, thickness: 0.01, height: 1.1 },
      girders: { present: true, spacing: 1.97, thickness: 0.012, height: 1.1 },
      bottomLongs: { present: true, spacing: 0.68, thickness: 0.012, height: 0.12 },
      innerBottomLongs: { present: true, spacing: 0.68, thickness: 0.012, height: 0.12 },
      sideLongs: { present: true, spacing: 0.68, thickness: 0.012, height: 0.12 },
      innerHullLongs: { present: true, spacing: 0.68, thickness: 0.012, height: 0.12 },
      sideFrames: { present: true, spacing: 0.68, thickness: 0.01, height: 0.15 },
      webFrames: { present: true, spacing: 2.72, thickness: 0.012, height: 0.45 },
      wingStringers: { present: true, spacing: 1.675, thickness: 0.01, height: 0.8 },
      deckLongs: { present: true, spacing: 0.68, thickness: 0.012, height: 0.12 },
      deckFrames: { present: true, spacing: 0.68, thickness: 0.01, height: 0.15 },
      deepBeams: { present: true, spacing: 2.72, thickness: 0.012, height: 0.4 },
      deckGirders: { present: true, spacing: 3.25, thickness: 0.012, height: 0.45 }
    }
  };

  function clone(value) {
    return JSON.parse(JSON.stringify(value));
  }

  function num(value, fallback) {
    const n = Number(value);
    return Number.isFinite(n) ? n : fallback;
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

  function memberState(params, id) {
    const src = (params.members && params.members[id]) || {};
    const def = DEFAULTS.members[id];
    return {
      present: src.present !== false && src.present !== "false",
      spacing: Math.max(0, num(src.spacing, def.spacing)),
      thickness: Math.max(0, num(src.thickness, def.thickness)),
      height: Math.max(0, num(src.height, def.height))
    };
  }

  function active(state) {
    return state.present && state.thickness > 0;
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

  function surfaceLength(id, env) {
    if (id === "floors" || id === "sideFrames" || id === "webFrames" || id === "deckFrames" || id === "deepBeams") return env.L;
    if (id === "girders" || id === "bottomLongs" || id === "innerBottomLongs" || id === "deckLongs") return env.B;
    if (id === "deckGirders") return env.cargoBreadth;
    if (id === "sideLongs" || id === "innerHullLongs" || id === "wingStringers") return env.cargoHeight;
    return env.L;
  }

  function deckMemberY(env, memberHeight, deckThickness, above) {
    if (above) return env.D + memberHeight / 2;
    return env.D - deckThickness - memberHeight / 2;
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
    const deckState = memberState(params, "deckPlate");
    const deckT = Math.max(deckState.thickness, 0.004);

    function addSolid(solid) {
      solids.push(solid);
    }

    function wingZ(sign) {
      return sign * (cargoB / 2 + wing / 2);
    }

    MEMBER_DEFS.forEach(function (def) {
      const state = memberState(params, def.id);
      const record = {
        id: def.id,
        label: def.label,
        kind: def.kind,
        present: active(state),
        count: 0,
        placedCount: 0,
        spacing_m: state.spacing,
        fittedSpacing_m: state.spacing,
        thickness_m: state.thickness,
        height_m: state.height,
        span_m: 0,
        lengthEach_m: 0,
        totalLength_m: 0,
        area_m2: 0,
        webArea_m2: 0
      };

      if (!active(state)) {
        membersOut.push(record);
        plates.push({
          id: def.id,
          label: def.label,
          present: false,
          count: 0,
          spacing_m: state.spacing,
          thickness_m: state.thickness,
          height_m: state.height,
          area_m2: 0
        });
        return;
      }

      if (def.kind === "plate") {
        const area = plateArea(def.id, L, B, D, cargoH);
        const count = plateCount(def.id);
        record.count = count;
        record.placedCount = count;
        record.span_m = def.id === "sideShell" ? D : def.id === "sideInnerHull" ? cargoH : def.id === "endBulkheads" ? D : B;
        record.lengthEach_m = def.id === "endBulkheads" ? B : L;
        record.totalLength_m = record.lengthEach_m * count;
        record.area_m2 = area;
        plates.push({
          id: def.id,
          label: def.label,
          present: true,
          count: count,
          spacing_m: state.spacing,
          thickness_m: state.thickness,
          height_m: state.height,
          area_m2: area
        });

        const t = Math.max(state.thickness, 0.004);
        if (def.id === "bottomShell") {
          addSolid({ role: "outer", region: "bottom", band: "db", group: def.id, x: L / 2, y: t / 2, z: 0, sx: L, sy: t, sz: B });
        } else if (def.id === "innerBottom") {
          addSolid({ role: "inner", region: "cargo", band: "db", group: def.id, x: L / 2, y: dbH - t / 2, z: 0, sx: L, sy: t, sz: cargoB });
          addSolid({ role: "inner", region: "wingStarboard", band: "db", group: def.id, x: L / 2, y: dbH - t / 2, z: wingZ(1), sx: L, sy: t, sz: wing });
          addSolid({ role: "inner", region: "wingPort", band: "db", group: def.id, x: L / 2, y: dbH - t / 2, z: wingZ(-1), sx: L, sy: t, sz: wing });
        } else if (def.id === "deckPlate") {
          addSolid({ role: "outer", region: "deck", band: "deck", group: def.id, x: L / 2, y: D - t / 2, z: 0, sx: L, sy: t, sz: cargoB });
          addSolid({ role: "outer", region: "deck", band: "deck", group: def.id, x: L / 2, y: D - t / 2, z: wingZ(1), sx: L, sy: t, sz: wing });
          addSolid({ role: "outer", region: "deck", band: "deck", group: def.id, x: L / 2, y: D - t / 2, z: wingZ(-1), sx: L, sy: t, sz: wing });
        } else if (def.id === "sideShell") {
          addSolid({ role: "outer", region: "wingStarboard", band: "hold", group: def.id, x: L / 2, y: D / 2, z: B / 2 - t / 2, sx: L, sy: D, sz: t });
          addSolid({ role: "outer", region: "wingPort", band: "hold", group: def.id, x: L / 2, y: D / 2, z: -B / 2 + t / 2, sx: L, sy: D, sz: t });
        } else if (def.id === "sideInnerHull") {
          const z = cargoB / 2 + t / 2;
          addSolid({ role: "inner", region: "wingStarboard", band: "hold", group: def.id, x: L / 2, y: dbH + cargoH / 2, z: z, sx: L, sy: cargoH, sz: t });
          addSolid({ role: "inner", region: "wingPort", band: "hold", group: def.id, x: L / 2, y: dbH + cargoH / 2, z: -z, sx: L, sy: cargoH, sz: t });
        } else if (def.id === "endBulkheads") {
          addSolid({ role: "outer", region: "cargo", band: "hold", group: def.id, x: t / 2, y: D / 2, z: 0, sx: t, sy: D, sz: cargoB });
          addSolid({ role: "outer", region: "cargo", band: "hold", group: def.id, x: L - t / 2, y: D / 2, z: 0, sx: t, sy: D, sz: cargoB });
          addSolid({ role: "outer", region: "wingStarboard", band: "hold", group: def.id, x: t / 2, y: D / 2, z: wingZ(1), sx: t, sy: D, sz: wing });
          addSolid({ role: "outer", region: "wingStarboard", band: "hold", group: def.id, x: L - t / 2, y: D / 2, z: wingZ(1), sx: t, sy: D, sz: wing });
          addSolid({ role: "outer", region: "wingPort", band: "hold", group: def.id, x: t / 2, y: D / 2, z: wingZ(-1), sx: t, sy: D, sz: wing });
          addSolid({ role: "outer", region: "wingPort", band: "hold", group: def.id, x: L - t / 2, y: D / 2, z: wingZ(-1), sx: t, sy: D, sz: wing });
        }
        membersOut.push(record);
        return;
      }

      const t = Math.max(state.thickness, 0.003);
      const h = Math.max(state.height, 0.01);
      const lengthForFit = surfaceLength(def.id, env);
      const count = fitCount(lengthForFit, state.spacing);
      record.count = count;
      record.fittedSpacing_m = actualSpacing(lengthForFit, count);

      plates.push({
        id: def.id,
        label: def.label,
        present: true,
        count: count,
        spacing_m: state.spacing,
        thickness_m: state.thickness,
        height_m: state.height,
        area_m2: 0
      });

      if (def.id === "floors") {
        const xs = equalInside(L, count, false);
        const floorH = Math.min(Math.max(h, 0.01), dbH);
        record.placedCount = xs.length;
        record.span_m = B;
        record.height_m = floorH;
        record.lengthEach_m = B;
        xs.forEach(function (x) {
          addSolid({ role: "structure", region: "cargo", band: "db", group: def.id, x: x, y: floorH / 2, z: 0, sx: t, sy: floorH, sz: cargoB });
          addSolid({ role: "structure", region: "wingStarboard", band: "db", group: def.id, x: x, y: floorH / 2, z: wingZ(1), sx: t, sy: floorH, sz: wing });
          addSolid({ role: "structure", region: "wingPort", band: "db", group: def.id, x: x, y: floorH / 2, z: wingZ(-1), sx: t, sy: floorH, sz: wing });
        });
        record.totalLength_m = xs.length * B;
      } else if (def.id === "girders") {
        const zs = equalInside(B, count, true);
        const girderH = Math.min(Math.max(h, 0.01), dbH);
        record.placedCount = zs.length;
        record.span_m = girderH;
        record.height_m = girderH;
        record.lengthEach_m = L;
        zs.forEach(function (z) {
          const region = Math.abs(z) <= cargoB / 2 ? "cargo" : z > 0 ? "wingStarboard" : "wingPort";
          addSolid({ role: "structure", region: region, band: "db", group: def.id, x: L / 2, y: girderH / 2, z: z, sx: L, sy: girderH, sz: t });
        });
        record.totalLength_m = zs.length * L;
      } else if (def.id === "bottomLongs" || def.id === "innerBottomLongs") {
        const zs = equalInside(B, count, true);
        const y = def.id === "bottomLongs" ? h / 2 : dbH - h / 2;
        record.placedCount = zs.length;
        record.span_m = L;
        record.lengthEach_m = L;
        zs.forEach(function (z) {
          const region = Math.abs(z) <= cargoB / 2 ? "cargo" : z > 0 ? "wingStarboard" : "wingPort";
          addSolid({ role: "structure", region: region, band: "db", group: def.id, x: L / 2, y: y, z: z, sx: L, sy: h, sz: t });
        });
        record.totalLength_m = zs.length * L;
      } else if (def.id === "sideLongs" || def.id === "innerHullLongs") {
        const ys = equalAlong(dbH, D, count);
        record.count = ys.length * 2;
        record.placedCount = ys.length * 2;
        record.span_m = L;
        record.lengthEach_m = L;
        ys.forEach(function (y) {
          const zShell = B / 2 - h / 2;
          const zInner = cargoB / 2 + h / 2;
          if (def.id === "sideLongs") {
            addSolid({ role: "structure", region: "wingStarboard", band: "hold", group: def.id, x: L / 2, y: y, z: zShell, sx: L, sy: t, sz: h });
            addSolid({ role: "structure", region: "wingPort", band: "hold", group: def.id, x: L / 2, y: y, z: -zShell, sx: L, sy: t, sz: h });
          } else {
            addSolid({ role: "structure", region: "wingStarboard", band: "hold", group: def.id, x: L / 2, y: y, z: zInner, sx: L, sy: t, sz: h });
            addSolid({ role: "structure", region: "wingPort", band: "hold", group: def.id, x: L / 2, y: y, z: -zInner, sx: L, sy: t, sz: h });
          }
        });
        record.totalLength_m = record.placedCount * L;
      } else if (def.id === "sideFrames" || def.id === "webFrames") {
        const xs = equalInside(L, count, false);
        record.count = xs.length * 2;
        record.placedCount = xs.length * 2;
        record.span_m = wing;
        record.lengthEach_m = cargoH;
        xs.forEach(function (x) {
          addSolid({
            role: def.id === "webFrames" ? "deep" : "structure",
            region: "wingStarboard",
            band: "hold",
            group: def.id,
            x: x,
            y: dbH + cargoH / 2,
            z: wingZ(1),
            sx: t,
            sy: cargoH,
            sz: wing
          });
          addSolid({
            role: def.id === "webFrames" ? "deep" : "structure",
            region: "wingPort",
            band: "hold",
            group: def.id,
            x: x,
            y: dbH + cargoH / 2,
            z: wingZ(-1),
            sx: t,
            sy: cargoH,
            sz: wing
          });
        });
        record.totalLength_m = xs.length * 2 * cargoH;
      } else if (def.id === "wingStringers") {
        const ys = equalAlong(dbH, D, count);
        record.count = ys.length * 2;
        record.placedCount = ys.length * 2;
        record.span_m = wing;
        record.lengthEach_m = L;
        ys.forEach(function (y) {
          addSolid({ role: "structure", region: "wingStarboard", band: "hold", group: def.id, x: L / 2, y: y, z: wingZ(1), sx: L, sy: t, sz: wing });
          addSolid({ role: "structure", region: "wingPort", band: "hold", group: def.id, x: L / 2, y: y, z: wingZ(-1), sx: L, sy: t, sz: wing });
        });
        record.totalLength_m = record.placedCount * L;
      } else if (def.id === "deckLongs") {
        const zs = equalInside(B, count, true);
        const y = deckMemberY(env, h, deckT, deckAbove);
        record.placedCount = zs.length;
        record.span_m = L;
        record.lengthEach_m = L;
        zs.forEach(function (z) {
          const region = Math.abs(z) <= cargoB / 2 ? "deck" : z > 0 ? "wingStarboard" : "wingPort";
          addSolid({ role: "structure", region: region, band: "deck", group: def.id, x: L / 2, y: y, z: z, sx: L, sy: h, sz: t });
        });
        record.totalLength_m = zs.length * L;
      } else if (def.id === "deckFrames" || def.id === "deepBeams") {
        const xs = equalInside(L, count, false);
        const y = deckMemberY(env, h, deckT, deckAbove);
        record.placedCount = xs.length;
        record.span_m = B;
        record.lengthEach_m = B;
        xs.forEach(function (x) {
          addSolid({
            role: def.id === "deepBeams" ? "deep" : "structure",
            region: "deck",
            band: "deck",
            group: def.id,
            x: x,
            y: y,
            z: 0,
            sx: t,
            sy: h,
            sz: cargoB
          });
          addSolid({
            role: def.id === "deepBeams" ? "deep" : "structure",
            region: "wingStarboard",
            band: "deck",
            group: def.id,
            x: x,
            y: y,
            z: wingZ(1),
            sx: t,
            sy: h,
            sz: wing
          });
          addSolid({
            role: def.id === "deepBeams" ? "deep" : "structure",
            region: "wingPort",
            band: "deck",
            group: def.id,
            x: x,
            y: y,
            z: wingZ(-1),
            sx: t,
            sy: h,
            sz: wing
          });
        });
        record.totalLength_m = xs.length * B;
      } else if (def.id === "deckGirders") {
        const zs = equalInside(cargoB, count, true);
        const y = deckMemberY(env, h, deckT, deckAbove);
        record.placedCount = zs.length;
        record.span_m = h;
        record.lengthEach_m = L;
        zs.forEach(function (z) {
          addSolid({ role: "deep", region: "deck", band: "deck", group: def.id, x: L / 2, y: y, z: z, sx: L, sy: h, sz: t });
        });
        record.totalLength_m = zs.length * L;
      }

      if (count <= 0) warnings.push(def.label + ": verilen aralık bu yüzeye sığmadı.");
      record.webArea_m2 = record.totalLength_m * state.height;
      record.area_m2 = record.webArea_m2;
      membersOut.push(record);
    });

    const volumes = {
      cargo_m3: cargoB * cargoH * L,
      wingPort_m3: wing * cargoH * L,
      wingStarboard_m3: wing * cargoH * L,
      doubleBottom_m3: B * dbH * L,
      prism_m3: L * B * D
    };

    return {
      envelope: env,
      solids: solids,
      plates: plates,
      members: membersOut,
      volumes: volumes,
      warnings: warnings,
      heatLossReady: {
        units: { length: "m", area: "m2", volume: "m3" },
        envelope: env,
        plates: plates,
        members: membersOut.map(function (m) {
          return {
            id: m.id,
            label: m.label,
            present: m.present,
            count: m.count,
            placedCount: m.placedCount,
            spacing_m: m.spacing_m,
            fittedSpacing_m: m.fittedSpacing_m,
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
    build: buildCargoModel
  };
})(typeof window !== "undefined" ? window : globalThis);
