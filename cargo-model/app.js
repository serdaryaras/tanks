(function () {
  "use strict";

  const ASSUMPTIONS = [
    "Bütün ölçüler geçicidir ve arayüzden değiştirilebilir.",
    "Kargo bölgesi prizmatiktir: güverte şiyeri ve baş formu yok sayılır.",
    "Yarı gemi kesiti merkez hattına göre aynalanır.",
    "Çift dip yüksekliği 1,100 m ve her iki yanda kanat tankı genişliği 0,800 m kullanıcı tarafından verilen geçici değerlerdir.",
    "Çizimdeki çift dip yüksekliği 1150 mm okunuyor; modelde istenen 1100 mm kullanıldı.",
    "Adi posta aralığı çizimlerden 680 mm olarak alındı.",
    "Derin postalar her dördüncü postada kabul edildi; aralık 4 × 680 = 2720 mm.",
    "Eleman adedi girilmez. Verilen aralık ilgili yüzeye sığan adedi belirler; elemanlar bu yüzeye eşit aralıkla yerleştirilir.",
    "Boyuna postalar L120x12 olarak okundu: yükseklik 120 mm, kalınlık 12 mm.",
    "Döşek ve boyuna kiriş yüksekliği çift dip yüksekliğini izler; kullanıcı bu yüksekliği ayrıca düzenleyebilir ve çift dip ile sınırlanır.",
    "Derin postalar, borda postaları ve ara güverteler kanat tankının güncel genişliğini tarar.",
    "Boyuna kiriş aralığı çizimde net okunamadı; geçici 1970 mm kullanıldı.",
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

  const state = CargoModel.clone(CargoModel.DEFAULTS);
  const canvas = document.getElementById("view");
  const viewer = new CargoViewer(canvas);

  function fmt(n, d) {
    return Number(n).toLocaleString("tr-TR", { maximumFractionDigits: d == null ? 2 : d });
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
        if (field.id === "dbHeight") {
          state.members.floors.height = Number(input.value);
          state.members.girders.height = Number(input.value);
          syncMemberInputs(["floors", "girders"]);
        }
        rebuild();
      });
      label.appendChild(input);
      host.appendChild(label);
    });
  }

  function syncMemberInputs(ids) {
    ids.forEach(function (id) {
      const input = document.querySelector('input[data-member="' + id + '"][data-field="height"]');
      if (input) input.value = state.members[id].height;
    });
  }

  function renderMembers() {
    const host = document.getElementById("memberFields");
    host.innerHTML = "";
    CargoModel.MEMBER_DEFS.forEach(function (def) {
      const m = state.members[def.id];
      const box = document.createElement("div");
      box.className = "member";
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
      [["spacing", "Aralık (m)", "0.001"], ["thickness", "Kalınlık (m)", "0.001"], ["height", "Yükseklik (m)", "0.001"]].forEach(function (item) {
        const label = document.createElement("label");
        label.textContent = item[1];
        const input = document.createElement("input");
        input.type = "number";
        input.step = item[2];
        input.min = "0";
        input.value = m[item[0]];
        input.dataset.member = def.id;
        input.dataset.field = item[0];
        input.addEventListener("input", function () {
          m[item[0]] = Number(input.value);
          rebuild();
        });
        label.appendChild(input);
        grid.appendChild(label);
      });
      const countLabel = document.createElement("label");
      countLabel.textContent = "Hesaplanan adet";
      const countOut = document.createElement("output");
      countOut.className = "readonly";
      countOut.dataset.count = def.id;
      countOut.textContent = "—";
      countLabel.appendChild(countOut);
      grid.appendChild(countLabel);
      box.appendChild(grid);
      host.appendChild(box);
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
      ["Eleman", "Var", "Adet", "Kalınlık (mm)", "Alan (m²)"],
      model.plates.filter(function (p) {
        const def = CargoModel.MEMBER_DEFS.find(function (item) { return item.id === p.id; });
        return def && def.kind === "plate";
      }).map(function (p) {
        return [p.label, p.present ? "Evet" : "Hayır", p.count, fmt(p.thickness_m * 1000, 1), fmt(p.area_m2, 1)];
      })
    );

    table(
      document.getElementById("memberTable"),
      ["Eleman", "Var", "Hesaplanan adet", "Yerleşen", "Aralık (mm)", "Eşit aralık (mm)", "Kalınlık (mm)", "Yükseklik (mm)", "Açıklık (m)"],
      model.members.filter(function (m) { return m.kind !== "plate"; }).map(function (m) {
        return [m.label, m.present ? "Evet" : "Hayır", m.count, m.placedCount, fmt(m.spacing_m * 1000, 0), fmt(m.fittedSpacing_m * 1000, 0), fmt(m.thickness_m * 1000, 1), fmt(m.height_m * 1000, 0), fmt(m.span_m, 2)];
      })
    );

    model.members.forEach(function (m) {
      const out = document.querySelector('[data-count="' + m.id + '"]');
      if (out) out.textContent = String(m.present ? m.count : 0);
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
