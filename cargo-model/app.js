(function () {
  "use strict";

  const ASSUMPTIONS = [
    "Bütün ölçüler geçicidir ve arayüzden değiştirilebilir.",
    "Ana boyutlar L, B, D, çift dip yüksekliği ve kanat tankı genişliği metre; yapı elemanı kalınlığı, gövde yüksekliği ve türetilmiş açıklıklar milimetredir.",
    "Kargo bölgesi prizmatiktir: güverte şiyeri ve baş formu yok sayılır.",
    "Yarı gemi kesiti merkez hattına göre aynalanır.",
    "Çift dip, kanat tanklarının altına da uzanır. Kanat tankları iç dipten güverteye kadardır.",
    "Kargo tankı altı yüzeyle kapanır: tank üstü, güverte, iskele iç cidar, sancak iç cidar, kıç uç ve baş uç. Bu yüzeylerde enine ve boyuna posta aralıklarından bir ızgara oluşur.",
    "Yapı elemanları bu ızgara üzerinde oturur. Kullanıcı yalnızca boyuna posta arası ve enine posta arası girer; her eleman için ayrı aralık istenmez.",
    "Kargo tankı içi yapı elemanı taşımaz. Dip elemanları çift dipte, borda elemanları kanat tankında, güverte elemanları güverte kaplamasının dışında durur.",
    "Baş ve kıç perde elemanları kargo tankının karşı yüzünde, ilgili baş veya kıç kompartman tarafındadır.",
    "Derin elemanlar uzunluk aralığı ile değil, her N adi istasyonda bir yerleştirilir. Varsayılan: derin posta, derin döşek ve derin kemere her 4 adi istasyonda bir.",
    "Derin elemanın bulunduğu istasyonda aynı ailedeki adi eleman yerleştirilmez.",
    "Eleman adedi girilmez. Izgara istasyonları adedi belirler; hesaplanan adet salt okunurdur.",
    "Dipteki enine posta ve borda enine postaları çoğu gemide yoktur; varsayılan olarak kapalıdır. Derin döşek ve derin posta yine ızgara istasyonlarını kullanır.",
    "Adi enine postalar varsa yalnızca gövde yüksekliği kadar uzanır. Derin döşekler çift dip yüksekliğini, derin postalar kanat tankı genişliğini tarar.",
    "Döşek yüksekliği ve tülani yüksekliği çift dip yüksekliğini izler; ayrıca yazılmaz. Ara güverte / stringer kanat tankı genişliğini tarar.",
    "Güverte yapısının açıklığı bölme genişliğini, iç cidar yüksekliği kargo yüksekliğini izler. Adi eleman gövde yüksekliği bir tarama ölçüsü olduğunda milimetre olarak girilir.",
    "Boyuna postalar L120x12 olarak okundu: yükseklik 120 mm, kalınlık 12 mm.",
    "İskele ve sancak kanat tankları aynıdır. İskele yapı girişleri sancağa uygulanır; sancak girişleri kilitlidir.",
    "Levha kalınlıkları, iç cidar ve güverte eleman yükseklikleri net okunamadığı için geçici değerlerdir.",
    "Sintine yarıçapı, braketler, menholler ve stifner alınları modellenmez.",
    "Güverte tek cidarlıdır. Güverte boyuna postaları, enine postaları, derin kemereler ve güverte kirişleri kargo hacmine girmemesi için güverte kaplamasının üstündedir.",
    "Uç perdeler prizmayı kapatmak için eklendi; çizimlerde kargo boyu ayrıca verilmediği için boy L kullanıldı.",
    "Boyuna posta arası ve enine posta arası varsayılanı 600 mm’dir.",
    "Baş kompartman kargo tankının başında, kıç kompartman kıçındadır. Boyları çizimde verilmediği için geçici varsayılan 6,00 m’dir ve arayüzden değiştirilir.",
    "Baş perde kargo tankının başını kapatır ve baş kompartmana açılır. Kıç perde kargo tankının kıçını kapatır ve kıç kompartmana açılır.",
    "Perde üzerinde boyuna eleman yükseklik yönünde uzanır. Perde ızgarası boyuna posta arası ile kurulur. Perde elemanları kompartman tarafındadır."
  ];

  const MAIN_FIELDS = [
    { id: "L", label: "Boy L (m)", step: "0.01" },
    { id: "B", label: "Genişlik B (m)", step: "0.01" },
    { id: "D", label: "Yükseklik D (m)", step: "0.01" },
    { id: "dbHeight", label: "Çift dip yüksekliği (m)", step: "0.001" },
    { id: "wingWidth", label: "Kanat tankı genişliği (m)", step: "0.001" }
  ];

  const COMPARTMENT_FIELDS = [
    { id: "aftLength", label: "Kıç kompartman boyu (m)", step: "0.01" },
    { id: "fwdLength", label: "Baş kompartman boyu (m)", step: "0.01" }
  ];

  const SPACING_FIELDS = [
    { id: "longSpacing", label: "Boyuna posta arası (mm)", step: "1" },
    { id: "transSpacing", label: "Enine posta arası (mm)", step: "1" }
  ];

  const GROUPS = [
    { id: "bottom", title: "Dip yapısı" },
    { id: "wingPort", title: "İskele kanat tankı", sourceGroup: "side" },
    { id: "wingStarboard", title: "Sancak kanat tankı", sourceGroup: "side", locked: true },
    { id: "deck", title: "Güverte" },
    { id: "fwdBulkhead", title: "Baş perde" },
    { id: "aftBulkhead", title: "Kıç perde" }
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

  const state = CargoModel.clone(CargoModel.DEFAULTS);
  try {
    const saved = JSON.parse(localStorage.getItem("cargoModelState") || "null");
    if (saved && typeof saved === "object") {
      Object.keys(saved).forEach(function (key) { state[key] = saved[key]; });
      state.deckMembers = "above";
    }
  } catch (err) { /* kayıt yoksa varsayılan geometri kullanılır */ }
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
    check.appendChild(document.createTextNode("Var"));
    head.appendChild(title);
    head.appendChild(check);
    box.appendChild(head);

    const grid = document.createElement("div");
    grid.className = "grid-2";

    function addCountField() {
      const countLabel = document.createElement("label");
      countLabel.textContent = "Hesaplanan adet";
      const countOut = document.createElement("output");
      countOut.className = "readonly";
      countOut.dataset.count = def.id;
      if (locked) countOut.dataset.mirror = "starboard";
      countOut.textContent = "—";
      countLabel.appendChild(countOut);
      grid.appendChild(countLabel);
    }

    if (def.kind === "plate") {
      addNumberField(grid, def, "thickness", "Kalınlık (mm)", "0.1", locked);
      addReadonly(grid, def.id, "span", def.id === "sideInnerHull" || def.id === "sideShell" ? "Yükseklik (mm)" : "Açıklık (mm)", locked);
      addReadonly(grid, def.id, "length", "Boy (mm)", locked);
      addCountField();
    } else if (def.role === "deep") {
      addNumberField(grid, def, "every", "Her N adi istasyon", "1", locked);
      addNumberField(grid, def, "thickness", "Kalınlık (mm)", "0.1", locked);
      if (def.heightMode === "scantling") addNumberField(grid, def, "height", "Gövde yüksekliği (mm)", "1", locked);
      addReadonly(grid, def.id, "spacing", "Hesaplanan aralık (mm)", locked);
      addReadonly(grid, def.id, "span", def.id === "wingStringers" ? "Genişlik (mm)" : "Açıklık (mm)", locked);
      if (def.heightMode === "db") addReadonly(grid, def.id, "height", "Yükseklik (mm)", locked);
      if (def.heightMode === "wing") addReadonly(grid, def.id, "height", "Kanat genişliği (mm)", locked);
      addCountField();
    } else {
      addNumberField(grid, def, "thickness", "Kalınlık (mm)", "0.1", locked);
      if (def.heightMode === "scantling") addNumberField(grid, def, "height", "Gövde yüksekliği (mm)", "1", locked);
      addReadonly(grid, def.id, "span", def.bulkhead && def.kind === "longitudinal" ? "Yükseklik (mm)" : "Açıklık (mm)", locked);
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
        note.textContent = "Sancak kanat tankı iskele ile aynıdır. Değerler salt okunurdur ve iskele girişlerini izler.";
        section.appendChild(note);
      }
      if (group.id === "deck") {
        const deckWrap = document.createElement("div");
        deckWrap.className = "stack-fields";
        const deckLabel = document.createElement("label");
        deckLabel.textContent = "Güverte elemanları konumu";
        const deckSelect = document.createElement("select");
        deckSelect.id = "deckMembersPanel";
        deckSelect.innerHTML = '<option value="above">Güvertenin üstünde</option>';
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
          ? "Baş perde kargo tankının başını kapatır. Elemanlar kargo tarafında değil, baş kompartman tarafındadır. Boyuna elemanlar yükseklik yönünde uzanır."
          : "Kıç perde kargo tankının kıçını kapatır. Elemanlar kargo tarafında değil, kıç kompartman tarafındadır. Boyuna elemanlar yükseklik yönünde uzanır.";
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
    try { localStorage.setItem("cargoModelState", JSON.stringify(state)); } catch (err) { /* tarayıcı deposu yoksa hesap sayfası varsayılanı kullanır */ }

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
      ["İskele kanat tankı", fmt(model.volumes.wingPort_m3, 1) + " m³"],
      ["Sancak kanat tankı", fmt(model.volumes.wingStarboard_m3, 1) + " m³"],
      ["Çift dip hacmi", fmt(model.volumes.doubleBottom_m3, 1) + " m³"],
      ["Kıç kompartman", fmt(model.volumes.aftCompartment_m3, 1) + " m³"],
      ["Baş kompartman", fmt(model.volumes.fwdCompartment_m3, 1) + " m³"],
      ["Prizma hacmi", fmt(model.volumes.prism_m3, 1) + " m³"]
    ].map(function (item) {
      return '<div class="stat"><span>' + item[0] + "</span><strong>" + item[1] + "</strong></div>";
    }).join("");

    table(
      document.getElementById("plateTable"),
      ["Eleman", "Var", "Adet", "Kalınlık (mm)", "Yükseklik / açıklık (mm)", "Alan (m²)"],
      model.plates.filter(function (p) {
        const def = CargoModel.MEMBER_DEFS.find(function (item) { return item.id === p.id; });
        return (def && def.kind === "plate") || p.id === "aftCompartment" || p.id === "fwdCompartment";
      }).map(function (p) {
        return [p.label, p.present ? "Evet" : "Hayır", p.count, fmtMm(p.thickness_m * 1000, 1), fmtMm(p.height_m * 1000, 0), fmt(p.area_m2, 1)];
      })
    );

    table(
      document.getElementById("memberTable"),
      ["Eleman", "Var", "Hesaplanan adet", "Yerleşen", "Aralık / N", "Izgara aralığı (mm)", "Kalınlık (mm)", "Yükseklik (mm)", "Açıklık (mm)"],
      model.members.filter(function (m) { return m.kind !== "plate"; }).map(function (m) {
        const spacingText = m.every ? ("her " + m.every) : fmt(m.spacing_mm, 0);
        return [m.label, m.present ? "Evet" : "Hayır", m.count, m.placedCount, spacingText, fmtMm(m.fittedSpacing_m * 1000, 0), fmtMm(m.thickness_m * 1000, 1), fmtMm(m.height_m * 1000, 0), fmtMm(m.span_m * 1000, 0)];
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
    document.getElementById("statusLine").textContent = model.solids.length + " parça · ızgara " + (model.grid && model.grid.lineCount ? model.grid.lineCount : 0);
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
    [["visOuter", "outer"], ["visInner", "inner"], ["visStructure", "structure"], ["visGrid", "grid"], ["visVolumes", "volumes"]].forEach(function (pair) {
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
