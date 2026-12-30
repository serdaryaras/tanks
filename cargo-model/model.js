(function (root) {
  "use strict";

  const MEMBER_DEFS = [
    { id: "bottomShell", group: "plates", label: "Dip kaplaması", kind: "plate" },
    { id: "innerBottom", group: "plates", label: "İç dip kaplaması", kind: "plate" },
    { id: "sideShell", group: "plates", label: "Borda kaplaması", kind: "plate" },
    { id: "sideInnerHull", group: "plates", label: "Borda iç cidarı", kind: "plate" },
    { id: "deckPlate", group: "plates", label: "Güverte kaplaması", kind: "plate" },
    { id: "endBulkheads", group: "plates", label: "Kargo bölgesi uç perdeleri", kind: "plate" },
    { id: "floors", group: "bottom", label: "Enine döşekler", kind: "transverse" },
    { id: "girders", group: "bottom", label: "Boyuna kirişler", kind: "longitudinal" },
    { id: "bottomLongs", group: "bottom", label: "Dip boyuna postaları", kind: "longitudinal" },
    { id: "innerBottomLongs", group: "bottom", label: "İç dip boyuna postaları", kind: "longitudinal" },
    { id: "sideLongs", group: "side", label: "Borda boyuna postaları", kind: "longitudinal" },
    { id: "innerHullLongs", group: "side", label: "İç cidar boyuna postaları", kind: "longitudinal" },
    { id: "sideFrames", group: "side", label: "Borda enine postaları", kind: "transverse" },
    { id: "webFrames", group: "side", label: "Derin postalar", kind: "transverse" },
    { id: "deckLongs", group: "deck", label: "Güverte boyuna postaları", kind: "longitudinal" },
    { id: "deckFrames", group: "deck", label: "Güverte enine postaları", kind: "transverse" },
    { id: "deepBeams", group: "deck", label: "Derin güverte kemereleri", kind: "transverse" },
    { id: "deckGirders", group: "deck", label: "Boyuna güverte kirişleri", kind: "longitudinal" }
  ];

  const DEFAULTS = {
    L: 59.15,
    B: 14.6,
    D: 7.8,
    dbHeight: 1.1,
    wingWidth: 0.8,
    members: {
      bottomShell: { present: true, count: 1, spacing: 59.15, thickness: 0.012, height: 14.6 },
      innerBottom: { present: true, count: 1, spacing: 59.15, thickness: 0.01, height: 14.6 },
      sideShell: { present: true, count: 2, spacing: 14.6, thickness: 0.012, height: 7.8 },
      sideInnerHull: { present: true, count: 2, spacing: 13.0, thickness: 0.01, height: 6.7 },
      deckPlate: { present: true, count: 1, spacing: 59.15, thickness: 0.01, height: 14.6 },
      endBulkheads: { present: true, count: 2, spacing: 59.15, thickness: 0.01, height: 7.8 },
      floors: { present: true, count: 87, spacing: 0.68, thickness: 0.01, height: 1.1 },
      girders: { present: true, count: 7, spacing: 1.97, thickness: 0.012, height: 1.1 },
      bottomLongs: { present: true, count: 20, spacing: 0.68, thickness: 0.012, height: 0.12 },
      innerBottomLongs: { present: true, count: 20, spacing: 0.68, thickness: 0.012, height: 0.12 },
      sideLongs: { present: true, count: 18, spacing: 0.68, thickness: 0.012, height: 0.12 },
      innerHullLongs: { present: true, count: 18, spacing: 0.68, thickness: 0.012, height: 0.12 },
      sideFrames: { present: true, count: 87, spacing: 0.68, thickness: 0.01, height: 0.15 },
      webFrames: { present: true, count: 22, spacing: 2.72, thickness: 0.012, height: 0.45 },
      deckLongs: { present: true, count: 18, spacing: 0.68, thickness: 0.012, height: 0.12 },
      deckFrames: { present: true, count: 87, spacing: 0.68, thickness: 0.01, height: 0.15 },
      deepBeams: { present: true, count: 22, spacing: 2.72, thickness: 0.012, height: 0.4 },
      deckGirders: { present: true, count: 3, spacing: 3.25, thickness: 0.012, height: 0.45 }
    }
  };

  function clone(value) {
    return JSON.parse(JSON.stringify(value));
  }

  function num(value, fallback) {
    const n = Number(value);
    return Number.isFinite(n) ? n : fallback;
  }

  function clampCount(value) {
    return Math.max(0, Math.floor(num(value, 0)));
  }

  function stations(count, spacing, length) {
    const n = clampCount(count);
    const s = Math.max(num(spacing, 0), 0);
    if (n <= 0) return [];
    if (n === 1) return [length / 2];
    const span = (n - 1) * s;
    const start = (length - span) / 2;
    const xs = [];
    for (let i = 0; i < n; i += 1) {
      const x = start + i * s;
      if (x >= -1e-6 && x <= length + 1e-6) xs.push(Math.min(length, Math.max(0, x)));
    }
    return xs;
  }

  function transversePositions(count, spacing, breadth) {
    const n = clampCount(count);
    const s = Math.max(num(spacing, 0), 0);
    if (n <= 0 || breadth <= 0) return [];
    if (n === 1) return [0];
    const span = (n - 1) * s;
    const start = -span / 2;
    const zs = [];
    for (let i = 0; i < n; i += 1) {
      const z = start + i * s;
      if (z >= -breadth / 2 - 1e-6 && z <= breadth / 2 + 1e-6) zs.push(z);
    }
    return zs;
  }

  function verticalPositions(count, spacing, y0, y1) {
    const n = clampCount(count);
    const s = Math.max(num(spacing, 0), 0);
    const height = y1 - y0;
    if (n <= 0 || height <= 0) return [];
    const perSide = Math.max(1, Math.round(n / 2));
    const ys = [];
    if (perSide === 1) {
      ys.push((y0 + y1) / 2);
    } else {
      const span = (perSide - 1) * s;
      const start = y0 + (height - span) / 2;
      for (let i = 0; i < perSide; i += 1) {
        const y = start + i * s;
        if (y >= y0 - 1e-6 && y <= y1 + 1e-6) ys.push(y);
      }
    }
    return ys;
  }

  function memberState(params, id) {
    const src = (params.members && params.members[id]) || {};
    const def = DEFAULTS.members[id];
    return {
      present: src.present !== false && src.present !== "false",
      count: clampCount(src.count != null ? src.count : def.count),
      spacing: Math.max(0, num(src.spacing, def.spacing)),
      thickness: Math.max(0, num(src.thickness, def.thickness)),
      height: Math.max(0, num(src.height, def.height))
    };
  }

  function active(state) {
    return state.present && state.count > 0 && state.thickness > 0;
  }

  function plateArea(id, L, B, D, dbH, wing, cargoB, cargoH) {
    if (id === "bottomShell" || id === "innerBottom" || id === "deckPlate") return B * L;
    if (id === "sideShell") return 2 * D * L;
    if (id === "sideInnerHull") return 2 * cargoH * L;
    if (id === "endBulkheads") return 2 * B * D;
    return 0;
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
    const warnings = [];

    if (num(params.dbHeight, DEFAULTS.dbHeight) >= D) warnings.push("Çift dip yüksekliği derinliği aşamaz; sınırlandı.");
    if (2 * num(params.wingWidth, DEFAULTS.wingWidth) >= B) warnings.push("Kanat tankı genişliği tekneye sığmıyor; sınırlandı.");

    const solids = [];
    const plates = [];
    const membersOut = [];

    function addSolid(solid) {
      solids.push(solid);
    }

    MEMBER_DEFS.forEach(function (def) {
      const state = memberState(params, def.id);
      const record = {
        id: def.id,
        label: def.label,
        kind: def.kind,
        present: active(state),
        count: state.count,
        spacing_m: state.spacing,
        thickness_m: state.thickness,
        height_m: state.height,
        placedCount: 0,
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
          count: state.count,
          spacing_m: state.spacing,
          thickness_m: state.thickness,
          height_m: state.height,
          area_m2: 0
        });
        return;
      }

      if (def.kind === "plate") {
        const area = plateArea(def.id, L, B, D, dbH, wing, cargoB, cargoH);
        record.placedCount = state.count;
        record.span_m = state.height;
        record.lengthEach_m = L;
        record.totalLength_m = L * state.count;
        record.area_m2 = area;
        plates.push({
          id: def.id,
          label: def.label,
          present: true,
          count: state.count,
          spacing_m: state.spacing,
          thickness_m: state.thickness,
          height_m: state.height,
          area_m2: area
        });

        const t = Math.max(state.thickness, 0.004);
        if (def.id === "bottomShell") {
          addSolid({ role: "outer", group: def.id, x: L / 2, y: t / 2, z: 0, sx: L, sy: t, sz: B });
        } else if (def.id === "innerBottom") {
          addSolid({ role: "inner", group: def.id, x: L / 2, y: dbH - t / 2, z: 0, sx: L, sy: t, sz: B });
        } else if (def.id === "deckPlate") {
          addSolid({ role: "outer", group: def.id, x: L / 2, y: D - t / 2, z: 0, sx: L, sy: t, sz: B });
        } else if (def.id === "sideShell") {
          addSolid({ role: "outer", group: def.id, x: L / 2, y: D / 2, z: B / 2 - t / 2, sx: L, sy: D, sz: t });
          addSolid({ role: "outer", group: def.id, x: L / 2, y: D / 2, z: -B / 2 + t / 2, sx: L, sy: D, sz: t });
        } else if (def.id === "sideInnerHull") {
          const z = cargoB / 2 + t / 2;
          addSolid({ role: "inner", group: def.id, x: L / 2, y: dbH + cargoH / 2, z: z, sx: L, sy: cargoH, sz: t });
          addSolid({ role: "inner", group: def.id, x: L / 2, y: dbH + cargoH / 2, z: -z, sx: L, sy: cargoH, sz: t });
        } else if (def.id === "endBulkheads") {
          addSolid({ role: "outer", group: def.id, x: t / 2, y: D / 2, z: 0, sx: t, sy: D, sz: B });
          addSolid({ role: "outer", group: def.id, x: L - t / 2, y: D / 2, z: 0, sx: t, sy: D, sz: B });
        }
        membersOut.push(record);
        return;
      }

      plates.push({
        id: def.id,
        label: def.label,
        present: true,
        count: state.count,
        spacing_m: state.spacing,
        thickness_m: state.thickness,
        height_m: state.height,
        area_m2: 0
      });

      const t = Math.max(state.thickness, 0.003);
      const h = Math.max(state.height, 0.01);

      if (def.id === "floors") {
        const xs = stations(state.count, state.spacing, L);
        record.placedCount = xs.length;
        record.span_m = cargoB;
        record.lengthEach_m = cargoB + 2 * wing;
        xs.forEach(function (x) {
          addSolid({ role: "structure", group: def.id, x: x, y: h / 2, z: 0, sx: t, sy: h, sz: cargoB });
          addSolid({ role: "structure", group: def.id, x: x, y: h / 2, z: cargoB / 2 + wing / 2, sx: t, sy: h, sz: wing });
          addSolid({ role: "structure", group: def.id, x: x, y: h / 2, z: -(cargoB / 2 + wing / 2), sx: t, sy: h, sz: wing });
        });
        record.placedCount = xs.length;
        record.totalLength_m = xs.length * (cargoB + 2 * wing);
      } else if (def.id === "girders") {
        const zs = transversePositions(state.count, state.spacing, B);
        record.placedCount = zs.length;
        record.span_m = h;
        record.lengthEach_m = L;
        zs.forEach(function (z) {
          addSolid({ role: "structure", group: def.id, x: L / 2, y: h / 2, z: z, sx: L, sy: h, sz: t });
        });
        record.totalLength_m = zs.length * L;
      } else if (def.id === "bottomLongs" || def.id === "innerBottomLongs") {
        const zs = transversePositions(state.count, state.spacing, B - 0.2);
        const y = def.id === "bottomLongs" ? h / 2 : dbH - h / 2;
        record.placedCount = zs.length;
        record.span_m = L;
        record.lengthEach_m = L;
        zs.forEach(function (z) {
          addSolid({ role: "structure", group: def.id, x: L / 2, y: y, z: z, sx: L, sy: h, sz: t });
        });
        record.totalLength_m = zs.length * L;
      } else if (def.id === "sideLongs" || def.id === "innerHullLongs") {
        const ys = verticalPositions(state.count, state.spacing, dbH + 0.05, D - 0.05);
        const perSide = ys.length;
        record.placedCount = perSide * 2;
        record.span_m = L;
        record.lengthEach_m = L;
        ys.forEach(function (y) {
          const zShell = B / 2 - h / 2;
          const zInner = cargoB / 2 + h / 2;
          if (def.id === "sideLongs") {
            addSolid({ role: "structure", group: def.id, x: L / 2, y: y, z: zShell, sx: L, sy: t, sz: h });
            addSolid({ role: "structure", group: def.id, x: L / 2, y: y, z: -zShell, sx: L, sy: t, sz: h });
          } else {
            addSolid({ role: "structure", group: def.id, x: L / 2, y: y, z: zInner, sx: L, sy: t, sz: h });
            addSolid({ role: "structure", group: def.id, x: L / 2, y: y, z: -zInner, sx: L, sy: t, sz: h });
          }
        });
        record.totalLength_m = record.placedCount * L;
      } else if (def.id === "sideFrames" || def.id === "webFrames") {
        const xs = stations(state.count, state.spacing, L);
        const frameH = Math.min(h, wing);
        record.placedCount = xs.length;
        record.span_m = wing;
        record.lengthEach_m = cargoH;
        xs.forEach(function (x) {
          const z = cargoB / 2 + wing / 2;
          addSolid({
            role: def.id === "webFrames" ? "deep" : "structure",
            group: def.id,
            x: x,
            y: dbH + cargoH / 2,
            z: z,
            sx: t,
            sy: cargoH,
            sz: frameH
          });
          addSolid({
            role: def.id === "webFrames" ? "deep" : "structure",
            group: def.id,
            x: x,
            y: dbH + cargoH / 2,
            z: -z,
            sx: t,
            sy: cargoH,
            sz: frameH
          });
        });
        record.totalLength_m = xs.length * 2 * cargoH;
      } else if (def.id === "deckLongs") {
        const zs = transversePositions(state.count, state.spacing, cargoB - 0.2);
        record.placedCount = zs.length;
        record.span_m = L;
        record.lengthEach_m = L;
        zs.forEach(function (z) {
          addSolid({ role: "structure", group: def.id, x: L / 2, y: D - h / 2, z: z, sx: L, sy: h, sz: t });
        });
        record.totalLength_m = zs.length * L;
      } else if (def.id === "deckFrames" || def.id === "deepBeams") {
        const xs = stations(state.count, state.spacing, L);
        record.placedCount = xs.length;
        record.span_m = cargoB;
        record.lengthEach_m = cargoB + 2 * wing;
        xs.forEach(function (x) {
          addSolid({
            role: def.id === "deepBeams" ? "deep" : "structure",
            group: def.id,
            x: x,
            y: D - h / 2,
            z: 0,
            sx: t,
            sy: h,
            sz: cargoB
          });
          addSolid({
            role: def.id === "deepBeams" ? "deep" : "structure",
            group: def.id,
            x: x,
            y: D - h / 2,
            z: cargoB / 2 + wing / 2,
            sx: t,
            sy: h,
            sz: wing
          });
          addSolid({
            role: def.id === "deepBeams" ? "deep" : "structure",
            group: def.id,
            x: x,
            y: D - h / 2,
            z: -(cargoB / 2 + wing / 2),
            sx: t,
            sy: h,
            sz: wing
          });
        });
        record.totalLength_m = xs.length * (cargoB + 2 * wing);
      } else if (def.id === "deckGirders") {
        const zs = transversePositions(state.count, state.spacing, cargoB);
        record.placedCount = zs.length;
        record.span_m = h;
        record.lengthEach_m = L;
        zs.forEach(function (z) {
          addSolid({ role: "deep", group: def.id, x: L / 2, y: D - h / 2, z: z, sx: L, sy: h, sz: t });
        });
        record.totalLength_m = zs.length * L;
      }

      const fitted = stations(state.count, state.spacing, L).length;
      if (def.kind !== "plate" && fitted < state.count && (def.id === "floors" || def.id === "sideFrames" || def.id === "webFrames" || def.id === "deckFrames" || def.id === "deepBeams")) {
        warnings.push(def.label + ": istenen adet boya sığmadı, " + fitted + " istasyon yerleştirildi.");
      } else if (def.kind !== "plate" && record.placedCount < state.count && fitted >= state.count && def.id !== "sideFrames" && def.id !== "deckFrames") {
        warnings.push(def.label + ": istenen adet genişliğe sığmadı, " + record.placedCount + " yerleştirildi.");
      }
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
      envelope: { L: L, B: B, D: D, dbHeight: dbH, wingWidth: wing, cargoBreadth: cargoB, cargoHeight: cargoH },
      solids: solids,
      plates: plates,
      members: membersOut,
      volumes: volumes,
      warnings: warnings,
      heatLossReady: {
        units: { length: "m", area: "m2", volume: "m3" },
        envelope: { L: L, B: B, D: D, dbHeight: dbH, wingWidth: wing, cargoBreadth: cargoB, cargoHeight: cargoH },
        plates: plates,
        members: membersOut.map(function (m) {
          return {
            id: m.id,
            label: m.label,
            present: m.present,
            count: m.count,
            placedCount: m.placedCount,
            spacing_m: m.spacing_m,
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
    build: buildCargoModel
  };
})(typeof window !== "undefined" ? window : globalThis);
