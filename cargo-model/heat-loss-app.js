(function () {
  "use strict";

  const cargoSelect = document.getElementById("cargoId");
  HeatLossCargoes.CARGOS.forEach(function (cargo) {
    const option = document.createElement("option");
    option.value = cargo.id;
    option.textContent = cargo.label;
    cargoSelect.appendChild(option);
  });
  cargoSelect.value = "crude-oil";

  function fmt(n, d) {
    if (!Number.isFinite(n)) return "—";
    return Number(n).toLocaleString("en-US", { maximumFractionDigits: d == null ? 2 : d });
  }

  function readNumber(id) {
    const raw = document.getElementById(id).value;
    if (raw === "" || raw == null) return NaN;
    return Number(raw);
  }

  function geometryState() {
    const state = CargoModel.clone(CargoModel.DEFAULTS);
    try {
      const saved = JSON.parse(localStorage.getItem("cargoModelState") || "null");
      if (saved && typeof saved === "object") {
        Object.keys(saved).forEach(function (key) { state[key] = saved[key]; });
      }
    } catch (err) { /* use default geometry when nothing is stored */ }
    state.deckMembers = "above";
    return state;
  }

  function setCargoTemperature() {
    const cargo = HeatLossCargoes.cargoById(cargoSelect.value);
    const field = document.getElementById("tCargo");
    if (cargo && (field.value === "" || field.dataset.auto === "1")) {
      field.value = cargo.voyage;
      field.dataset.auto = "1";
    }
  }

  function renderGeometry(model) {
    const env = model.envelope;
    document.getElementById("geomSummary").innerHTML = [
      ["Length", fmt(env.L, 2) + " m"],
      ["Breadth", fmt(env.B, 2) + " m"],
      ["Depth", fmt(env.D, 2) + " m"],
      ["Double bottom", fmt(env.dbHeight, 2) + " m"],
      ["Wing tank", fmt(env.wingWidth, 2) + " m"],
      ["Cargo height", fmt(env.cargoHeight, 2) + " m"]
    ].map(function (row) {
      return '<div class="stat"><span>' + row[0] + "</span><strong>" + row[1] + "</strong></div>";
    }).join("");
  }

  function renderSplit(areas, draft) {
    if (!areas) {
      document.getElementById("splitSummary").innerHTML = "";
      return;
    }
    document.getElementById("splitSummary").innerHTML = [
      ["Draft", fmt(draft, 2) + " m"],
      ["Side wet height", fmt(areas.liquidSplit.wet, 2) + " m"],
      ["Side dry height", fmt(areas.liquidSplit.dry, 2) + " m"],
      ["Port seawater area", fmt(areas.portLiquidWet.area, 1) + " m²"],
      ["Port air area", fmt(areas.portLiquidDry.area, 1) + " m²"],
      ["Bottom contact", areas.bottom.wet ? "seawater" : "air"]
    ].map(function (row) {
      return '<div class="stat"><span>' + row[0] + "</span><strong>" + row[1] + "</strong></div>";
    }).join("");
  }

  function calculate() {
    const model = CargoModel.build(geometryState());
    renderGeometry(model);
    const draft = readNumber("draft");
    const fillPct = readNumber("fill");
    const fill = Number.isFinite(fillPct) ? fillPct / 100 : 1;
    const areas = HeatLossEngine.areasFromModel(model, Number.isFinite(draft) ? draft : 0, fill);
    renderSplit(areas, draft);

    const overrides = {};
    const rho = readNumber("rho");
    const beta = readNumber("beta");
    const viscosityCs = readNumber("viscosityCs");
    if (rho > 0) overrides.rho = rho;
    if (beta > 0) overrides.beta = beta;
    if (viscosityCs > 0) overrides.viscosityCs = viscosityCs;

    const result = HeatLossEngine.calculate({
      model: model,
      draft: draft,
      tAir: readNumber("tAir"),
      tSea: readNumber("tSea"),
      cargoId: cargoSelect.value,
      tCargo: readNumber("tCargo"),
      fill: fill,
      salinity: readNumber("salinity"),
      lambdaSteel: readNumber("lambdaSteel"),
      emissivity: readNumber("emissivity"),
      coilDistanceMm: readNumber("coilDistanceMm"),
      overrides: overrides
    });

    const status = document.getElementById("statusBox");
    const total = document.getElementById("totalLine");
    const phaseLine = document.getElementById("phaseLine");
    const table = document.getElementById("surfaceTable");
    const warnings = document.getElementById("warningList");

    phaseLine.textContent = result.phaseFinding ? ("Paraffin / solidification: " + result.phaseFinding) : "";

    if (!result.surfaces.length) {
      status.classList.remove("hidden");
      status.textContent = result.reason || "The calculation stopped.";
      total.textContent = "No tank total is given. A missing property was not invented.";
      table.innerHTML = "";
    } else {
      status.classList.toggle("hidden", !!result.complete);
      status.textContent = result.complete ? "" : (result.reason || "Some surfaces stopped.");
      if (result.complete) total.textContent = "Tank total: " + fmt(result.totalKw, 2) + " kW";
      else total.textContent = "No verified tank total. The partial sum of calculated surfaces is " + fmt(result.partialKw, 2) + " kW; stopped surfaces are not included.";
      table.innerHTML = "<thead><tr><th>Surface</th><th>Area m²</th><th>kW</th><th>Status</th></tr></thead><tbody>"
        + result.surfaces.map(function (row) {
          const q = Number.isFinite(row.qKw) ? fmt(row.qKw, 2) : "—";
          const note = row.reason ? row.status + ": " + row.reason : row.status;
          const phase = row.phase ? " " + row.phase : "";
          return "<tr><td>" + row.label + "</td><td>" + fmt(row.area, 1) + "</td><td>" + q + "</td><td>" + note + phase + "</td></tr>";
        }).join("")
        + "</tbody>";
    }

    const items = [];
    if (result.missing && result.missing.length) items.push("Missing: " + result.missing.join(", "));
    (result.warnings || []).forEach(function (item) { items.push(item); });
    (result.surfaces || []).forEach(function (row) {
      if (row.status === "stopped" && row.reason) items.push(row.label + ": " + row.reason);
    });
    warnings.innerHTML = items.map(function (item) { return "<li>" + item + "</li>"; }).join("");
  }

  cargoSelect.addEventListener("change", function () {
    document.getElementById("tCargo").dataset.auto = "1";
    setCargoTemperature();
    calculate();
  });
  document.getElementById("tCargo").addEventListener("input", function () {
    document.getElementById("tCargo").dataset.auto = "0";
  });
  ["draft", "tAir", "tSea", "fill", "tCargo", "rho", "beta", "viscosityCs", "coilDistanceMm", "emissivity", "lambdaSteel", "salinity"].forEach(function (id) {
    document.getElementById(id).addEventListener("input", calculate);
  });
  document.getElementById("btnCalc").addEventListener("click", calculate);
  setCargoTemperature();
  calculate();
})();
