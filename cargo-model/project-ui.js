(function () {
  "use strict";

  const store = window.CargoProjectStore;
  const nameField = document.getElementById("projectName");
  const status = document.getElementById("projectFileStatus");
  const fileInput = document.getElementById("projectFile");

  function showStatus(text, bad) {
    if (!status) return;
    status.textContent = text || "";
    status.classList.toggle("hidden", !text);
    status.classList.toggle("bad", !!bad);
  }

  function escapeHtml(value) {
    return String(value == null ? "" : value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function fmt(n, d) {
    if (!Number.isFinite(n)) return "—";
    return Number(n).toLocaleString("en-US", { maximumFractionDigits: d == null ? 2 : d });
  }

  function flushPage() {
    if (typeof window.cargoProjectFlush === "function") window.cargoProjectFlush();
    const project = store.load();
    if (nameField) project.projectName = nameField.value;
    return store.save(project);
  }

  function applyProject(project) {
    const saved = store.save(project);
    if (nameField) nameField.value = saved.projectName;
    if (typeof window.cargoProjectApply === "function") window.cargoProjectApply(saved);
    return saved;
  }

  function downloadProject(project) {
    const blob = new Blob([JSON.stringify(project, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = store.FILE_NAME;
    link.click();
    URL.revokeObjectURL(url);
  }

  function logoDataUrl() {
    return fetch("../assets/arti-logo.jpg").then(function (res) {
      if (!res.ok) throw new Error("The ARTI logo could not be read.");
      return res.blob();
    }).then(function (blob) {
      return new Promise(function (resolve, reject) {
        const reader = new FileReader();
        reader.onload = function () { resolve(reader.result); };
        reader.onerror = reject;
        reader.readAsDataURL(blob);
      });
    });
  }

  function numberOrNaN(value) {
    if (value === "" || value == null) return NaN;
    const n = Number(value);
    return Number.isFinite(n) ? n : NaN;
  }

  function calculateSaved(project) {
    const model = CargoModel.build(project.geometry);
    const heat = project.heatLoss;
    const draft = numberOrNaN(heat.draft);
    const fillPct = numberOrNaN(heat.fill);
    const fill = Number.isFinite(fillPct) ? fillPct / 100 : NaN;
    const overrides = {};
    const rho = numberOrNaN(heat.rho);
    const beta = numberOrNaN(heat.beta);
    const viscosityCs = numberOrNaN(heat.viscosityCs);
    if (rho > 0) overrides.rho = rho;
    if (beta > 0) overrides.beta = beta;
    if (viscosityCs > 0) overrides.viscosityCs = viscosityCs;
    if (heat.cargoId === "molasses") {
      overrides.molassesType = heat.molassesType;
      const brix = numberOrNaN(heat.brix);
      if (brix > 0) overrides.brix = brix;
    }
    if (heat.cargoId === "palm-oil") {
      overrides.palmProduct = heat.palmProduct;
      overrides.palmBottomModel = heat.palmBottomModel;
      overrides.palmDeckRadiation = heat.palmDeckRadiation;
    }
    const areas = Number.isFinite(fill) ? HeatLossEngine.areasFromModel(model, Number.isFinite(draft) ? draft : 0, fill) : null;
    const result = HeatLossEngine.calculate({
      model: model,
      draft: draft,
      tAir: numberOrNaN(heat.tAir),
      tSea: numberOrNaN(heat.tSea),
      tFwd: numberOrNaN(heat.tFwd),
      tAft: numberOrNaN(heat.tAft),
      windSpeed: numberOrNaN(heat.windSpeed),
      shipSpeed: numberOrNaN(heat.shipSpeed),
      cargoId: heat.cargoId,
      tCargo: numberOrNaN(heat.tCargo),
      fill: fill,
      salinity: numberOrNaN(heat.salinity),
      lambdaSteel: numberOrNaN(heat.lambdaSteel),
      emissivity: numberOrNaN(heat.emissivity),
      coilDistanceMm: numberOrNaN(heat.coilDistanceMm),
      overrides: overrides
    });
    return { model: model, areas: areas, result: result, fillPct: fillPct };
  }

  function rowsHtml(rows) {
    return rows.map(function (row) {
      return "<tr><th>" + escapeHtml(row[0]) + "</th><td>" + escapeHtml(row[1]) + "</td></tr>";
    }).join("");
  }

  function geometryRows(geometry) {
    const rows = [
      ["Length L (m)", geometry.L],
      ["Breadth B (m)", geometry.B],
      ["Depth D (m)", geometry.D],
      ["Double-bottom height (m)", geometry.dbHeight],
      ["Wing-tank width (m)", geometry.wingWidth],
      ["Forward compartment length (m)", geometry.fwdLength],
      ["Aft compartment length (m)", geometry.aftLength],
      ["Longitudinal frame spacing (mm)", geometry.longSpacing],
      ["Transverse frame spacing (mm)", geometry.transSpacing],
      ["Deck members", "Above the deck"]
    ];
    CargoModel.MEMBER_DEFS.forEach(function (def) {
      const member = geometry.members && geometry.members[def.id] ? geometry.members[def.id] : {};
      const bits = ["Present: " + (member.present ? "yes" : "no")];
      if (member.thickness != null) bits.push("thickness " + member.thickness + " mm");
      if (member.height != null) bits.push("web height " + member.height + " mm");
      if (member.every != null) bits.push("every " + member.every + " ordinary stations");
      rows.push([def.label, bits.join(", ")]);
    });
    return rows;
  }

  function heatRows(heat) {
    const cargo = HeatLossCargoes.cargoById(heat.cargoId);
    return [
      ["Draft (m)", heat.draft],
      ["Air temperature (°C)", heat.tAir],
      ["Sea temperature (°C)", heat.tSea],
      ["Fill (%)", heat.fill],
      ["Forward compartment air (°C)", heat.tFwd],
      ["Aft compartment air (°C)", heat.tAft],
      ["Wind speed (m/s)", heat.windSpeed],
      ["Ship speed through water (m/s)", heat.shipSpeed],
      ["Cargo", cargo ? cargo.label : heat.cargoId],
      ["Cargo temperature (°C)", heat.tCargo],
      ["Molasses type", heat.molassesType || "—"],
      ["Brix", heat.brix || "—"],
      ["Palm product", heat.palmProduct || "—"],
      ["Palm bottom conductivity", heat.palmBottomModel || "—"],
      ["Palm deck radiation", heat.palmDeckRadiation || "—"],
      ["Density override (kg/m³)", heat.rho || "empty"],
      ["Thermal expansion override (1/K)", heat.beta || "empty"],
      ["Viscosity override (cS)", heat.viscosityCs || "empty"],
      ["Distance under bottom coil (mm)", heat.coilDistanceMm],
      ["Painted-steel emissivity", heat.emissivity],
      ["Steel λ (W/mK)", heat.lambdaSteel],
      ["Salinity (g/kg)", heat.salinity],
      ["Boiler capacity (kW)", heat.boilerCapacityKw || "empty"],
      ["Spare power (kW)", heat.sparePowerKw || "empty"]
    ];
  }

  function resultBlock(calc) {
    const result = calc.result;
    const areas = result.areas || calc.areas;
    const fillRejected = Number.isFinite(calc.fillPct) && calc.fillPct > 98;
    let split = "";
    if (fillRejected) {
      split = "<p>Fill was rejected. Fill cannot be greater than 98%.</p>";
    } else if (areas) {
      split = "<table><tbody>" + rowsHtml([
        ["Draft (m)", fmt(result.draft, 2)],
        ["Liquid height (m)", fmt(areas.fillH, 3)],
        ["Ullage height (m)", fmt(areas.ullageHeight, 3)],
        ["Side wet height (m)", fmt(areas.liquidSplit.wet, 2)],
        ["Side dry height (m)", fmt(areas.liquidSplit.dry, 2)],
        ["Port seawater area (m²)", fmt(areas.portLiquidWet.area, 1)],
        ["Port air area (m²)", fmt(areas.portLiquidDry.area, 1)],
        ["Bottom contact", areas.bottom.wet ? "seawater" : "air"]
      ]) + "</tbody></table>";
    } else {
      split = "<p>The draft split was not calculated.</p>";
    }

    let total;
    if (!result.surfaces || !result.surfaces.length) {
      const why = result.reason || ((result.missing && result.missing.length) ? ("Missing input or property: " + result.missing.join(", ") + ".") : "The cargo calculation stopped.");
      total = "No tank total is given. " + why;
    } else if (result.complete && result.cargoId === "tallow") {
      total = "Tallow reference tank total: " + fmt(result.totalKw, 2) + " kW at interface " + fmt(result.tallowInterfaceC, 0) + " °C. This is not a verified O-SB result.";
    } else if (result.complete) {
      total = "Tank total: " + fmt(result.totalKw, 2) + " kW" + (result.provisional ? " (provisional)" : "");
    } else {
      total = "No verified tank total. The partial sum of calculated surfaces is " + fmt(result.partialKw, 2) + " kW; stopped surfaces are Unavailable and are not included.";
    }
    if (result.radiativeUpperBound && Number.isFinite(result.radiativeUpperBound.qKw)) {
      total += " Deck radiative upper bound " + fmt(result.radiativeUpperBound.qKw, 2) + " kW, εcargo = 1.";
    }
    if (result.sensitivity) {
      total += " Sensitivity partial sum " + fmt(result.sensitivity.partialKw, 2) + " kW. " + (result.sensitivity.note || "");
    }
    if (result.interfaceSensitivity) {
      total += " " + result.interfaceSensitivity.map(function (scenario) {
        return "Interface " + scenario.interfaceC + " °C calculated-surface sum " + (scenario.partialKw == null ? "Unavailable" : fmt(scenario.partialKw, 2) + " kW") + ". " + scenario.note;
      }).join(" ");
    }

    const surfaceRows = (result.surfaces || []).map(function (row) {
      const q = row.status === "stopped" || !Number.isFinite(row.qKw) ? "Unavailable" : fmt(row.qKw, 2);
      const note = (row.provisional ? "provisional. " : "") + (row.reason ? row.status + ": " + row.reason : row.status);
      return "<tr><td>" + escapeHtml(row.label) + "</td><td>" + escapeHtml(fmt(row.area, 1)) + "</td><td>" + escapeHtml(q) + "</td><td>" + escapeHtml(note) + "</td></tr>";
    }).join("");

    const warnings = [];
    if (result.missing && result.missing.length) warnings.push("Missing: " + result.missing.join(", "));
    (result.warnings || []).forEach(function (item) { warnings.push(item); });
    (result.surfaces || []).forEach(function (row) {
      if (row.status === "stopped" && row.reason) warnings.push(row.label + ": " + row.reason);
    });

    return {
      split: split,
      total: total,
      surfaces: surfaceRows,
      warnings: warnings,
      phase: result.phaseFinding || ""
    };
  }

  function fmtFixed(n, digits) {
    return Number(n).toLocaleString("en-US", { minimumFractionDigits: digits, maximumFractionDigits: digits });
  }

  function isHighest(value, max) {
    return value != null && max != null && Math.abs(value - max) <= 1e-8 * Math.max(1, Math.abs(max));
  }

  function comparisonHtml(project) {
    const heat = project.heatLoss;
    const fillPct = numberOrNaN(heat.fill);
    const overrides = {};
    const rho = numberOrNaN(heat.rho);
    const beta = numberOrNaN(heat.beta);
    const viscosityCs = numberOrNaN(heat.viscosityCs);
    if (rho > 0) overrides.rho = rho;
    if (beta > 0) overrides.beta = beta;
    if (viscosityCs > 0) overrides.viscosityCs = viscosityCs;
    const comparison = HeatLossEngine.compare({
      model: CargoModel.build(project.geometry),
      draft: numberOrNaN(heat.draft),
      fill: Number.isFinite(fillPct) ? fillPct / 100 : NaN,
      tAir: numberOrNaN(heat.tAir),
      tSea: numberOrNaN(heat.tSea),
      tFwd: numberOrNaN(heat.tFwd),
      tAft: numberOrNaN(heat.tAft),
      windSpeed: numberOrNaN(heat.windSpeed),
      shipSpeed: numberOrNaN(heat.shipSpeed),
      salinity: numberOrNaN(heat.salinity),
      lambdaSteel: numberOrNaN(heat.lambdaSteel),
      emissivity: numberOrNaN(heat.emissivity),
      coilDistanceMm: numberOrNaN(heat.coilDistanceMm),
      selectedCargoId: heat.cargoId,
      overrides: overrides,
      molassesType: heat.molassesType,
      brix: numberOrNaN(heat.brix),
      customTemperatures: heat.customTemperatures || {}
    });
    let summary = "";
    if (comparison.winners.length && comparison.totalMax != null) {
      summary += "<p><strong>Highest total heat loss: " + escapeHtml(comparison.winners.join(", ")) + "</strong></p>";
      if (comparison.winners.indexOf("Tallow") >= 0) summary += "<p>The tallow figure is the reference interface scenario at 45 °C, including the deck radiative upper bound. It is not a verified O-SB result.</p>";
      summary += "<p>" + escapeHtml(fmtFixed(HeatLossEngine.kcalPerHour(comparison.totalMax), 0)) + " kcal/h · " + escapeHtml(fmtFixed(comparison.totalMax, 2)) + " kW</p>";
    } else {
      summary += "<p>No cargo has a total heat loss.</p>";
    }
    const tallowRow = comparison.rows.find(function (row) { return row.cargoId === "tallow"; });
    if (tallowRow) {
      summary += "<p><strong>Tallow method.</strong> Cavalcanti 2008 O-SB density Table 37 and dynamic viscosity Table 16. Newtonian reference only from 50 to 80 °C. Specific heat is CHRIS, not O-SB. Liquid conductivity is ASHRAE melted beef fat, not O-SB. Solid-layer conductivity 0.181 W/(m·K) was not measured on O-SB. Aktay 0.2014 W/(m·K) is a comparison value only. Sensitivity uses the Smanalieva cow visceral fat viscosity. The two viscosities are not exact upper and lower bounds for all tallow types. The reference interface is 45 °C. Deck radiation uses εcargo = 1 as an upper bound, not as a measured tallow emissivity.</p>";
      summary += "<p>Tallow reference calculated-surface sum " + escapeHtml(tallowRow.partialKw == null ? "Unavailable" : fmtFixed(tallowRow.partialKw, 2) + " kW") + ". Deck radiative upper bound " + escapeHtml(tallowRow.radiativeUpperBoundKw == null ? "Unavailable" : fmtFixed(tallowRow.radiativeUpperBoundKw, 2) + " kW") + ". Sensitivity calculated-surface sum " + escapeHtml(tallowRow.sensitivityPartialKw == null ? "Unavailable" : fmtFixed(tallowRow.sensitivityPartialKw, 2) + " kW") + ". " + escapeHtml(tallowRow.totalAvailable ? "Reference tank total " + fmtFixed(tallowRow.totalKw, 2) + " kW. This is not a verified O-SB result." : "No verified tank total.") + "</p>";
      if (tallowRow.interfaceSensitivity) {
        summary += "<p>" + tallowRow.interfaceSensitivity.map(function (scenario) {
          return "Interface " + scenario.interfaceC + " °C: " + (scenario.partialKw == null ? "Unavailable" : fmtFixed(scenario.partialKw, 2) + " kW") + ". " + scenario.note;
        }).join(" ") + "</p>";
      }
    }
    if (comparison.unavailable.length) {
      summary += "<p>Some cargoes have no total. The highest values are based on the available results.</p><ul>"
        + comparison.unavailable.map(function (row) {
          return "<li><strong>" + escapeHtml(row.label) + ":</strong> " + escapeHtml(row.reasons.join(" ")) + "</li>";
        }).join("")
        + "</ul>";
    }
    function cell(available, kw, max) {
      if (!available) return "<td>Unavailable</td>";
      const high = isHighest(kw, max);
      return "<td" + (high ? " style=\"background:#fff4d6\"" : "") + ">" + escapeHtml(fmtFixed(HeatLossEngine.kcalPerHour(kw), 0)) + " kcal/h<br>" + escapeHtml(fmtFixed(kw, 2)) + " kW" + (high ? "<br>Highest" : "") + "</td>";
    }
    const head = "<tr><th>Cargo</th>" + comparison.surfaces.map(function (surface) {
      return "<th>" + escapeHtml(surface.label) + "<br>" + escapeHtml(fmt(surface.area, 1)) + " m²</th>";
    }).join("") + "<th>Total heat loss</th></tr>";
    const body = comparison.rows.map(function (row) {
      const temp = Number.isFinite(row.tCargo) ? (fmt(row.tCargo, row.tCargo % 1 === 0 ? 0 : 1) + " °C" + (row.custom ? " (custom)" : "")) : "Temperature missing";
      return "<tr><th>" + escapeHtml(row.label) + "<br>" + escapeHtml(temp) + "</th>"
        + row.surfaces.map(function (surface, index) {
          const html = cell(surface.available, surface.qKw, comparison.surfaceMax[index]);
          if (row.cargoId === "tallow" && surface.available && surface.id === "deck") return html.replace("</td>", "<br>Radiative upper bound<br>εcargo = 1</td>");
          return row.cargoId === "tallow" && surface.available ? html.replace("</td>", "<br>Reference scenario<br>Provisional</td>") : html;
        }).join("")
        + (row.cargoId === "tallow"
          ? "<td>Reference " + escapeHtml(Number.isFinite(row.partialKw) ? fmtFixed(row.partialKw, 2) + " kW" : "Unavailable") + "<br>Upper-bound deck " + escapeHtml(Number.isFinite(row.radiativeUpperBoundKw) ? fmtFixed(row.radiativeUpperBoundKw, 2) + " kW" : "Unavailable") + "<br>Sensitivity partial " + escapeHtml(Number.isFinite(row.sensitivityPartialKw) ? fmtFixed(row.sensitivityPartialKw, 2) + " kW" : "Unavailable") + "<br>Not a verified O-SB result</td>"
          : cell(row.totalAvailable, row.totalKw, comparison.totalMax))
        + "</tr>";
    }).join("");
    return "<h2>Comparison of all cargoes</h2>" + summary
      + "<h2>Heat loss through each surface</h2>"
      + "<table class=\"comparison\"><thead>" + head + "</thead><tbody>" + body + "</tbody></table>"
      + "<p>The temperature below each cargo name is the unloading temperature used by the comparison, unless a cargo-specific temperature was entered. A stopped surface or cargo is Unavailable.</p>";
  }

  function temperatureHtml() {
    const head = "<tr><th>Cargo</th><th>Carriage used (°C)</th><th>Unloading used (°C)</th><th>Why these values are used</th><th>Internet sources</th><th>TNO 174 M Table I</th></tr>";
    const body = HeatLossCargoes.CARGOS.map(function (cargo) {
      const row = HeatLossCargoes.temperatureOf(cargo.id);
      return "<tr><th>" + escapeHtml(cargo.label) + "</th><td>" + escapeHtml(Number.isFinite(row.usedCarriage) ? String(row.usedCarriage) : "Unavailable") + "</td><td>" + escapeHtml(Number.isFinite(row.usedUnloading) ? String(row.usedUnloading) : "Unavailable") + "</td><td>" + escapeHtml(row.usedWhy) + "</td><td>" + escapeHtml(row.internet) + "</td><td>" + escapeHtml(row.tno) + "</td></tr>";
    }).join("");
    return "<h2>Carriage and unloading temperatures</h2><p>" + escapeHtml(HeatLossCargoes.TNO_TABLE_I_MISSING) + " The calculation keeps the current page values. Where an internet source disagrees, both values and both citations are shown.</p><table><thead>" + head + "</thead><tbody>" + body + "</tbody></table>";
  }

  function heatUpHtml(project) {
    const heat = project.heatLoss;
    const fillPct = numberOrNaN(heat.fill);
    const overrides = {};
    const rho = numberOrNaN(heat.rho);
    const beta = numberOrNaN(heat.beta);
    const viscosityCs = numberOrNaN(heat.viscosityCs);
    if (rho > 0) overrides.rho = rho;
    if (beta > 0) overrides.beta = beta;
    if (viscosityCs > 0) overrides.viscosityCs = viscosityCs;
    const result = HeatLossEngine.heatUp({
      model: CargoModel.build(project.geometry),
      draft: numberOrNaN(heat.draft),
      fill: Number.isFinite(fillPct) ? fillPct / 100 : NaN,
      tAir: numberOrNaN(heat.tAir),
      tSea: numberOrNaN(heat.tSea),
      tFwd: numberOrNaN(heat.tFwd),
      tAft: numberOrNaN(heat.tAft),
      windSpeed: numberOrNaN(heat.windSpeed),
      shipSpeed: numberOrNaN(heat.shipSpeed),
      salinity: numberOrNaN(heat.salinity),
      lambdaSteel: numberOrNaN(heat.lambdaSteel),
      emissivity: numberOrNaN(heat.emissivity),
      coilDistanceMm: numberOrNaN(heat.coilDistanceMm),
      selectedCargoId: heat.cargoId,
      overrides: overrides,
      molassesType: heat.molassesType,
      brix: numberOrNaN(heat.brix),
      boilerCapacityKw: numberOrNaN(heat.boilerCapacityKw),
      sparePowerKw: numberOrNaN(heat.sparePowerKw)
    });
    const head = "<tr><th>Cargo</th><th>Carriage (°C)</th><th>Unloading (°C)</th><th>Voyage heat loss</th><th>Spare power</th><th>Mass</th><th>Specific heat</th><th>Heat-up time</th></tr>";
    const body = result.rows.map(function (row) {
      const voyage = row.voyageAvailable ? (fmtFixed(row.voyageKcalH, 0) + " kcal/h · " + fmtFixed(row.voyageKw, 2) + " kW" + (row.voyageProvisional ? " (provisional)" : "") + (row.sensitivityVoyageKw != null ? ". Sensitivity voyage heat loss " + fmtFixed(row.sensitivityVoyageKw, 2) + " kW." : "")) : ("Unavailable. " + row.voyageReason);
      const spare = row.spareKw == null ? "—" : (fmtFixed(row.spareKw, 2) + " kW. " + row.spareSource);
      const mass = row.massKg == null ? ("Unavailable. " + row.massReason) : (fmtFixed(row.massKg, 0) + " kg");
      const cp = row.cp == null ? "Unavailable" : (fmt(row.cp, 1) + " J/kg·K. " + row.cpSource);
      let time = "Unavailable";
      if (row.heatUpAvailable && row.hours != null) time = fmtFixed(row.hours, 2) + " h. " + (row.reason || "");
      else if (row.reason) time = row.reason;
      return "<tr><th>" + escapeHtml(row.label) + "</th><td>" + escapeHtml(Number.isFinite(row.carriage) ? String(row.carriage) : "Unavailable") + "</td><td>" + escapeHtml(Number.isFinite(row.unloading) ? String(row.unloading) : "Unavailable") + "</td><td>" + escapeHtml(voyage) + "</td><td>" + escapeHtml(spare) + "</td><td>" + escapeHtml(mass) + "</td><td>" + escapeHtml(cp) + "</td><td>" + escapeHtml(time + " " + row.latentNote) + "</td></tr>";
    }).join("");
    return "<h2>Heat-up from carriage to unloading</h2><p>" + escapeHtml(result.note) + "</p><table><thead>" + head + "</thead><tbody>" + body + "</tbody></table>";
  }

  function buildReportHtml(logo, project) {
    const calc = calculateSaved(project);
    const block = resultBlock(calc);
    const when = new Date().toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" });
    const name = project.projectName || "Project";
    return "<!DOCTYPE html><html lang=\"en\"><head><meta charset=\"UTF-8\" /><title>" + escapeHtml(name) + " cargo-model report</title><style>"
      + "body{font-family:Segoe UI,sans-serif;color:#1c2b3a;margin:24px;}"
      + "header{display:flex;gap:16px;align-items:center;border-bottom:1px solid #c5d4e4;padding-bottom:12px;}"
      + "img{height:64px;width:auto;}"
      + "h1{margin:0;font-size:22px;} h2{margin:18px 0 8px;font-size:16px;}"
      + "p{margin:4px 0;} table{border-collapse:collapse;width:100%;margin-top:6px;}"
      + "th,td{border:1px solid #c5d4e4;padding:4px 6px;text-align:left;vertical-align:top;font-size:12px;}"
      + "th{background:#f4f7fb;font-weight:600;}"
      + "table.kv th{width:38%;}"
      + "table.comparison th,table.comparison td{font-size:10px;}"
      + ".total{font-size:16px;font-weight:600;}"
      + "@media print{body{margin:12px;} img{height:56px;}}"
      + "</style></head><body>"
      + "<header><img src=\"" + logo + "\" alt=\"ARTI Engineering\" /><div><p>ARTI Engineering</p><h1>Cargo-region report</h1><p>Project name: " + escapeHtml(name) + "</p><p>" + escapeHtml(when) + "</p></div></header>"
      + "<h2>Geometry inputs</h2><table class=\"kv\"><tbody>" + rowsHtml(geometryRows(project.geometry)) + "</tbody></table>"
      + "<h2>Heat-loss inputs</h2><table class=\"kv\"><tbody>" + rowsHtml(heatRows(project.heatLoss)) + "</tbody></table>"
      + "<h2>Draft split</h2>" + block.split
      + "<h2>Heat-loss results</h2><p class=\"total\">" + escapeHtml(block.total) + "</p>"
      + (block.phase ? "<p>Paraffin / solidification: " + escapeHtml(block.phase) + "</p>" : "")
      + "<table><thead><tr><th>Surface</th><th>Area m²</th><th>kW</th><th>Status</th></tr></thead><tbody>" + block.surfaces + "</tbody></table>"
      + "<h2>Warnings</h2><ul>" + block.warnings.map(function (item) { return "<li>" + escapeHtml(item) + "</li>"; }).join("") + "</ul>"
      + temperatureHtml()
      + comparisonHtml(project)
      + heatUpHtml(project)
      + "</body></html>";
  }

  function clearPrintFrame() {
    const frame = document.getElementById("pdfPrintFrame");
    if (frame) frame.remove();
  }

  function printReportHtml(html) {
    clearPrintFrame();
    const iframe = document.createElement("iframe");
    iframe.id = "pdfPrintFrame";
    iframe.title = "PDF report";
    iframe.setAttribute("aria-hidden", "true");
    iframe.style.cssText = "position:fixed;right:0;bottom:0;width:0;height:0;border:0;opacity:0;pointer-events:none;";
    document.body.appendChild(iframe);
    const win = iframe.contentWindow;
    const doc = iframe.contentDocument;
    if (!win || !doc) throw new Error("Could not prepare the PDF report frame.");
    win.addEventListener("afterprint", clearPrintFrame, { once: true });
    doc.open();
    doc.write(html);
    doc.close();
    window.requestAnimationFrame(function () {
      setTimeout(function () {
        win.focus();
        win.print();
      }, 250);
    });
  }

  if (nameField) {
    nameField.value = store.load().projectName;
    nameField.addEventListener("input", function () {
      const project = flushPage();
      project.projectName = nameField.value;
      store.save(project);
    });
  }

  const writeBtn = document.getElementById("btnWriteFile");
  const readBtn = document.getElementById("btnReadFile");
  const pdfBtn = document.getElementById("btnPdf");

  if (writeBtn) {
    writeBtn.addEventListener("click", function () {
      const project = flushPage();
      downloadProject(project);
      showStatus("Wrote " + store.FILE_NAME + ".", false);
    });
  }

  if (readBtn && fileInput) {
    readBtn.addEventListener("click", function () { fileInput.click(); });
    fileInput.addEventListener("change", function () {
      const file = fileInput.files && fileInput.files[0];
      fileInput.value = "";
      if (!file) return;
      const reader = new FileReader();
      reader.onload = function () {
        const checked = store.validateFile(String(reader.result || ""));
        if (!checked.ok) {
          showStatus(checked.reason, true);
          return;
        }
        applyProject(checked.project);
        showStatus("Read " + file.name + ". The restored values were saved for the next session.", false);
      };
      reader.onerror = function () {
        showStatus("The file could not be read.", true);
      };
      reader.readAsText(file);
    });
  }

  if (pdfBtn) {
    pdfBtn.addEventListener("click", function () {
      pdfBtn.disabled = true;
      const project = flushPage();
      logoDataUrl().then(function (logo) {
        const html = buildReportHtml(logo, project);
        window.cargoProjectLastReport = html;
        printReportHtml(html);
      }).catch(function (err) {
        showStatus("PDF report failed: " + (err && err.message ? err.message : err), true);
      }).then(function () {
        pdfBtn.disabled = false;
      });
    });
  }

  window.cargoProjectBuildReport = function () {
    const project = flushPage();
    return logoDataUrl().then(function (logo) {
      const html = buildReportHtml(logo, project);
      window.cargoProjectLastReport = html;
      return html;
    });
  };
})();
