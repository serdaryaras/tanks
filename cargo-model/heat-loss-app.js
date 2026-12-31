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
  const savedProjectAtStart = CargoProjectStore.load();
  const projectNameField = document.getElementById("projectName");
  if (projectNameField) projectNameField.value = savedProjectAtStart.projectName;

  function fmt(n, d) {
    if (!Number.isFinite(n)) return "0";
    return Number(n).toLocaleString("en-US", { maximumFractionDigits: d == null ? 2 : d });
  }

  function readNumber(id) {
    const raw = document.getElementById(id).value;
    if (raw === "" || raw == null) return NaN;
    return Number(raw);
  }

  const HEAT_IDS = ["draft", "tAir", "tSea", "fill", "tFwd", "tAft", "windSpeed", "shipSpeed", "tCargo", "molassesType", "brix", "palmProduct", "palmBottomModel", "palmDeckRadiation", "rho", "beta", "viscosityCs", "coilDistanceMm", "emissivity", "lambdaSteel", "salinity", "boilerCapacityKw", "sparePowerKw"];

  function geometryState() {
    const project = CargoProjectStore.load();
    const state = CargoModel.clone(project.geometry || CargoModel.DEFAULTS);
    state.deckMembers = "above";
    return state;
  }

  let customTemperatures = {};

  function readHeatLoss() {
    const heat = CargoProjectStore.defaultHeatLoss();
    HEAT_IDS.forEach(function (id) {
      heat[id] = document.getElementById(id).value;
    });
    heat.cargoId = cargoSelect.value;
    heat.tCargoAuto = document.getElementById("tCargo").dataset.auto === "1";
    heat.customTemperatures = customTemperatures;
    return heat;
  }

  function saveHeatLoss() {
    const project = CargoProjectStore.load();
    const nameField = document.getElementById("projectName");
    if (nameField) project.projectName = nameField.value;
    project.heatLoss = readHeatLoss();
    CargoProjectStore.save(project);
  }

  function applyHeatLoss(heat) {
    const saved = heat || CargoProjectStore.defaultHeatLoss();
    const savedCargoId = saved.cargoId || "crude-oil";
    if (savedCargoId && !HeatLossCargoes.cargoById(savedCargoId) && !cargoSelect.querySelector('option[value="' + savedCargoId + '"]')) {
      const retired = document.createElement("option");
      retired.value = savedCargoId;
      retired.textContent = savedCargoId === "fatty-acids" ? "Fatty acids (no longer listed)" : savedCargoId;
      cargoSelect.appendChild(retired);
    }
    cargoSelect.value = savedCargoId;
    HEAT_IDS.forEach(function (id) {
      if (saved[id] == null) return;
      document.getElementById(id).value = saved[id];
    });
    document.getElementById("tCargo").dataset.auto = saved.tCargoAuto ? "1" : "0";
    customTemperatures = saved.customTemperatures && typeof saved.customTemperatures === "object" ? saved.customTemperatures : {};
    setCargoTemperature();
  }

  function fmtFixed(n, digits) {
    return Number(n).toLocaleString("en-US", { minimumFractionDigits: digits, maximumFractionDigits: digits });
  }

  function isHighest(value, max) {
    return value != null && max != null && Math.abs(value - max) <= 1e-8 * Math.max(1, Math.abs(max));
  }

  function heatCell(available, kw, max) {
    if (!available) return '<td class="unavailable">Unavailable</td>';
    const high = isHighest(kw, max);
    return '<td class="' + (high ? "highest" : "") + '"><div>' + fmtFixed(HeatLossEngine.kcalPerHour(kw), 0) + ' kcal/h</div><div>' + fmtFixed(kw, 2) + ' kW</div>' + (high ? '<div class="highest-label">Highest</div>' : "") + "</td>";
  }

  function comparisonInput(model, draft, fill) {
    const overrides = {};
    const rho = readNumber("rho");
    const beta = readNumber("beta");
    const viscosityCs = readNumber("viscosityCs");
    if (rho > 0) overrides.rho = rho;
    if (beta > 0) overrides.beta = beta;
    if (viscosityCs > 0) overrides.viscosityCs = viscosityCs;
    return {
      model: model,
      draft: draft,
      fill: fill,
      tAir: readNumber("tAir"),
      tSea: readNumber("tSea"),
      tFwd: readNumber("tFwd"),
      tAft: readNumber("tAft"),
      windSpeed: readNumber("windSpeed"),
      shipSpeed: readNumber("shipSpeed"),
      salinity: readNumber("salinity"),
      lambdaSteel: readNumber("lambdaSteel"),
      emissivity: readNumber("emissivity"),
      coilDistanceMm: readNumber("coilDistanceMm"),
      selectedCargoId: cargoSelect.value,
      overrides: overrides,
      molassesType: document.getElementById("molassesType").value,
      brix: readNumber("brix"),
      customTemperatures: customTemperatures
    };
  }

  function renderComparison(model, draft, fill) {
    const comparison = HeatLossEngine.compare(comparisonInput(model, draft, fill));
    window.cargoHeatLossComparison = comparison;
    const summary = document.getElementById("comparisonSummary");
    const table = document.getElementById("comparisonTable");
    const bits = [];
    if (comparison.winners.length && comparison.totalMax != null) {
      bits.push("<p><strong>Highest total heat loss: " + comparison.winners.join(", ") + "</strong></p>");
      bits.push("<p>" + fmtFixed(HeatLossEngine.kcalPerHour(comparison.totalMax), 0) + " kcal/h · " + fmtFixed(comparison.totalMax, 2) + " kW</p>");
      if (comparison.winners.indexOf("Tallow") >= 0) bits.push("<p>The tallow figure is the reference interface scenario at 45 °C, including the deck radiative upper bound. It is not a verified O-SB result.</p>");
    } else {
      bits.push("<p>No cargo has a total heat loss.</p>");
    }
    const tallowRow = comparison.rows.find(function (row) { return row.cargoId === "tallow"; });
    if (tallowRow) {
      bits.push("<p><strong>Tallow method.</strong> Cavalcanti 2008, Bertin S.A. refined beef tallow O-SB: density Table 37, linear in temperature; dynamic viscosity Table 16, ln(μ) versus 1/T(K). Newtonian approximation is a reference pre-calculation only from 50 to 80 °C. Specific heat is NOAA CHRIS TLO 0.478 Btu/lb-°F, not an O-SB measurement. Liquid conductivity is 2006 ASHRAE melted beef fat 0.190 W/(m·K) at 35 °C, not an O-SB measurement. Solid-layer conductivity is 0.181 W/(m·K) from Umar et al. 2018 Table 2 and Astika et al. 2021 Table 2, not measured on O-SB. Aktay 2025 Table 7, printed p. 41, 0.2014 W/(m·K) is a comparison value only. Main viscosity at 55 °C is the O-SB interpolation. Sensitivity viscosity uses Smanalieva et al. 2019, printed p. 29, cow visceral fat 15 mPa·s at 70 °C and Ea 30.46 kJ/mol. These two viscosities are not exact upper and lower bounds for all tallow types.</p>");
      bits.push("<p>Tallow reference scenario at " + fmt(tallowRow.tCargo, 0) + " °C, interface " + fmt(tallowRow.referenceInterfaceC || 45, 0) + " °C: calculated-surface sum " + (Number.isFinite(tallowRow.partialKw) ? fmtFixed(tallowRow.partialKw, 2) + " kW" : "Unavailable") + (tallowRow.totalAvailable ? "; reference tank total " + fmtFixed(tallowRow.totalKw, 2) + " kW. This is not a verified O-SB result." : "; no verified tank total, because one or more surfaces are Unavailable.") + " Deck radiative upper bound " + (Number.isFinite(tallowRow.radiativeUpperBoundKw) ? fmtFixed(tallowRow.radiativeUpperBoundKw, 2) + " kW with εcargo = 1" : "Unavailable") + ". Sensitivity calculated-surface sum " + (Number.isFinite(tallowRow.sensitivityPartialKw) ? fmtFixed(tallowRow.sensitivityPartialKw, 2) + " kW" : "Unavailable") + (tallowRow.sensitivityComplete ? "; sensitivity tank total " + fmtFixed(tallowRow.sensitivityKw, 2) + " kW." : ".") + " Calculated tallow surfaces are provisional.</p>");
      if (tallowRow.interfaceSensitivity) {
        bits.push("<p>" + tallowRow.interfaceSensitivity.map(function (scenario) {
          return "Interface " + fmt(scenario.interfaceC, 0) + " °C: " + (Number.isFinite(scenario.partialKw) ? fmtFixed(scenario.partialKw, 2) + " kW calculated-surface sum" : "Unavailable") + ". " + scenario.note;
        }).join(" ") + "</p>");
      }
    }
    if (comparison.unavailable.length) {
      bits.push('<p class="warn">Some cargoes have no total. The highest values are based on the available results.</p>');
      bits.push("<ul>" + comparison.unavailable.map(function (row) {
        return "<li><strong>" + row.label + ":</strong> " + row.reasons.join(" ") + "</li>";
      }).join("") + "</ul>");
    }
    summary.innerHTML = '<div class="comparison-summary">' + bits.join("") + "</div>";
    const head = "<thead><tr><th>Cargo</th>" + comparison.surfaces.map(function (surface) {
      return "<th>" + surface.label + '<span class="unit">' + fmt(surface.area, 1) + " m²</span></th>";
    }).join("") + "<th>Total heat loss</th></tr></thead>";
    const body = "<tbody>" + comparison.rows.map(function (row) {
      const temp = Number.isFinite(row.tCargo) ? (fmt(row.tCargo, row.tCargo % 1 === 0 ? 0 : 1) + " °C" + (row.custom ? " (custom)" : "")) : "Temperature missing";
      return "<tr><th>" + row.label + '<span class="unit">' + temp + "</span></th>"
        + row.surfaces.map(function (surface, index) {
          const cell = heatCell(surface.available, surface.qKw, comparison.surfaceMax[index]);
          if (row.cargoId === "tallow" && surface.available && surface.id === "deck") return cell.replace("</td>", "<div>Radiative upper bound</div><div>εcargo = 1</div></td>");
          return row.cargoId === "tallow" && surface.available ? cell.replace("</td>", "<div>Reference scenario</div><div>Provisional</div></td>") : cell;
        }).join("")
        + (row.cargoId === "tallow"
          ? '<td><div>Reference ' + (Number.isFinite(row.partialKw) ? fmtFixed(row.partialKw, 2) + " kW" : "Unavailable") + '</div><div>Upper-bound deck ' + (Number.isFinite(row.radiativeUpperBoundKw) ? fmtFixed(row.radiativeUpperBoundKw, 2) + " kW" : "Unavailable") + '</div><div>Sensitivity partial ' + (Number.isFinite(row.sensitivityPartialKw) ? fmtFixed(row.sensitivityPartialKw, 2) + " kW" : "Unavailable") + '</div><div>Not a verified O-SB result</div></td>'
          : heatCell(row.totalAvailable, row.totalKw, comparison.totalMax))
        + "</tr>";
    }).join("") + "</tbody>";
    table.innerHTML = head + body;
  }

  function setCargoTemperature() {
    const cargo = HeatLossCargoes.cargoById(cargoSelect.value);
    const field = document.getElementById("tCargo");
    if (cargo && (field.value === "" || field.dataset.auto === "1")) {
      field.value = Number.isFinite(cargo.voyage) ? cargo.voyage : "";
      field.dataset.auto = "1";
    }
    const molasses = cargoSelect.value === "molasses";
    const palm = cargoSelect.value === "palm-oil";
    document.getElementById("molassesTypeWrap").classList.toggle("hidden", !molasses);
    document.getElementById("brixWrap").classList.toggle("hidden", !molasses);
    document.getElementById("palmProductWrap").classList.toggle("hidden", !palm);
    const palmOil = palm && document.getElementById("palmProduct").value === "palm-oil";
    document.getElementById("palmBottomModelWrap").classList.toggle("hidden", !palmOil);
    document.getElementById("palmDeckRadiationWrap").classList.toggle("hidden", !palmOil);
    const note = document.getElementById("cargoNote");
    if (molasses) {
      note.textContent = "Molasses voyage default 37 °C is provisional and editable. It is inside the Framo voyage range 35–38 °C (Framo Services, General guidelines for molasses discharge, pp. 1–2). 40 °C is the Framo maximum discharge temperature, not a minimum. Type and Brix are required. The Olbrich table is one beet sample at 78.4 Brix.";
    } else if (palm) {
      note.textContent = "Palm product is required. Ordinary crude palm oil uses the APO dataset: density and viscosity from Almeida et al. 2021 printed Table 2, reference interface 38.67 °C from printed Table 3. Lee red palm oil stays a separate dataset. The 50 °C calculation is a ready-for-discharge scenario. Carriage 32–40 °C needs a separate semi-solid model. Palm olein and palm stearin stay separate and are not given the APO curve. The default bottom path uses Okafor only while the mushy layer stays at or above 25 °C. If that range falls below 25 °C, the bottom is re-solved with the ASHRAE general fat model. Okafor only stays a separate selection. The ASHRAE result is not a palm-oil measurement. Deck radiation is either the spectral model or the conservative upper bound εcargo = 1. The spectral model stays Unavailable until Figure 3 can be opened. Crude-oil 0.95 is not copied onto palm oil.";
    } else if (cargoSelect.value === "tallow") {
      note.textContent = "Tallow uses Cavalcanti 2008 O-SB density and dynamic viscosity from 50 to 80 °C. Ullage surfaces use gas convection and radiation only. A solid fat layer is considered only on liquid-contact plating, bulkheads, and the bottom. The reference interface is 45 °C, with sensitivity scenarios at 40 °C and 50 °C. Deck radiation uses εcargo = 1 as an upper bound, not as a measured tallow emissivity. Results are a reference calculation, not a verified O-SB result.";
    } else {
      note.textContent = "";
    }
  }

  function traceHtml(row) {
    if (!row.trace || !row.trace.length) return "";
    return row.trace.map(function (step) {
      const bits = [];
      bits.push("<strong>" + step.role + "</strong>");
      if (step.formula) bits.push("Formula: " + step.formula);
      if (step.source) bits.push("Source: " + step.source);
      if (step.page) bits.push("Page or equation: " + step.page);
      if (step.range) bits.push("Range: " + step.range);
      if (step.evalT != null && Number.isFinite(step.evalT)) bits.push("Evaluation temperature: " + fmt(step.evalT, 2) + " °C");
      if (step.ra != null && Number.isFinite(step.ra)) bits.push("Rayleigh number: " + Number(step.ra).toExponential(3));
      if (step.re != null && Number.isFinite(step.re)) bits.push("Reynolds number: " + Number(step.re).toExponential(3));
      if (step.h != null && Number.isFinite(step.h)) bits.push("h: " + fmt(step.h, 3) + " W/m²K");
      if (step.propsText) bits.push(step.propsText);
      return "<div>" + bits.join("<br>") + "</div>";
    }).join("");
  }

  function renderGeometry(model, ullageHeight) {
    const env = model.envelope;
    document.getElementById("geomSummary").innerHTML = [
      ["Length", fmt(env.L, 2) + " m"],
      ["Breadth", fmt(env.B, 2) + " m"],
      ["Depth", fmt(env.D, 2) + " m"],
      ["Double bottom", fmt(env.dbHeight, 2) + " m"],
      ["Wing tank", fmt(env.wingWidth, 2) + " m"],
      ["Cargo height", fmt(env.cargoHeight, 2) + " m"],
      ["Ullage height", Number.isFinite(ullageHeight) ? fmt(ullageHeight, 3) + " m" : "rejected"]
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
      ["Fill", fmt((areas.fillH / Math.max(areas.fillH + areas.ullageHeight, 1e-9)) * 100, 1) + " %"],
      ["Liquid height", fmt(areas.fillH, 3) + " m"],
      ["Ullage height", fmt(areas.ullageHeight, 3) + " m"],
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
    const draft = readNumber("draft");
    const fillPct = readNumber("fill");
    const fillRejected = Number.isFinite(fillPct) && fillPct > 98;
    const fill = Number.isFinite(fillPct) ? fillPct / 100 : NaN;
    const areas = Number.isFinite(fill) ? HeatLossEngine.areasFromModel(model, Number.isFinite(draft) ? draft : 0, fill) : null;
    renderGeometry(model, areas ? areas.ullageHeight : NaN);
    renderSplit(areas, draft);
    if (fillRejected) {
      document.getElementById("splitSummary").innerHTML = '<div class="stat"><span>Fill</span><strong>rejected</strong></div>';
    }

    const overrides = {};
    const rho = readNumber("rho");
    const beta = readNumber("beta");
    const viscosityCs = readNumber("viscosityCs");
    if (rho > 0) overrides.rho = rho;
    if (beta > 0) overrides.beta = beta;
    if (viscosityCs > 0) overrides.viscosityCs = viscosityCs;
    if (cargoSelect.value === "molasses") {
      overrides.molassesType = document.getElementById("molassesType").value;
      const brix = readNumber("brix");
      if (brix > 0) overrides.brix = brix;
    }
    if (cargoSelect.value === "palm-oil") {
      overrides.palmProduct = document.getElementById("palmProduct").value;
      overrides.palmBottomModel = document.getElementById("palmBottomModel").value;
      overrides.palmDeckRadiation = document.getElementById("palmDeckRadiation").value;
    }

    const result = HeatLossEngine.calculate({
      model: model,
      draft: draft,
      tAir: readNumber("tAir"),
      tSea: readNumber("tSea"),
      tFwd: readNumber("tFwd"),
      tAft: readNumber("tAft"),
      windSpeed: readNumber("windSpeed"),
      shipSpeed: readNumber("shipSpeed"),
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
      const cargoWhy = result.reason
        || ((result.missing && result.missing.length) ? ("Missing input or property: " + result.missing.join(", ") + ".") : "The cargo calculation stopped.");
      status.textContent = cargoWhy;
      total.textContent = "No tank total is given. " + cargoWhy;
      table.innerHTML = "";
    } else {
      status.classList.toggle("hidden", !!result.complete);
      if (result.complete) status.textContent = "";
      else {
        const stoppedNotes = result.surfaces.filter(function (row) {
          return row.status === "stopped";
        }).map(function (row) {
          return row.label + ": " + (row.reason || "stopped");
        });
        status.textContent = stoppedNotes.length
          ? stoppedNotes.join("\n")
          : (result.reason || "Some surfaces stopped. Calculated surfaces are listed with their kW.");
      }
      if (result.complete && result.cargoId === "tallow") {
        total.textContent = "Tallow reference tank total: " + fmt(result.totalKw, 2) + " kW at interface " + fmt(result.tallowInterfaceC, 0) + " °C. This is not a verified O-SB result.";
      } else if (result.cargoId === "palm-oil" && result.palmInterfaceC) {
        total.textContent = (result.complete ? ("Palm-oil reference tank total: " + fmt(result.totalKw, 2) + " kW") : ("No verified tank total. The partial sum of calculated surfaces is " + fmt(result.partialKw, 2) + " kW; stopped surfaces are Unavailable and are not included.")) + " APO interface " + fmt(result.palmInterfaceC, 2) + " °C. Ready-for-discharge scenario. Physical reference calculation, not a ship-verified result. Bottom method used: " + (result.palmBottomModelLabel || "—") + ". Deck: " + (result.palmDeckRadiationLabel || "—") + ".";
      } else if (result.complete) {
        total.textContent = "Tank total: " + fmt(result.totalKw, 2) + " kW" + (result.provisional ? " (provisional)" : "");
      } else total.textContent = "No verified tank total. The partial sum of calculated surfaces is " + fmt(result.partialKw, 2) + " kW; stopped surfaces are Unavailable and are not included.";
      if (result.radiativeUpperBound && Number.isFinite(result.radiativeUpperBound.qKw)) {
        total.textContent += " Deck radiative upper bound " + fmt(result.radiativeUpperBound.qKw, 2) + " kW, εcargo = 1.";
      }
      if (result.sensitivity) {
        total.textContent += " Sensitivity partial sum " + fmt(result.sensitivity.partialKw, 2) + " kW" + (result.sensitivity.complete ? ", sensitivity tank total " + fmt(result.sensitivity.totalKw, 2) + " kW." : ". ") + (result.sensitivity.note || "");
      }
      if (result.interfaceSensitivity) {
        total.textContent += " " + result.interfaceSensitivity.map(function (scenario) {
          return "Interface " + fmt(scenario.interfaceC, 0) + " °C calculated-surface sum " + (Number.isFinite(scenario.partialKw) ? fmt(scenario.partialKw, 2) + " kW" : "Unavailable") + ". " + scenario.note;
        }).join(" ");
      }
      table.innerHTML = "<thead><tr><th>Surface</th><th>Area m²</th><th>kW</th><th>Status</th></tr></thead><tbody>"
        + result.surfaces.map(function (row) {
          const q = row.status === "stopped" || !Number.isFinite(row.qKw) ? "Unavailable" : fmt(row.qKw, 2);
          const note = (row.provisional ? "provisional. " : "") + (row.reason ? row.status + ": " + row.reason : row.status);
          const phase = row.phase ? " " + row.phase : "";
          const trace = traceHtml(row);
          return "<tr><td>" + row.label + "</td><td>" + fmt(row.area, 1) + "</td><td>" + q + "</td><td>" + note + phase + (trace ? "<div class=\"trace\">" + trace + "</div>" : "") + "</td></tr>";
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
    window.cargoHeatLossResult = result;
    renderComparison(model, draft, fill);
    renderTemperatures();
    renderHeatUp(model, draft, fill);
    saveHeatLoss();
  }

  function renderTemperatures() {
    const note = document.getElementById("temperatureNote");
    const table = document.getElementById("temperatureTable");
    if (!note || !table) return;
    note.textContent = HeatLossCargoes.TNO_TABLE_I_MISSING + " The calculation keeps the current page carriage and unloading values. Where an internet source disagrees, both values and both citations are shown. One value was not silently replaced by the other.";
    const head = "<thead><tr><th>Cargo</th><th>Carriage used (°C)</th><th>Unloading used (°C)</th><th>Why these values are used</th><th>Internet sources</th><th>TNO 174 M Table I</th></tr></thead>";
    const body = "<tbody>" + HeatLossCargoes.CARGOS.map(function (cargo) {
      const row = HeatLossCargoes.temperatureOf(cargo.id);
      return "<tr><th>" + cargo.label + "</th><td>" + (Number.isFinite(row.usedCarriage) ? fmt(row.usedCarriage, 0) : "Unavailable") + "</td><td>" + (Number.isFinite(row.usedUnloading) ? fmt(row.usedUnloading, 0) : "Unavailable") + "</td><td>" + row.usedWhy + "</td><td>" + row.internet + "</td><td>" + row.tno + "</td></tr>";
    }).join("") + "</tbody>";
    table.innerHTML = head + body;
  }

  function heatUpInput(model, draft, fill) {
    const base = comparisonInput(model, draft, fill);
    base.boilerCapacityKw = readNumber("boilerCapacityKw");
    base.sparePowerKw = readNumber("sparePowerKw");
    return base;
  }

  function renderHeatUp(model, draft, fill) {
    const table = document.getElementById("heatUpTable");
    const note = document.getElementById("heatUpNote");
    if (!table || !note) return;
    const result = HeatLossEngine.heatUp(heatUpInput(model, draft, fill));
    window.cargoHeatUp = result;
    note.textContent = result.note + " Latent heat is not included unless a source gives it and the calculation states that the cargo melts in that interval.";
    const head = "<thead><tr><th>Cargo</th><th>Carriage (°C)</th><th>Unloading (°C)</th><th>Voyage heat loss</th><th>Spare power</th><th>Mass</th><th>Specific heat</th><th>Heat-up time</th></tr></thead>";
    const body = "<tbody>" + result.rows.map(function (row) {
      const voyage = row.voyageAvailable
        ? (fmtFixed(row.voyageKcalH, 0) + " kcal/h · " + fmtFixed(row.voyageKw, 2) + " kW" + (row.voyageProvisional ? " (provisional)" : "") + (row.sensitivityVoyageKw != null ? ". Sensitivity voyage heat loss " + fmtFixed(row.sensitivityVoyageKw, 2) + " kW." : ""))
        : ("Unavailable. " + row.voyageReason);
      const spare = row.spareKw == null ? "—" : (fmtFixed(row.spareKw, 2) + " kW. " + row.spareSource);
      const mass = row.massKg == null ? ("Unavailable. " + row.massReason) : (fmtFixed(row.massKg, 0) + " kg");
      const cp = row.cp == null ? "Unavailable" : (fmt(row.cp, 1) + " J/kg·K. " + row.cpSource);
      let time = "Unavailable";
      if (row.heatUpAvailable && row.hours != null) time = fmtFixed(row.hours, 2) + " h. " + (row.reason || "");
      else if (row.reason) time = row.reason;
      return "<tr><th>" + row.label + "</th><td>" + (Number.isFinite(row.carriage) ? fmt(row.carriage, 0) : "Unavailable") + "</td><td>" + (Number.isFinite(row.unloading) ? fmt(row.unloading, 0) : "Unavailable") + "</td><td>" + voyage + "</td><td>" + spare + "</td><td>" + mass + "</td><td>" + cp + "</td><td>" + time + " " + row.latentNote + "</td></tr>";
    }).join("") + "</tbody>";
    table.innerHTML = head + body;
  }

  cargoSelect.addEventListener("change", function () {
    const custom = customTemperatures[cargoSelect.value];
    const field = document.getElementById("tCargo");
    if (custom != null && custom !== "") {
      field.value = custom;
      field.dataset.auto = "0";
    } else {
      field.dataset.auto = "1";
      field.value = "";
    }
    setCargoTemperature();
    calculate();
  });
  document.getElementById("tCargo").addEventListener("input", function () {
    const field = document.getElementById("tCargo");
    field.dataset.auto = "0";
    if (field.value === "") delete customTemperatures[cargoSelect.value];
    else customTemperatures[cargoSelect.value] = field.value;
  });
  ["draft", "tAir", "tSea", "fill", "tCargo", "tFwd", "tAft", "windSpeed", "shipSpeed", "brix", "rho", "beta", "viscosityCs", "coilDistanceMm", "emissivity", "lambdaSteel", "salinity", "boilerCapacityKw", "sparePowerKw"].forEach(function (id) {
    document.getElementById(id).addEventListener("input", calculate);
  });
  ["molassesType", "palmProduct", "palmBottomModel", "palmDeckRadiation"].forEach(function (id) {
    document.getElementById(id).addEventListener("change", function () {
      setCargoTemperature();
      calculate();
    });
  });
  document.getElementById("btnCalc").addEventListener("click", calculate);
  window.cargoProjectFlush = saveHeatLoss;
  window.cargoProjectApply = function (project) {
    applyHeatLoss(project && project.heatLoss);
    calculate();
  };
  const savedProject = CargoProjectStore.load();
  if (savedProject.heatLoss) applyHeatLoss(savedProject.heatLoss);
  else setCargoTemperature();
  calculate();
})();
