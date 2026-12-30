(function () {
  "use strict";

  const ASSUMPTIONS = [
    "Bütün ölçüler geçicidir ve arayüzden değiştirilebilir.",
    "Ana boyutlar L, B, D ve tank ölçüleri metre; yapı elemanı aralığı, kalınlığı, gövde yüksekliği ve türetilmiş açıklıklar milimetredir.",
    "Kargo bölgesi prizmatiktir: güverte şiyeri ve baş formu yok sayılır.",
    "Yarı gemi kesiti merkez hattına göre aynalanır.",
    "Çift dip yüksekliği 1,100 m ve her iki yanda kanat tankı genişliği 0,800 m kullanıcı tarafından verilen geçici değerlerdir.",
    "Çizimdeki çift dip yüksekliği 1150 mm okunuyor; modelde istenen 1100 mm kullanıldı.",
    "Adi posta aralığı çizimlerden 680 mm olarak alındı.",
    "Derin elemanlar uzunluk aralığı ile değil, her N adi elemanda bir yerleştirilir. Varsayılan: derin posta, derin döşek ve derin kemere her 4 adi elemanda bir.",
    "Derin elemanın bulunduğu istasyonda aynı ailedeki adi eleman yerleştirilmez.",
    "Eleman adedi girilmez. Adi aralık istasyonları belirler; hesaplanan adet salt okunurdur.",
    "Boyuna postalar L120x12 olarak okundu: yükseklik 120 mm, kalınlık 12 mm.",
    "Döşek yüksekliği ve boyuna kiriş yüksekliği çift dip yüksekliğini izler; ayrıca yazılmaz.",
    "Derin postalar, borda postaları ve ara güverte / stringer kanat tankının güncel genişliğini tarar.",
    "İç cidar yüksekliği kargo yüksekliğini izler. Güverte kemereleri ilgili bölme genişliğini tarar.",
    "Levha kalınlıkları, iç cidar ve güverte eleman yükseklikleri net okunamadığı için geçici değerlerdir.",
    "Sintine yarıçapı, braketler, menholler ve stifner alınları modellenmez.",
    "Kanat ve kargo bölmelerindeki döşek, posta ve kemereler kendi bölme genişliğini tarar.",
    "Güverte tek cidarlıdır. Güverte boyuna postaları, enine postaları, derin kemereler ve güverte kirişleri varsayılan olarak güverte kaplamasının altındadır.",
    "Uç perdeler prizmayı kapatmak için eklendi; çizimlerde kargo boyu ayrıca verilmediği için boy L kullanıldı."
  ];

  const MAIN_FIELDS = [
    { id: "L", label: "Boy L (m)", step: "0.01" },
    { id: "B", label: "Genişlik B (m)", step: "0.01" },
    { id: "D", label: "Derinlik D (m)", step: "0.01" },
    { id: "dbHeight", label: "Çift dip yüksekliği (m)", step: "0.001" },
    { id: "wingWidth", label: "Kanat tankı genişliği (m)", step: "0.001" }
  ];

  const GROUPS = [
    { id: "bottom", title: "Dip yapısı" },
    { id: "side", title: "Borda ve kanat tankı" },
    { id: "deck", title: "Güverte" }
  ];

  const FILTER_GROUPS = {
    all: ["bottom", "side", "deck"],
    bottom: ["bottom"],
    wingPort: ["side"],
    wingStarboard: ["side"],
    cargo: ["bottom", "side", "deck"],
    deck: ["deck"]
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

  const state = CargoModel.clone(CargoModel.DEFAULTS);
  const canvas = document.getElementById("view");
  const viewer = new CargoViewer(canvas);
  let currentFilter = "all";

  function fmt(n, d) {
    return Number(n).toLocaleString("tr-TR", { maximumFractionDigits: d == null ? 2 : d });
  }

  function fmtMm(n, d) {
    return Number(n).toLocaleString("tr-TR", { maximumFractionDigits: d == null ? 0 : d, useGrouping: false });
  }

  function memberVisible(def, filter) {
    if (!filter || filter === "all") return true;
    if (filter === "cargo") return !!CARGO_MEMBER_IDS[def.id];
    if ((filter === "wingPort" || filter === "wingStarboard") && def.id === "endBulkheads") return false;
    return (FILTER_GROUPS[filter] || []).indexOf(def.group) >= 0;
  }

  function renderMain() {
    const host = document.getElementById("mainFields");
    host.innerHTML = "";
    MAIN_FIELDS.forEach(function (field) {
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

  function addNumberField(grid, def, field, labelText, step) {
    const label = document.createElement("label");
    label.textContent = labelText;
    const input = document.createElement("input");
    input.type = "number";
    input.step = step;
    input.min = field === "every" ? "1" : "0";
    input.value = state.members[def.id][field];
    input.dataset.member = def.id;
    input.dataset.field = field;
    input.addEventListener("input", function () {
      const value = Number(input.value);
      state.members[def.id][field] = field === "every" ? Math.max(1, Math.floor(value || 1)) : value;
      rebuild();
    });
    label.appendChild(input);
    grid.appendChild(label);
  }

  function addReadonly(grid, id, field, labelText) {
    const label = document.createElement("label");
    label.textContent = labelText;
    const out = document.createElement("output");
    out.className = "readonly";
    out.dataset.derived = id;
    out.dataset.field = field;
    out.textContent = "—";
    label.appendChild(out);
    grid.appendChild(label);
  }

  function renderMembers() {
    const host = document.getElementById("memberFields");
    host.innerHTML = "";
    GROUPS.forEach(function (group) {
      const section = document.createElement("section");
      section.className = "member-group group-" + group.id;
      section.dataset.group = group.id;
      const heading = document.createElement("h3");
      heading.textContent = group.title;
      section.appendChild(heading);

      CargoModel.MEMBER_DEFS.filter(function (def) { return def.group === group.id; }).forEach(function (def) {
        const m = state.members[def.id];
        const box = document.createElement("div");
        box.className = "member";
        box.dataset.memberBox = def.id;
        const head = document.createElement("header");
        const title = document.createElement("strong");
        title.textContent = def.label;
        const check = document.createElement("label");
        check.className = "check";
        const cb = document.createElement("input");
        cb.type = "checkbox";
        cb.checked = m.present;
        cb.addEventListener("change", function () {
          m.present = cb.checked;
          rebuild();
        });
        check.appendChild(cb);
        check.appendChild(document.createTextNode("Var"));
        head.appendChild(title);
        head.appendChild(check);
        box.appendChild(head);

        const grid = document.createElement("div");
        grid.className = "grid-2";

        if (def.kind === "plate") {
          addNumberField(grid, def, "thickness", "Kalınlık (mm)", "0.1");
          addReadonly(grid, def.id, "span", def.id === "sideInnerHull" || def.id === "sideShell" ? "Yükseklik (mm)" : "Açıklık (mm)");
          addReadonly(grid, def.id, "length", "Boy (mm)");
        } else if (def.role === "deep") {
          addNumberField(grid, def, "every", "Her N adi eleman", "1");
          addNumberField(grid, def, "thickness", "Kalınlık (mm)", "0.1");
          if (m.height != null) addNumberField(grid, def, "height", "Gövde yüksekliği (mm)", "1");
          addReadonly(grid, def.id, "spacing", "Hesaplanan aralık (mm)");
          addReadonly(grid, def.id, "span", def.id === "wingStringers" ? "Genişlik (mm)" : "Açıklık (mm)");
          if (def.id === "deepFloors" || def.id === "girders" || def.id === "wingStringers") {
            addReadonly(grid, def.id, "height", def.id === "wingStringers" ? "Kanat genişliği (mm)" : "Yükseklik (mm)");
          }
        } else {
          addNumberField(grid, def, "spacing", "Aralık (mm)", "1");
          addNumberField(grid, def, "thickness", "Kalınlık (mm)", "0.1");
          if (m.height != null) addNumberField(grid, def, "height", "Gövde yüksekliği (mm)", "1");
          addReadonly(grid, def.id, "span", "Açıklık (mm)");
          if (def.id === "floors") addReadonly(grid, def.id, "height", "Yükseklik (mm)");
        }

        const countLabel = document.createElement("label");
        countLabel.textContent = "Hesaplanan adet";
        const countOut = document.createElement("output");
        countOut.className = "readonly";
        countOut.dataset.count = def.id;
        countOut.textContent = "—";
        countLabel.appendChild(countOut);
        grid.appendChild(countLabel);
        box.appendChild(grid);
        section.appendChild(box);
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
    const out = document.querySelector('[data-derived="' + id + '"][data-field="' + field + '"]');
    if (out) out.textContent = value;
  }

  function rebuild() {
    const model = CargoModel.build(state);
    viewer.setModel(model);
    window.cargoModelData = model.heatLossReady;
    window.cargoModelFull = model;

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
      ["Kargo eni", fmt(env.cargoBreadth) + " m"],
      ["Kargo yüksekliği", fmt(env.cargoHeight) + " m"],
      ["Kargo hacmi", fmt(model.volumes.cargo_m3, 1) + " m³"],
      ["Kanat tankları", fmt(model.volumes.wingPort_m3 + model.volumes.wingStarboard_m3, 1) + " m³"],
      ["Çift dip hacmi", fmt(model.volumes.doubleBottom_m3, 1) + " m³"],
      ["Prizma hacmi", fmt(model.volumes.prism_m3, 1) + " m³"]
    ].map(function (item) {
      return '<div class="stat"><span>' + item[0] + "</span><strong>" + item[1] + "</strong></div>";
    }).join("");

    table(
      document.getElementById("plateTable"),
      ["Eleman", "Var", "Adet", "Kalınlık (mm)", "Yükseklik / açıklık (mm)", "Alan (m²)"],
      model.plates.filter(function (p) {
        const def = CargoModel.MEMBER_DEFS.find(function (item) { return item.id === p.id; });
        return def && def.kind === "plate";
      }).map(function (p) {
        return [p.label, p.present ? "Evet" : "Hayır", p.count, fmtMm(p.thickness_m * 1000, 1), fmtMm(p.height_m * 1000, 0), fmt(p.area_m2, 1)];
      })
    );

    table(
      document.getElementById("memberTable"),
      ["Eleman", "Var", "Hesaplanan adet", "Yerleşen", "Aralık / N", "Eşit aralık (mm)", "Kalınlık (mm)", "Yükseklik (mm)", "Açıklık (mm)"],
      model.members.filter(function (m) { return m.kind !== "plate"; }).map(function (m) {
        const spacingText = m.every ? ("her " + m.every) : fmt(m.spacing_mm, 0);
        return [m.label, m.present ? "Evet" : "Hayır", m.count, m.placedCount, spacingText, fmtMm(m.fittedSpacing_m * 1000, 0), fmtMm(m.thickness_m * 1000, 1), fmtMm(m.height_m * 1000, 0), fmtMm(m.span_m * 1000, 0)];
      })
    );

    model.members.forEach(function (m) {
      const out = document.querySelector('[data-count="' + m.id + '"]');
      if (out) out.textContent = String(m.present ? m.count : 0);
      setDerived(m.id, "span", m.present ? fmtMm(m.span_mm, 0) : "—");
      setDerived(m.id, "length", m.present ? fmtMm(m.lengthEach_m * 1000, 0) : "—");
      setDerived(m.id, "height", m.present ? fmtMm(m.height_mm, 0) : "—");
      setDerived(m.id, "spacing", m.present ? fmtMm(m.spacing_mm, 0) : "—");
    });

    document.getElementById("statusLine").textContent = model.solids.length + " parça";
    syncHideButton();
  }

  function syncHideButton() {
    const hidden = !document.getElementById("visOuter").checked;
    const label = hidden ? "Dış kaplamayı göster" : "Dış kaplamayı gizle";
    document.getElementById("btnHideOuter").textContent = label;
    document.getElementById("btnHideOuterView").textContent = label;
    document.getElementById("statusLine").textContent = hidden
      ? document.getElementById("statusLine").textContent.replace(/ · dış kaplama gizli$/, "") + " · dış kaplama gizli"
      : document.getElementById("statusLine").textContent.replace(/ · dış kaplama gizli$/, "");
  }

  function bindVisibility() {
    [["visOuter", "outer"], ["visInner", "inner"], ["visStructure", "structure"], ["visVolumes", "volumes"]].forEach(function (pair) {
      document.getElementById(pair[0]).addEventListener("change", function (event) {
        viewer.visibility[pair[1]] = event.target.checked;
        viewer.applyVisibility();
        syncHideButton();
      });
    });
    document.getElementById("viewFilter").addEventListener("change", function (event) {
      viewer.visibility.region = event.target.value;
      viewer.applyVisibility();
      applyMemberFilter(event.target.value);
    });
    document.getElementById("deckMembers").value = state.deckMembers;
    document.getElementById("deckMembers").addEventListener("change", function (event) {
      state.deckMembers = event.target.value === "above" ? "above" : "below";
      rebuild();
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
    a.download = "kargo-bolgesi-model.json";
    a.click();
    URL.revokeObjectURL(url);
  });

  renderMain();
  renderMembers();
  renderAssumptions();
  bindVisibility();
  rebuild();
  viewer.resize();
})();
