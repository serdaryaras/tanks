(function () {
  "use strict";

  const ASSUMPTIONS = [
    "All dimensions are provisional and can be changed in the interface.",
    "Principal dimensions L, B, D, double-bottom height, and wing-tank width are in metres. Member thickness, web height, and derived spans are in millimetres.",
    "The cargo region is prismatic: deck sheer and bow form are ignored.",
    "The half-ship section is mirrored about the centreline.",
    "The double bottom also extends under the wing tanks. Wing tanks run from the inner bottom to the deck.",
    "The cargo tank is closed by six faces: tank top, deck, port inner hull, starboard inner hull, aft end, and forward end. Transverse and longitudinal frame spacing form a grid on these faces.",
    "Structural members sit on this grid. The user enters only longitudinal and transverse frame spacing; a separate spacing is not requested for each member.",
    "The cargo tank interior has no structural members. Bottom members sit in the double bottom, side members in the wing tanks, and deck members outside the deck plating.",
    "Forward and aft bulkhead members are on the opposite face of the cargo tank, on the forward or aft compartment side.",
    "Deep members are placed by station count, not by a length spacing. Default: web frame, deep floor, and deep beam at every 4th ordinary station.",
    "At a station that has a deep member, the ordinary member of the same family is not placed.",
    "Member count is not entered. Grid stations set the count; the calculated count is read-only.",
    "Bottom transverse frames and side transverse frames are absent on most ships and are off by default. Deep floors and web frames still use the grid stations.",
    "Ordinary transverse frames, when present, extend only by the web height. Deep floors span the double-bottom height, and web frames span the wing-tank width.",
    "Floor height and girder height follow the double-bottom height and are not entered separately. The wing stringer spans the wing-tank width.",
    "Deck-structure span follows the compartment breadth, and inner-hull height follows the cargo height. Ordinary-member web height is entered in millimetres when it is a scantling.",
    "Longitudinals were read as L120x12: height 120 mm, thickness 12 mm.",
    "Port and starboard wing tanks are the same. Port structure inputs are applied to starboard; starboard inputs are locked.",
    "Plate thicknesses and inner-hull and deck member heights are provisional because they could not be read clearly.",
    "Bilge radius, brackets, manholes, and stiffener end details are not modelled.",
    "The deck is single-skin. Deck longitudinals, transverse frames, deep beams, and deck girders are above the deck plating so they do not enter the cargo volume.",
    "End bulkheads were added to close the prism. Cargo length was not given separately on the drawings, so length L was used.",
    "The default longitudinal and transverse frame spacing is 600 mm.",
    "The forward compartment is at the forward end of the cargo tank, and the aft compartment is at the aft end. Their lengths were not given on the drawing, so the provisional default is 6.00 m and can be changed in the interface.",
    "The forward bulkhead closes the forward end of the cargo tank and opens into the forward compartment. The aft bulkhead closes the aft end and opens into the aft compartment.",
    "On a bulkhead, longitudinal members run in the height direction. The bulkhead grid is built from the longitudinal frame spacing. Bulkhead members are on the compartment side."
  ];

  const MAIN_FIELDS = [
    { id: "L", label: "Length L (m)", step: "0.01" },
    { id: "B", label: "Breadth B (m)", step: "0.01" },
    { id: "D", label: "Depth D (m)", step: "0.01" },
    { id: "dbHeight", label: "Double-bottom height (m)", step: "0.001" },
    { id: "wingWidth", label: "Wing-tank width (m)", step: "0.001" }
  ];

  const COMPARTMENT_FIELDS = [
    { id: "aftLength", label: "Aft compartment length (m)", step: "0.01" },
    { id: "fwdLength", label: "Forward compartment length (m)", step: "0.01" }
  ];

  const SPACING_FIELDS = [
    { id: "longSpacing", label: "Longitudinal frame spacing (mm)", step: "1" },
    { id: "transSpacing", label: "Transverse frame spacing (mm)", step: "1" }
  ];

  const GROUPS = [
    { id: "bottom", title: "Bottom structure" },
    { id: "wingPort", title: "Port wing tank", sourceGroup: "side" },
    { id: "wingStarboard", title: "Starboard wing tank", sourceGroup: "side", locked: true },
    { id: "deck", title: "Deck" },
    { id: "fwdBulkhead", title: "Forward bulkhead" },
    { id: "aftBulkhead", title: "Aft bulkhead" }
  ];

  const FILTER_GROUPS = {
    all: ["bottom", "wingPort", "wingStarboard", "deck", "fwdBulkhead", "aftBulkhead"],
    bottom: ["bottom"],
    wingPort: ["wingPort"],
    wingStarboard: ["wingStarboard"],
    cargo: ["bottom", "wingPort", "wingStarboard", "deck", "fwdBulkhead", "aftBulkhead"],
    deck: ["deck"],
    fwdComp: ["fwdBulkhead"],
    aftComp: ["aftBulkhead"]
  };

  const CARGO_MEMBER_IDS = {
    innerBottom: true,
    sideInnerHull: true,
    deckPlate: true,
    endBulkheads: true,
    floors: true,
    deepFloors: true,
    girders: true,
    bottomLongs: true,
    innerBottomLongs: true,
    innerHullLongs: true,
    deckLongs: true,
    deckFrames: true,
    deepBeams: true,
    deckGirders: true
  };

  const savedProject = CargoProjectStore.load();
  const projectNameField = document.getElementById("projectName");
  if (projectNameField) projectNameField.value = savedProject.projectName;
  const state = CargoModel.clone(savedProject.geometry || CargoModel.DEFAULTS);
  state.deckMembers = "above";
  const canvas = document.getElementById("view");
  let viewer;
  try {
    viewer = new CargoViewer(canvas);
  } catch (err) {
    viewer = {
      visibility: { outer: true, inner: true, structure: true, grid: true, volumes: false, region: "all" },
      setModel: function () {},
      applyVisibility: function () {},
      resize: function () {}
    };
  }
  let currentFilter = savedProject.view && savedProject.view.filter ? savedProject.view.filter : "all";

  function fmt(n, d) {
    return Number(n).toLocaleString("en-US", { maximumFractionDigits: d == null ? 2 : d });
  }

  function fmtMm(n, d) {
    return Number(n).toLocaleString("en-US", { maximumFractionDigits: d == null ? 0 : d, useGrouping: false });
  }

  function memberVisible(def, filter) {
    if (!filter || filter === "all") return true;
    if (filter === "cargo") return !!CARGO_MEMBER_IDS[def.id];
    if ((filter === "wingPort" || filter === "wingStarboard") && def.id === "endBulkheads") return false;
    if (filter === "wingPort" || filter === "wingStarboard") return def.group === "side";
    if (filter === "bottom") return def.group === "bottom";
    if (filter === "deck") return def.group === "deck";
    if (filter === "fwdComp") return def.group === "fwdBulkhead";
    if (filter === "aftComp") return def.group === "aftBulkhead";
    return (FILTER_GROUPS[filter] || []).indexOf(def.group) >= 0;
  }

  function renderFieldList(hostId, fields) {
    const host = document.getElementById(hostId);
    host.innerHTML = "";
    fields.forEach(function (field) {
      const label = document.createElement("label");
      label.textContent = field.label;
      const input = document.createElement("input");
      input.type = "number";
      input.step = field.step;
      input.min = "0";
      input.value = state[field.id];
      input.dataset.main = field.id;
      input.addEventListener("input", function () {
        state[field.id] = Number(input.value);
        rebuild();
      });
      label.appendChild(input);
      host.appendChild(label);
    });
  }

  function renderMain() {
    renderFieldList("mainFields", MAIN_FIELDS);
    renderFieldList("compartmentFields", COMPARTMENT_FIELDS);
    renderFieldList("spacingFields", SPACING_FIELDS);
  }

  function addNumberField(grid, def, field, labelText, step, locked) {
    const label = document.createElement("label");
    label.textContent = labelText;
    const input = document.createElement("input");
    input.type = "number";
    input.step = step;
    input.min = field === "every" ? "1" : "0";
    input.value = state.members[def.id][field];
    input.dataset.member = def.id;
    input.dataset.field = field;
    if (locked) {
      input.disabled = true;
      input.dataset.mirror = "starboard";
    } else {
      input.addEventListener("input", function () {
        const value = Number(input.value);
        state.members[def.id][field] = field === "every" ? Math.max(1, Math.floor(value || 1)) : value;
        rebuild();
      });
    }
    label.appendChild(input);
    grid.appendChild(label);
  }

  function addReadonly(grid, id, field, labelText, locked) {
    const label = document.createElement("label");
    label.textContent = labelText;
    const out = document.createElement("output");
    out.className = "readonly";
    out.dataset.derived = id;
    out.dataset.field = field;
    if (locked) out.dataset.mirror = "starboard";
    out.textContent = "—";
    label.appendChild(out);
    grid.appendChild(label);
  }

  function renderMemberBox(def, locked) {
    const m = state.members[def.id];
    const box = document.createElement("div");
    box.className = "member" + (locked ? " locked" : "");
    box.dataset.memberBox = def.id;
    if (locked) box.dataset.side = "starboard";
    const head = document.createElement("header");
    const title = document.createElement("strong");
    title.textContent = def.label;
    const check = document.createElement("label");
    check.className = "check";
    const cb = document.createElement("input");
    cb.type = "checkbox";
    cb.checked = m.present;
    cb.dataset.member = def.id;
    cb.dataset.field = "present";
    if (locked) {
      cb.disabled = true;
      cb.dataset.mirror = "starboard";
    } else {
      cb.addEventListener("change", function () {
        m.present = cb.checked;
        rebuild();
      });
    }
    check.appendChild(cb);
    check.appendChild(document.createTextNode("Present"));
    head.appendChild(title);
    head.appendChild(check);
    box.appendChild(head);

    const grid = document.createElement("div");
    grid.className = "grid-2";

    function addCountField() {
      const countLabel = document.createElement("label");
      countLabel.textContent = "Calculated count";
      const countOut = document.createElement("output");
      countOut.className = "readonly";
      countOut.dataset.count = def.id;
      if (locked) countOut.dataset.mirror = "starboard";
      countOut.textContent = "—";
      countLabel.appendChild(countOut);
      grid.appendChild(countLabel);
    }

    if (def.kind === "plate") {
      addNumberField(grid, def, "thickness", "Thickness (mm)", "0.1", locked);
      addReadonly(grid, def.id, "span", def.id === "sideInnerHull" || def.id === "sideShell" ? "Height (mm)" : "Span (mm)", locked);
      addReadonly(grid, def.id, "length", "Length (mm)", locked);
      addCountField();
    } else if (def.role === "deep") {
      addNumberField(grid, def, "every", "Every N ordinary stations", "1", locked);
      addNumberField(grid, def, "thickness", "Thickness (mm)", "0.1", locked);
      if (def.heightMode === "scantling") addNumberField(grid, def, "height", "Web height (mm)", "1", locked);
      addReadonly(grid, def.id, "spacing", "Calculated spacing (mm)", locked);
      addReadonly(grid, def.id, "span", def.id === "wingStringers" ? "Width (mm)" : "Span (mm)", locked);
      if (def.heightMode === "db") addReadonly(grid, def.id, "height", "Height (mm)", locked);
      if (def.heightMode === "wing") addReadonly(grid, def.id, "height", "Wing width (mm)", locked);
      addCountField();
    } else {
      addNumberField(grid, def, "thickness", "Thickness (mm)", "0.1", locked);
      if (def.heightMode === "scantling") addNumberField(grid, def, "height", "Web height (mm)", "1", locked);
      addReadonly(grid, def.id, "span", def.bulkhead && def.kind === "longitudinal" ? "Height (mm)" : "Span (mm)", locked);
      addCountField();
    }
    box.appendChild(grid);
    return box;
  }

  function renderMembers() {
    const host = document.getElementById("memberFields");
    host.innerHTML = "";
    GROUPS.forEach(function (group) {
      const section = document.createElement("section");
      section.className = "member-group group-" + (group.sourceGroup || group.id);
      section.dataset.group = group.id;
      const heading = document.createElement("h3");
      heading.textContent = group.title;
      section.appendChild(heading);
      if (group.locked) {
        const note = document.createElement("p");
        note.className = "hint";
        note.textContent = "The starboard wing tank matches the port wing tank. Values are read-only and follow the port inputs.";
        section.appendChild(note);
      }
      if (group.id === "deck") {
        const deckWrap = document.createElement("div");
        deckWrap.className = "stack-fields";
        const deckLabel = document.createElement("label");
        deckLabel.textContent = "Deck member position";
        const deckSelect = document.createElement("select");
        deckSelect.id = "deckMembersPanel";
        deckSelect.innerHTML = '<option value="above">Above the deck</option>';
        deckSelect.value = "above";
        deckSelect.addEventListener("change", function (event) {
          setDeckMembers(event.target.value);
        });
        deckLabel.appendChild(deckSelect);
        deckWrap.appendChild(deckLabel);
        section.appendChild(deckWrap);
      }
      if (group.id === "fwdBulkhead" || group.id === "aftBulkhead") {
        const note = document.createElement("p");
        note.className = "hint";
        note.textContent = group.id === "fwdBulkhead"
          ? "The forward bulkhead closes the forward end of the cargo tank. Members are not on the cargo side; they are on the forward-compartment side. Longitudinal members run in the height direction."
          : "The aft bulkhead closes the aft end of the cargo tank. Members are not on the cargo side; they are on the aft-compartment side. Longitudinal members run in the height direction.";
        section.appendChild(note);
      }

      const sourceGroup = group.sourceGroup || group.id;
      CargoModel.MEMBER_DEFS.filter(function (def) { return def.group === sourceGroup; }).forEach(function (def) {
        section.appendChild(renderMemberBox(def, !!group.locked));
      });
      host.appendChild(section);
    });
    applyMemberFilter(currentFilter);
  }

  function applyMemberFilter(filter) {
    currentFilter = filter || "all";
    const groups = FILTER_GROUPS[currentFilter] || FILTER_GROUPS.all;
    document.querySelectorAll(".member-group").forEach(function (section) {
      const showGroup = groups.indexOf(section.dataset.group) >= 0;
      section.classList.toggle("hidden", !showGroup);
      section.querySelectorAll("[data-member-box]").forEach(function (box) {
        const def = CargoModel.MEMBER_DEFS.find(function (item) { return item.id === box.dataset.memberBox; });
        box.classList.toggle("hidden", !showGroup || !memberVisible(def, currentFilter));
      });
    });
  }

  function renderAssumptions() {
    const list = document.getElementById("assumptions");
    list.innerHTML = ASSUMPTIONS.map(function (text) { return "<li>" + text + "</li>"; }).join("");
  }

  function table(el, headers, rows) {
    el.innerHTML = "<thead><tr>" + headers.map(function (h) { return "<th>" + h + "</th>"; }).join("") + "</tr></thead><tbody>" +
      rows.map(function (row) { return "<tr>" + row.map(function (cell) { return "<td>" + cell + "</td>"; }).join("") + "</tr>"; }).join("") +
      "</tbody>";
  }

  function setDerived(id, field, value) {
    document.querySelectorAll('[data-derived="' + id + '"][data-field="' + field + '"]').forEach(function (out) {
      out.textContent = value;
    });
  }

  function setDeckMembers(value) {
    state.deckMembers = "above";
    const top = document.getElementById("deckMembers");
    const panel = document.getElementById("deckMembersPanel");
    if (top) top.value = state.deckMembers;
    if (panel) panel.value = state.deckMembers;
    rebuild();
  }

  function syncStarboardMirrors() {
    document.querySelectorAll("[data-mirror='starboard']").forEach(function (el) {
      const id = el.dataset.member || el.dataset.derived || el.dataset.count;
      if (!id || !state.members[id]) return;
      if (el.dataset.field === "present") el.checked = !!state.members[id].present;
      else if (el.dataset.field && el.tagName === "INPUT") el.value = state.members[id][el.dataset.field];
    });
  }

  function rebuild() {
    const model = CargoModel.build(state);
    viewer.setModel(model);
    window.cargoModelData = model.heatLossReady;
    window.cargoModelFull = model;
    saveProject();

    const warn = document.getElementById("warnings");
    if (model.warnings.length) {
      warn.classList.remove("hidden");
      warn.textContent = model.warnings.join(" ");
    } else {
      warn.classList.add("hidden");
      warn.textContent = "";
    }

    const env = model.envelope;
    document.getElementById("summary").innerHTML = [
      ["Cargo breadth", fmt(env.cargoBreadth) + " m"],
      ["Cargo height", fmt(env.cargoHeight) + " m"],
      ["Cargo volume", fmt(model.volumes.cargo_m3, 1) + " m³"],
      ["Port wing tank", fmt(model.volumes.wingPort_m3, 1) + " m³"],
      ["Starboard wing tank", fmt(model.volumes.wingStarboard_m3, 1) + " m³"],
      ["Double-bottom volume", fmt(model.volumes.doubleBottom_m3, 1) + " m³"],
      ["Aft compartment", fmt(model.volumes.aftCompartment_m3, 1) + " m³"],
      ["Forward compartment", fmt(model.volumes.fwdCompartment_m3, 1) + " m³"],
      ["Prism volume", fmt(model.volumes.prism_m3, 1) + " m³"]
    ].map(function (item) {
      return '<div class="stat"><span>' + item[0] + "</span><strong>" + item[1] + "</strong></div>";
    }).join("");

    table(
      document.getElementById("plateTable"),
      ["Member", "Present", "Count", "Thickness (mm)", "Height / span (mm)", "Area (m²)"],
      model.plates.filter(function (p) {
        const def = CargoModel.MEMBER_DEFS.find(function (item) { return item.id === p.id; });
        return (def && def.kind === "plate") || p.id === "aftCompartment" || p.id === "fwdCompartment";
      }).map(function (p) {
        return [p.label, p.present ? "Yes" : "No", p.count, fmtMm(p.thickness_m * 1000, 1), fmtMm(p.height_m * 1000, 0), fmt(p.area_m2, 1)];
      })
    );

    table(
      document.getElementById("memberTable"),
      ["Member", "Present", "Calculated count", "Placed", "Spacing / N", "Grid spacing (mm)", "Thickness (mm)", "Height (mm)", "Span (mm)"],
      model.members.filter(function (m) { return m.kind !== "plate"; }).map(function (m) {
        const spacingText = m.every ? ("every " + m.every) : fmt(m.spacing_mm, 0);
        return [m.label, m.present ? "Yes" : "No", m.count, m.placedCount, spacingText, fmtMm(m.fittedSpacing_m * 1000, 0), fmtMm(m.thickness_m * 1000, 1), fmtMm(m.height_m * 1000, 0), fmtMm(m.span_m * 1000, 0)];
      })
    );

    model.members.forEach(function (m) {
      document.querySelectorAll('[data-count="' + m.id + '"]').forEach(function (out) {
        out.textContent = String(m.present ? m.placedCount || m.count : 0);
      });
      setDerived(m.id, "span", m.present ? fmtMm(m.span_mm, 0) : "—");
      setDerived(m.id, "length", m.present ? fmtMm(m.lengthEach_m * 1000, 0) : "—");
      setDerived(m.id, "height", m.present ? fmtMm(m.height_mm, 0) : "—");
      setDerived(m.id, "spacing", m.spacing_mm ? fmtMm(m.spacing_mm, 0) : "—");
    });

    syncStarboardMirrors();
    document.getElementById("statusLine").textContent = model.solids.length + " parts · grid " + (model.grid && model.grid.lineCount ? model.grid.lineCount : 0);
    syncHideButton();
  }

  function syncHideButton() {
    const hidden = !document.getElementById("visOuter").checked;
    const label = hidden ? "Show outer shell" : "Hide outer shell";
    document.getElementById("btnHideOuter").textContent = label;
    document.getElementById("btnHideOuterView").textContent = label;
    document.getElementById("statusLine").textContent = hidden
      ? document.getElementById("statusLine").textContent.replace(/ · outer shell hidden$/, "") + " · outer shell hidden"
      : document.getElementById("statusLine").textContent.replace(/ · outer shell hidden$/, "");
  }

  function bindVisibility() {
    [["visOuter", "outer"], ["visInner", "inner"], ["visStructure", "structure"], ["visGrid", "grid"], ["visVolumes", "volumes"]].forEach(function (pair) {
      document.getElementById(pair[0]).addEventListener("change", function (event) {
        viewer.visibility[pair[1]] = event.target.checked;
        viewer.applyVisibility();
        syncHideButton();
      });
    });
    document.getElementById("viewFilter").value = currentFilter;
    viewer.visibility.region = currentFilter;
    document.getElementById("viewFilter").addEventListener("change", function (event) {
      viewer.visibility.region = event.target.value;
      viewer.applyVisibility();
      applyMemberFilter(event.target.value);
      saveProject();
    });
    [["visOuter", "outer"], ["visInner", "inner"], ["visStructure", "structure"], ["visGrid", "grid"], ["visVolumes", "volumes"]].forEach(function (pair) {
      document.getElementById(pair[0]).addEventListener("change", function () { saveProject(); });
    });
    document.getElementById("deckMembers").value = state.deckMembers;
    document.getElementById("deckMembers").addEventListener("change", function (event) {
      setDeckMembers(event.target.value);
    });
    function toggleOuter() {
      const cb = document.getElementById("visOuter");
      cb.checked = !cb.checked;
      cb.dispatchEvent(new Event("change"));
    }
    document.getElementById("btnHideOuter").addEventListener("click", toggleOuter);
    document.getElementById("btnHideOuterView").addEventListener("click", toggleOuter);
  }

  document.getElementById("btnReset").addEventListener("click", function () {
    const fresh = CargoModel.clone(CargoModel.DEFAULTS);
    Object.keys(fresh).forEach(function (key) { state[key] = fresh[key]; });
    document.getElementById("viewFilter").value = "all";
    document.getElementById("deckMembers").value = state.deckMembers;
    viewer.visibility.region = "all";
    currentFilter = "all";
    renderMain();
    renderMembers();
    rebuild();
  });

  document.getElementById("btnExport").addEventListener("click", function () {
    const blob = new Blob([JSON.stringify(window.cargoModelData, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "cargo-region-model.json";
    a.click();
    URL.revokeObjectURL(url);
  });

  function currentView() {
    return {
      filter: document.getElementById("viewFilter").value || "all",
      outer: document.getElementById("visOuter").checked,
      inner: document.getElementById("visInner").checked,
      structure: document.getElementById("visStructure").checked,
      grid: document.getElementById("visGrid").checked,
      volumes: document.getElementById("visVolumes").checked
    };
  }

  function saveProject() {
    const project = CargoProjectStore.load();
    const nameField = document.getElementById("projectName");
    if (nameField) project.projectName = nameField.value;
    project.geometry = CargoModel.clone(state);
    project.view = currentView();
    CargoProjectStore.save(project);
  }

  function applySavedProject(project) {
    const next = CargoModel.clone(project.geometry || CargoModel.DEFAULTS);
    Object.keys(state).forEach(function (key) { delete state[key]; });
    Object.keys(next).forEach(function (key) { state[key] = next[key]; });
    state.deckMembers = "above";
    const view = project.view || {};
    document.getElementById("viewFilter").value = view.filter || "all";
    currentFilter = document.getElementById("viewFilter").value;
    viewer.visibility.region = currentFilter;
    document.getElementById("visOuter").checked = view.outer !== false;
    document.getElementById("visInner").checked = view.inner !== false;
    document.getElementById("visStructure").checked = view.structure !== false;
    document.getElementById("visGrid").checked = view.grid !== false;
    document.getElementById("visVolumes").checked = !!view.volumes;
    viewer.visibility.outer = document.getElementById("visOuter").checked;
    viewer.visibility.inner = document.getElementById("visInner").checked;
    viewer.visibility.structure = document.getElementById("visStructure").checked;
    viewer.visibility.grid = document.getElementById("visGrid").checked;
    viewer.visibility.volumes = document.getElementById("visVolumes").checked;
    viewer.applyVisibility();
    document.getElementById("deckMembers").value = state.deckMembers;
    renderMain();
    renderMembers();
    rebuild();
  }

  window.cargoProjectFlush = saveProject;
  window.cargoProjectApply = applySavedProject;

  renderMain();
  renderMembers();
  renderAssumptions();
  bindVisibility();
  if (savedProject.view) {
    document.getElementById("visOuter").checked = savedProject.view.outer !== false;
    document.getElementById("visInner").checked = savedProject.view.inner !== false;
    document.getElementById("visStructure").checked = savedProject.view.structure !== false;
    document.getElementById("visGrid").checked = savedProject.view.grid !== false;
    document.getElementById("visVolumes").checked = !!savedProject.view.volumes;
    viewer.visibility.outer = document.getElementById("visOuter").checked;
    viewer.visibility.inner = document.getElementById("visInner").checked;
    viewer.visibility.structure = document.getElementById("visStructure").checked;
    viewer.visibility.grid = document.getElementById("visGrid").checked;
    viewer.visibility.volumes = document.getElementById("visVolumes").checked;
    viewer.visibility.region = currentFilter;
    viewer.applyVisibility();
    applyMemberFilter(currentFilter);
  }
  rebuild();
  viewer.resize();
})();
