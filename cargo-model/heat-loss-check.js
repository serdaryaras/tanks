"use strict";

const fs = require("fs");
const path = require("path");
const vm = require("vm");

const dir = __dirname;
const context = { console: console, globalThis: {} };
context.globalThis = context;
vm.createContext(context);
["model.js", "cargoes.js", "heat-loss.js"].forEach(function (file) {
  vm.runInContext(fs.readFileSync(path.join(dir, file), "utf8"), context, { filename: file });
});

const model = context.CargoModel.build(context.CargoModel.DEFAULTS);
const areasLow = context.HeatLossEngine.areasFromModel(model, 2.0, 0.98);
const areasHigh = context.HeatLossEngine.areasFromModel(model, 6.5, 0.98);

function assert(cond, message) {
  if (!cond) throw new Error(message);
}

assert(areasLow.portLiquidWet.area > 0, "low draft must produce a wet area");
assert(areasLow.portLiquidDry.area > 0, "low draft must produce a dry area");
assert(areasHigh.portLiquidWet.area > areasLow.portLiquidWet.area, "wet area must increase when draft increases");
assert(areasHigh.portLiquidDry.area < areasLow.portLiquidDry.area, "dry area must decrease when draft increases");
assert(Math.abs((areasLow.portLiquidWet.area + areasLow.portLiquidDry.area + areasLow.portUllage.area) - model.envelope.L * model.envelope.cargoHeight) < 1e-6, "liquid wet, liquid dry, and ullage side area must equal the cargo height");
assert(Math.abs(areasLow.ullageHeight - 0.134) < 1e-9, "98% fill on the default cargo height must give ullage height 0.134 m");
assert(Math.abs(model.envelope.cargoHeight - 6.7) < 1e-9, "default cargo height must be 6.70 m");

const html = fs.readFileSync(path.join(dir, "isi-kaybi.html"), "utf8");
assert(html.indexOf('value="0.90"') >= 0, "emissivity field must be prefilled");
assert(html.indexOf('id="coilDistanceMm"') >= 0 && html.indexOf('value="200"') >= 0, "coil distance must default to 200 mm");
assert(html.indexOf("BS 5422") >= 0, "emissivity source must be shown");
assert(html.indexOf("lang=\"en\"") >= 0, "heat-loss page must be English");
assert(html.indexOf("Geometry comes from the cargo-model page") < 0, "the geometry lead sentence must be removed");
assert(html.indexOf("A method step is missing or a surface stopped") < 0, "the generic stopped sentence must not remain on the page");
const geometryHtml = fs.readFileSync(path.join(dir, "index.html"), "utf8");
assert(geometryHtml.indexOf('class="page-nav"') >= 0 && geometryHtml.indexOf(">Geometry<") >= 0 && geometryHtml.indexOf(">Heat loss<") >= 0, "geometry page must keep the Geometry and Heat loss selection");
assert(html.indexOf('class="page-nav"') >= 0 && html.indexOf(">Geometry<") >= 0 && html.indexOf(">Heat loss<") >= 0, "heat-loss page must keep the Geometry and Heat loss selection");
[geometryHtml, html].forEach(function (page) {
  assert(page.indexOf('src="../assets/arti-logo.jpg"') >= 0, "both cargo-model pages must show the ARTI logo");
  assert(page.indexOf('id="projectName"') >= 0, "both cargo-model pages must have a project name field");
  assert(page.indexOf(">Write to file<") >= 0 && page.indexOf(">Read from file<") >= 0 && page.indexOf(">PDF<") >= 0, "both cargo-model pages must have Write to file, Read from file, and PDF");
  assert(page.indexOf("project-store.js") >= 0 && page.indexOf("project-ui.js") >= 0, "both cargo-model pages must load the shared project store");
  const brandAt = page.indexOf('class="brand-row"');
  const projectAt = page.indexOf('class="project-bar"');
  const toolbarAt = page.indexOf('class="toolbar"');
  assert(brandAt >= 0 && projectAt > brandAt && toolbarAt > projectAt, "logo and title must come before the project name, and the buttons must come after the project name");
  const order = ["Geometry", "Heat loss", "Write to file", "Read from file", "PDF"];
  let cursor = toolbarAt;
  assert(cursor >= 0, "both cargo-model pages must place the buttons in one toolbar");
  order.forEach(function (label) {
    const at = page.indexOf(label, cursor);
    assert(at > cursor, label + " must follow the previous toolbar control");
    cursor = at;
  });
});
assert(geometryHtml.indexOf("Download model data") > geometryHtml.indexOf(">PDF<"), "geometry actions must follow PDF");
assert(html.indexOf(">Calculate<") > html.indexOf(">PDF<"), "Calculate must follow PDF");
assert(html.indexOf("Comparison of all cargoes") >= 0 && html.indexOf("Heat loss through each surface") >= 0, "the heat-loss page must show the cargo comparison");
assert(html.indexOf("Heating coil length") < 0, "the comparison must not add a heating-coil length column");
const css = fs.readFileSync(path.join(dir, "styles.css"), "utf8");
assert(css.indexOf("align-items: flex-start") >= 0 && css.indexOf("align-self: flex-start") >= 0, "page selection must stay on the left");

assert(html.indexOf('id="tFwd"') >= 0 && html.indexOf('id="tAft"') >= 0, "compartment air temperatures must be inputs");
assert(html.indexOf('id="tFwd" type="number" step="0.1" value="15"') >= 0, "forward compartment air must be prefilled with the provisional example value 15 °C");
assert(html.indexOf('id="tAft" type="number" step="0.1" value="15"') >= 0, "aft compartment air must be prefilled with the provisional example value 15 °C");
assert(html.indexOf('id="windSpeed" type="number" step="0.1" min="0" value="5"') >= 0, "wind speed must be prefilled with the provisional example value 5 m/s");
assert(html.indexOf('id="fill" type="number" step="1" min="1" max="98" value="98"') >= 0, "fill must default to 98% and must not allow a maximum above 98%");
assert(html.indexOf('id="shipSpeed" type="number" step="0.1" min="0" value="1.5"') >= 0, "ship speed through water must be prefilled with the provisional example value 1.5 m/s");
assert(html.indexOf("Ship speed through water") >= 0, "the ship-speed field must be labelled as ship speed through water");
assert(html.indexOf("fill 98%") >= 0 && html.indexOf("ullage height 0.134 m") >= 0, "the provisional example text must state fill 98% and ullage height 0.134 m");
assert(html.indexOf("Provisional example values") >= 0, "prefilled compartment, wind, and ship-speed values must be labelled provisional");
assert(html.indexOf("fill 100%") < 0, "the provisional example text must not keep fill 100%");
assert(html.indexOf('id="rho"') >= 0 && html.indexOf('placeholder="optional override"') >= 0, "optional cargo-property overrides must stay empty");
assert(html.indexOf('id="windSpeed"') >= 0, "wind speed must be an input");
assert(html.indexOf("not ship-plus-wind relative speed") >= 0, "wind speed must be labelled as wind speed");
assert(html.indexOf('id="molassesType"') >= 0 && html.indexOf('id="brix"') >= 0, "molasses type and Brix must be inputs");
assert(html.indexOf('id="palmProduct"') >= 0, "palm product must be an input");
assert(html.indexOf('id="palmBottomModel"') >= 0 && html.indexOf("ASHRAE general fat model") >= 0 && html.indexOf('value="auto"') >= 0 && html.indexOf("Okafor only") >= 0, "palm bottom conductivity must offer automatic selection, Okafor only, and the ASHRAE general fat model");
assert(html.indexOf('id="palmDeckRadiation"') >= 0 && html.indexOf("Conservative radiation") >= 0 && html.indexOf("Spectral model") >= 0, "palm deck radiation must offer the spectral and conservative options");
assert(html.indexOf('id="boilerCapacityKw"') >= 0 && html.indexOf('id="sparePowerKw"') >= 0, "boiler capacity and spare power must be inputs");
assert(html.indexOf("Carriage and unloading temperatures") >= 0 && html.indexOf("Heat-up from carriage to unloading") >= 0, "the heat-loss page must show temperature sources and the heat-up table");
assert(html.indexOf("shown as 0 kW") < 0, "a stopped surface must not be described as 0 kW");

const zero = context.HeatLossEngine.calculate({
  model: model,
  draft: 4.5,
  tAir: 20,
  tSea: 20,
  tFwd: 20,
  tAft: 20,
  cargoId: "crude-oil",
  tCargo: 20,
  fill: 0.98,
  emissivity: 0.9,
  salinity: 35,
  lambdaSteel: 52,
  coilDistanceMm: 200
});
assert(zero.complete === true, "equal temperatures must complete");
assert(zero.totalKw === 0, "equal temperatures must give zero total");
zero.surfaces.forEach(function (row) {
  assert(row.qKw === 0, row.label + " must be zero at equal temperature");
});

const ids = context.HeatLossCargoes.CARGOS.map(function (item) { return item.id; });
assert(ids.length === 15, "fifteen cargoes must be listed");
assert(ids.indexOf("fatty-acids") < 0, "the unnamed fatty-acids cargo must not be listed");
["tallow", "palm-oil", "tofa", "pfad", "oleic-acid", "palmitic-acid", "stearic-acid", "glycerol", "diethanolamine", "propylene-glycol", "creosote", "molasses", "sodium-hydroxide", "crude-oil", "hfo"].forEach(function (id) {
  assert(ids.indexOf(id) >= 0, id + " must be listed");
  assert(context.HeatLossCargoes.phaseOf(id), id + " must have a phase finding");
});
assert(context.HeatLossCargoes.cargoById("tofa").label === "TOFA, Tall Oil Fatty Acids", "TOFA label");
assert(context.HeatLossCargoes.cargoById("pfad").label === "PFAD, Palm Fatty Acid Distillate", "PFAD label");
assert(Math.abs(context.HeatLossCargoes.tofaDensity(40) - 898.76) < 1e-9, "TOFA density at 40 °C from the opened Table 1");
assert(Math.abs(context.HeatLossCargoes.tofaMu(40) - 0.02465) < 5e-6, "TOFA viscosity at 40 °C from the opened Table 1");
assert(Math.abs(context.HeatLossCargoes.tofaBeta(40) - 0.0008634) < 5e-8, "TOFA expansion at 40 °C from the opened Table 1");
assert(context.HeatLossCargoes.tofaDensity(60) == null && context.HeatLossCargoes.tofaMu(51) == null, "the TOFA model must not extend above 50 °C");
assert(Math.abs(context.HeatLossCargoes.pureAcidMuMPas("oleic-acid", 25) - (-7.887e-6 * 15625 + 0.0202 * 625 - 1.8258 * 25 + 63.16)) < 1e-12, "oleic viscosity must use the printed Table XII coefficient");
assert(Math.abs(context.HeatLossCargoes.pureAcidMuMPas("palmitic-acid", 65) - 17922 * Math.pow(65, -1.83)) < 1e-12, "palmitic viscosity must use the printed exponent -1.83");
assert(Math.abs(context.HeatLossCargoes.pureAcidDensity("oleic-acid", 25) - (907.1 - 0.7 * 25)) < 1e-9, "oleic density must follow printed Table V");
["tofa", "pfad", "oleic-acid", "palmitic-acid", "stearic-acid"].forEach(function (id) {
  const missing = context.HeatLossCargoes.missingFor(id, { temperatureC: id === "pfad" ? 50 : 40 }).join(" ");
  assert(missing.indexOf("specific heat") >= 0, id + " must name missing specific heat");
  assert(missing.indexOf("thermal conductivity") >= 0, id + " must name missing thermal conductivity");
  assert(missing.indexOf("phase-change model") >= 0, id + " must name the missing phase-change model");
  assert(context.HeatLossCargoes.propertiesAt(id, 40, { rho: 900, beta: 0.0008, viscosityCs: 20 }).ok === false, id + " must stay unavailable even if density overrides are entered");
  const temps = context.HeatLossCargoes.temperatureOf(id);
  assert(temps.usedCarriage == null && temps.usedUnloading == null, id + " must not copy the old fatty-acid 35 °C and 40 °C");
  assert(context.HeatLossCargoes.specificHeatSource(id).kcal == null, id + " must not keep the old fatty-acid specific heat");
});
assert(context.HeatLossCargoes.missingFor("pfad", { temperatureC: 50 }).join(" ").indexOf("density versus temperature of this PFAD sample") >= 0, "PFAD must name the missing density series");
assert(context.HeatLossCargoes.missingFor("tofa", { temperatureC: 60 }).join(" ").indexOf("not extended") >= 0, "TOFA above 50 °C must say the model is not extended");
assert(context.HeatLossCargoes.missingFor("stearic-acid", { temperatureC: 55 }).join(" ").indexOf("phase model is required") >= 0, "stearic acid below the liquid range must require a phase model");

const tallow = context.HeatLossEngine.calculate({
  model: model,
  draft: 4.5,
  tAir: 15,
  tSea: 10,
  tFwd: 15,
  tAft: 15,
  windSpeed: 1,
  cargoId: "tallow",
  tCargo: 45,
  fill: 0.98,
  emissivity: 0.9,
  salinity: 35,
  lambdaSteel: 52,
  coilDistanceMm: 200
});
assert(Math.abs(context.HeatLossCargoes.tallowDensity(55) - 876.5) < 1e-9, "O-SB density at 55 °C must be the Table 37 linear value 876.5 kg/m3");
assert(Math.abs(context.HeatLossCargoes.tallowMuOsB(55) - 0.016203) < 5e-7, "O-SB dynamic viscosity at 55 °C must match ln(mu) versus 1/T interpolation of Table 16");
assert(Math.abs(context.HeatLossCargoes.tallowMuSmanalieva(55) - 0.0244) < 5e-5, "sensitivity viscosity at 55 °C must follow the Smanalieva cow-fat Arrhenius relation");
const tallowUnload = context.HeatLossEngine.calculate({
  model: model,
  draft: 4.5,
  tAir: 15,
  tSea: 10,
  tFwd: 15,
  tAft: 15,
  windSpeed: 5,
  shipSpeed: 1.5,
  cargoId: "tallow",
  tCargo: 55,
  fill: 0.98,
  emissivity: 0.9,
  salinity: 35,
  lambdaSteel: 52,
  coilDistanceMm: 200
});
assert(tallowUnload.surfaces.length > 0, "tallow must produce surface rows instead of a whole-row stop");
assert(tallowUnload.surfaces.some(function (row) { return row.status === "calculated" && row.qKw > 0; }), "at least one tallow surface must calculate when O-SB properties cover the film temperature");
assert(tallowUnload.sensitivity && Number.isFinite(tallowUnload.sensitivity.mu55), "tallow must report the sensitivity viscosity");
assert(Math.abs(tallowUnload.sensitivity.mu55 - 0.0244) < 5e-5, "the sensitivity result must use the Smanalieva viscosity near 0.0244 Pa·s at 55 °C");
assert(tallow.surfaces.length > 0, "tallow at 45 °C must still list surfaces instead of stopping the whole row");
assert(tallow.totalKw == null, "tallow at 45 °C must not invent a tank total while liquid O-SB properties are outside 50–80 °C");
assert(String(tallow.reason).indexOf("A method step is missing or a surface stopped") < 0, "a blocked cargo must not use the generic stopped sentence");

const glycerol = context.HeatLossEngine.calculate({
  model: model,
  draft: 4.5,
  tAir: 15,
  tSea: 10,
  tFwd: 15,
  tAft: 15,
  windSpeed: 1,
  cargoId: "glycerol",
  tCargo: 25,
  fill: 0.98,
  emissivity: 0.9,
  salinity: 35,
  lambdaSteel: 52,
  coilDistanceMm: 200
});
assert(glycerol.surfaces.length > 0, "glycerol must produce surface rows");
const glycerolSide = glycerol.surfaces.find(function (row) { return row.id === "port-dry"; });
assert(glycerolSide && glycerolSide.status === "calculated" && glycerolSide.qKw > 0, "glycerol side must calculate");

function crudeAt(extra) {
  return context.HeatLossEngine.calculate(Object.assign({
    model: model,
    draft: 4.5,
    tAir: 15,
    tSea: 10,
    tFwd: 15,
    tAft: 15,
    windSpeed: 1,
    shipSpeed: 1.5,
    cargoId: "crude-oil",
    tCargo: 45,
    fill: 0.98,
    emissivity: 0.9,
    salinity: 35,
    lambdaSteel: 52,
    coilDistanceMm: 200
  }, extra || {}));
}

const crude = crudeAt();
assert(crude.surfaces.length > 0, "crude oil must produce surface rows");
const side = crude.surfaces.find(function (row) { return row.id === "port-dry"; });
assert(side && side.status === "calculated" && side.qKw > 0, "port dry surface must calculate");
assert(side.trace && side.trace.some(function (step) { return step.formula && step.source && step.propsText; }), "a calculated surface must show formula, source, and properties");
const wet = crude.surfaces.find(function (row) { return row.id === "port-wet"; });
assert(wet && wet.status === "calculated", "seawater side at 10 °C must stay inside the Sharqawy range");
const fwd = crude.surfaces.find(function (row) { return row.id === "forward"; });
assert(fwd && fwd.status === "calculated", "forward end must calculate when the compartment air temperature is entered");
assert(fwd.trace && fwd.trace.some(function (step) { return String(step.source).indexOf("entered compartment") >= 0 || String(step.source).indexOf("Compartment air") >= 0; }), "forward trace must use the entered compartment air temperature");
assert(crude.phaseFinding.indexOf("pour point") >= 0, "crude oil must state the wax check");
const bottom = crude.surfaces.find(function (row) { return row.id === "bottom"; });
const deck = crude.surfaces.find(function (row) { return row.id === "deck"; });
assert(bottom && bottom.status === "calculated" && Number.isFinite(bottom.qKw), "bottom must calculate on the crude-oil example");
assert(deck && deck.status === "calculated" && Number.isFinite(deck.qKw), "deck must calculate on the crude-oil example");
assert(bottom.trace && bottom.trace.some(function (step) { return !step.provisional && String(step.source).indexOf("ship speed through water") >= 0 && String(step.source).indexOf("Eq. 7.38") >= 0; }), "bottom outer film must use ship speed and Incropera Eq. 7.38 inside its stated range");
assert(bottom.trace && bottom.trace.some(function (step) { return String(step.formula).indexOf("lambda / delta") >= 0; }), "bottom cargo side must stay conduction through the stagnant layer");
assert(deck.trace && deck.trace.some(function (step) { return !step.provisional && String(step.source).indexOf("ullage height") >= 0 && String(step.source).indexOf("Robinson and Davis") >= 0 && String(step.source).indexOf("0.95") >= 0; }), "deck must use ullage height, the air assumption, and crude-oil emissivity 0.95");
assert(deck.trace && !deck.trace.some(function (step) { return step.provisional || String(step.source).indexOf("Eq. 9-23") >= 0; }), "deck must not use the full-tank liquid film or a provisional Rayleigh extension");
assert(crude.complete === true && Number.isFinite(crude.totalKw), "the crude-oil example must show a tank total");
assert(crude.surfaces.every(function (row) { return !row.trace || row.trace.every(function (step) { return !step.provisional; }); }), "no surface may use a provisional Rayleigh extension");

const crudeWind2 = crudeAt({ windSpeed: 2 });
const side2 = crudeWind2.surfaces.find(function (row) { return row.id === "port-dry"; });
assert(side2 && side2.status === "calculated" && Math.abs(side2.qKw - side.qKw) > 0.05, "air-side loss must change when wind speed changes");

const noWind = crudeAt({ windSpeed: undefined });
const dryNoWind = noWind.surfaces.find(function (row) { return row.id === "port-dry"; });
assert(dryNoWind && dryNoWind.status === "stopped" && String(dryNoWind.reason).indexOf("Wind speed is missing") >= 0, "missing wind must stop air-side surfaces");

const noFwd = crudeAt({ tFwd: undefined });
const fwdMissing = noFwd.surfaces.find(function (row) { return row.id === "forward"; });
assert(fwdMissing && fwdMissing.status === "stopped" && String(fwdMissing.reason).indexOf("compartment air temperature is missing") >= 0, "missing forward compartment temperature must stop that bulkhead");

const seaCold = crudeAt({ tSea: 0 });
const wetCold = seaCold.surfaces.find(function (row) { return row.id === "port-wet"; });
assert(wetCold && wetCold.status === "stopped" && String(wetCold.reason).indexOf("0 < temperature < 180") >= 0, "sea temperature 0 °C must stop and show the Sharqawy range");

const frozen = crudeAt({ tSea: -5, windSpeed: 6.5 });
const wetFrozen = frozen.surfaces.find(function (row) { return row.id === "port-wet"; });
const bottomFrozen = frozen.surfaces.find(function (row) { return row.id === "bottom"; });
assert(wetFrozen && wetFrozen.status === "stopped" && String(wetFrozen.reason).indexOf("below the freezing point") >= 0, "seawater at −5 °C must stop because the sea is below the freezing point");
assert(String(wetFrozen.reason).indexOf("-1.92") >= 0 || String(wetFrozen.reason).indexOf("−1.92") >= 0, "the freezing stop must show the sourced freezing point");
assert(String(wetFrozen.reason).indexOf("tf =") >= 0 && String(wetFrozen.reason).indexOf("Unesco") >= 0, "the freezing stop must show the UNESCO formula and source");
assert(bottomFrozen && bottomFrozen.status === "stopped" && String(bottomFrozen.reason).indexOf("freezing point") >= 0, "bottom seawater contact must stop when the sea is below freezing");
assert(frozen.complete === false && String(frozen.reason).indexOf("below the freezing point") >= 0, "a below-freezing sea must name the freezing stop");
assert(String(frozen.reason).indexOf("A method step is missing or a surface stopped") < 0, "the incomplete reason must not be the generic stopped sentence");

const wind65 = crudeAt({ windSpeed: 6.5 });
const dry65 = wind65.surfaces.find(function (row) { return row.id === "port-dry"; });
assert(dry65 && dry65.status === "calculated" && dry65.qKw > 0, "wind 6.5 m/s on the default length must calculate the air-side surface");
assert(dry65.trace && dry65.trace.some(function (step) {
  return String(step.source).indexOf("Eq. 7.38") >= 0 && String(step.range).indexOf("10^8") >= 0;
}), "the wind correlation must show Incropera Eq. 7.38 and the range through 10^8");
assert(dry65.trace && dry65.trace.some(function (step) { return step.re > 1e7; }), "wind 6.5 m/s must produce a Reynolds number above the Cengel 10^7 limit");

const exampleCrude = crudeAt({ windSpeed: 5, tSea: 10, tAir: 15, tFwd: 15, tAft: 15 });
assert(exampleCrude.complete === true, "the default crude-oil example must complete");
assert(Number.isFinite(exampleCrude.totalKw) && exampleCrude.totalKw > 0, "the default crude-oil example must show a tank total in kW");
exampleCrude.surfaces.forEach(function (row) {
  assert(row.status === "calculated" && Number.isFinite(row.qKw), row.id + " must report a numeric kW on the example run");
});
assert(exampleCrude.provisional !== true, "the example must not mark a provisional horizontal-plate extension");
assert(Math.abs(exampleCrude.areas.ullageHeight - 0.134) < 1e-9, "the example must report ullage height 0.134 m");
const exampleDeck = exampleCrude.surfaces.find(function (row) { return row.id === "deck"; });
assert(exampleDeck && exampleDeck.trace && exampleDeck.trace.some(function (step) { return step.ra > 0 && step.ra < 1e8; }), "the example ullage Rayleigh number must stay inside the Hollands range");

const fillHigh = crudeAt({ fill: 0.99 });
assert(fillHigh.complete === false && String(fillHigh.reason).indexOf("98%") >= 0, "fill above 98% must be rejected and must not be used");
assert(!fillHigh.surfaces.length, "a rejected fill must not calculate surfaces");

const noShip = crudeAt({ shipSpeed: undefined });
const bottomNoShip = noShip.surfaces.find(function (row) { return row.id === "bottom"; });
assert(bottomNoShip && bottomNoShip.status === "stopped" && String(bottomNoShip.reason).indexOf("Ship speed is missing") >= 0, "a cleared ship-speed field must stop the bottom outer surface");
assert(noShip.complete === false && noShip.totalKw == null, "a missing ship speed must not produce a tank total");

const shipZero = crudeAt({ shipSpeed: 0 });
const bottomZero = shipZero.surfaces.find(function (row) { return row.id === "bottom"; });
assert(bottomZero && bottomZero.status === "stopped" && String(bottomZero.reason).indexOf("still-water") >= 0, "ship speed 0 must stop the bottom and must not invent a still-water coefficient");

const validCrude = crudeAt({ windSpeed: 6.5, tSea: 10, tAir: 15, tFwd: 15, tAft: 15 });
["port-wet", "starboard-wet", "port-dry", "starboard-dry", "port-ullage-dry", "starboard-ullage-dry", "bottom", "deck", "forward", "aft"].forEach(function (id) {
  const row = validCrude.surfaces.find(function (item) { return item.id === id; });
  assert(row && row.status === "calculated" && Number.isFinite(row.qKw), id + " must report kW on a valid crude-oil case");
});
assert(validCrude.complete === true && Number.isFinite(validCrude.totalKw), "a valid crude-oil case must show the tank total in kW");
assert(String(validCrude.reason).indexOf("A method step is missing or a surface stopped") < 0, "the crude-oil result must not use the generic stopped sentence");

const model54 = context.CargoModel.build(Object.assign({}, context.CargoModel.DEFAULTS, { L: 54 }));
assert(Math.abs(model54.envelope.L - 54) < 1e-9, "the high-Reynolds case must use cargo-region length 54.00 m");
const highRe = context.HeatLossEngine.calculate({
  model: model54,
  draft: 4.5,
  tAir: 15,
  tSea: 10,
  tFwd: 15,
  tAft: 15,
  windSpeed: 5,
  shipSpeed: 6.5,
  cargoId: "crude-oil",
  tCargo: 45,
  fill: 0.98,
  emissivity: 0.9,
  salinity: 35,
  lambdaSteel: 52,
  coilDistanceMm: 200
});
const bottomHigh = highRe.surfaces.find(function (row) { return row.id === "bottom"; });
assert(bottomHigh && bottomHigh.status === "calculated" && Number.isFinite(bottomHigh.qKw), "ship speed 6.5 m/s on a 54 m cargo region must calculate the bottom");
assert(bottomHigh.trace && bottomHigh.trace.some(function (step) {
  return step.re > 1e8 && String(step.formula).indexOf("Eq. 6.111") >= 0 && String(step.formula).indexOf("Eq. 6.102") >= 0 && String(step.source).indexOf("A Heat Transfer Textbook") >= 0 && String(step.range).indexOf("Pr ≥ 0.5") >= 0 && String(step.range).indexOf("any Re_x") >= 0;
}), "the high-Reynolds bottom must cite Lienhard Eqs. 6.102 and 6.111 and their stated range");
assert(bottomHigh.trace && !bottomHigh.trace.some(function (step) {
  return String(step.formula).indexOf("0.037") >= 0;
}), "Incropera Eq. 7.38 must not be used for the bottom above Re 10^8");
assert(highRe.complete === true && Number.isFinite(highRe.totalKw), "the 6.5 m/s, 54 m case must show a tank total");
const exampleStill = crudeAt({ windSpeed: 5, shipSpeed: 1.5 });
const exampleBottom = exampleStill.surfaces.find(function (row) { return row.id === "bottom"; });
assert(exampleStill.complete === true, "the provisional ship speed 1.5 m/s must still calculate");
assert(exampleBottom && exampleBottom.trace && exampleBottom.trace.some(function (step) { return step.re <= 1e8 && String(step.formula).indexOf("0.037") >= 0; }), "the 1.5 m/s example must stay on Incropera Eq. 7.38");
const extended = bottomHigh.trace.some(function (step) {
  return step.re > 1e8 && (String(step.formula).indexOf("0.037") >= 0 || String(step.range).indexOf("Re_L ≤ 10^8") >= 0);
});
assert(!extended, "a Reynolds number above a stated range must not be calculated by extending that range");
const bottomHighRe = bottomHigh.trace.find(function (step) { return step.re > 1e8; });
assert(bottomHighRe && bottomHighRe.re > 1e8 && String(bottomHighRe.propsText).indexOf("Pr ") >= 0, "the 6.5 m/s, 54 m bottom must calculate above Re 10^8 and must show the seawater Prandtl number");
assert(bottomHighRe && /Pr 9\./.test(String(bottomHighRe.propsText)), "the calculated seawater Prandtl number must be about 9");

const molassesBare = context.HeatLossEngine.calculate({
  model: model, draft: 4.5, tAir: 15, tSea: 10, tFwd: 15, tAft: 15, windSpeed: 1,
  cargoId: "molasses", tCargo: 37, fill: 0.98, emissivity: 0.9, salinity: 35, lambdaSteel: 52, coilDistanceMm: 200
});
assert(molassesBare.complete === false, "molasses must stop without type and Brix");
assert(molassesBare.missing.join(" ").indexOf("molasses type") >= 0 && molassesBare.missing.join(" ").indexOf("Brix") >= 0, "molasses must name missing type and Brix");

const cane = context.HeatLossEngine.calculate({
  model: model, draft: 4.5, tAir: 15, tSea: 10, tFwd: 15, tAft: 15, windSpeed: 1,
  cargoId: "molasses", tCargo: 37, fill: 0.98, emissivity: 0.9, salinity: 35, lambdaSteel: 52, coilDistanceMm: 200,
  overrides: { molassesType: "cane", brix: 80 }
});
assert(cane.complete === false && cane.missing.join(" ").indexOf("non-Newtonian") >= 0, "cane molasses must not use a Newtonian formula");

const palmOil = context.HeatLossEngine.calculate({
  model: model, draft: 4.5, tAir: 15, tSea: 10, tFwd: 15, tAft: 15, windSpeed: 5, shipSpeed: 1.5,
  cargoId: "palm-oil", tCargo: 50, fill: 0.98, emissivity: 0.9, salinity: 35, lambdaSteel: 52, coilDistanceMm: 200,
  overrides: { palmProduct: "palm-oil" }
});
const olein = context.HeatLossEngine.calculate({
  model: model, draft: 4.5, tAir: 15, tSea: 10, tFwd: 15, tAft: 15, windSpeed: 5, shipSpeed: 1.5,
  cargoId: "palm-oil", tCargo: 50, fill: 0.98, emissivity: 0.9, salinity: 35, lambdaSteel: 52, coilDistanceMm: 200,
  overrides: { palmProduct: "palm-olein" }
});
const stearin = context.HeatLossEngine.calculate({
  model: model, draft: 4.5, tAir: 15, tSea: 10, tFwd: 15, tAft: 15, windSpeed: 5, shipSpeed: 1.5,
  cargoId: "palm-oil", tCargo: 50, fill: 0.98, emissivity: 0.9, salinity: 35, lambdaSteel: 52, coilDistanceMm: 200,
  overrides: { palmProduct: "palm-stearin" }
});
assert(Math.abs(context.HeatLossCargoes.apoDensity(44.335) - 892.06) < 0.005, "APO density at the 50 °C / 38.67 °C film temperature must be 892.06 kg/m3");
assert(Math.abs(context.HeatLossCargoes.apoMu(44.335) - 0.03431) < 5e-6, "APO viscosity at the film temperature must be 0.03431 Pa·s");
assert(Math.abs(context.HeatLossCargoes.apoMu(44.335) / context.HeatLossCargoes.apoDensity(44.335) - 3.846e-5) < 2e-8, "APO kinematic viscosity at the film temperature must be 3.846e-5 m2/s");
assert(Math.abs(context.HeatLossCargoes.LEE_RED_PALM_OIL.rows[2].mu - 35.99) < 1e-9, "Lee red palm oil must stay a separate dataset");
assert(Math.abs(context.HeatLossCargoes.choiOkosFatK(0) - 0.18071) < 1e-12, "Choi-Okos fat conductivity at 0 °C must be 0.18071 W/(m·K)");
assert(Math.abs(context.HeatLossCargoes.choiOkosFatK(10) - 0.17793185) < 1e-8, "Choi-Okos fat conductivity at 10 °C must be 0.17793 W/(m·K)");
assert(Math.abs(context.HeatLossCargoes.choiOkosFatK(15.7) - 0.17633242) < 1e-8, "Choi-Okos fat conductivity at 15.70 °C must be 0.17633 W/(m·K)");
assert(Math.abs(context.HeatLossCargoes.choiOkosFatK(25) - 0.17369807) < 1e-8, "Choi-Okos fat conductivity at 25 °C must be 0.17370 W/(m·K)");
assert(Math.abs(context.HeatLossCargoes.choiOkosFatK(38.67) - 0.16977012) < 1e-8, "Choi-Okos fat conductivity at 38.67 °C must be 0.16977 W/(m·K)");
assert(Math.abs(context.HeatLossCargoes.choiOkosFatIntegral(15.7, 38.67) / (38.67 - 15.7) - 0.17306688) < 1e-8, "Choi-Okos integral average from 15.70 °C to 38.67 °C must be 0.17307 W/(m·K)");
assert(context.HeatLossCargoes.choiOkosFatK(25) < 0.181, "Choi-Okos fat conductivity at 25 °C must stay below the opened Okafor palm-oil value 0.181");
assert(context.HeatLossCargoes.TALLOW_SOLID_LAMBDA === 0.181, "tallow solid conductivity 0.181 must stay a tallow value");
assert(palmOil.phaseFinding.indexOf("38.67") >= 0 && palmOil.phaseFinding.indexOf("APO") >= 0, "palm oil finding must use the APO melting-range end");
assert(palmOil.phaseFinding.indexOf("56.60") >= 0, "palm oil finding must keep Lee red palm oil separate");
assert(olein.phaseFinding.indexOf("23.0") >= 0 && olein.phaseFinding.indexOf("35.9") >= 0, "olein finding must name the olein slip point and say the palm-oil slip point is not applied");
assert(stearin.phaseFinding.indexOf("51.4") >= 0, "stearin finding must use the stearin slip point");
assert(olein.phaseFinding !== stearin.phaseFinding, "palm product choice must change the solidification finding");
assert(olein.totalKw == null && stearin.totalKw == null, "palm olein and palm stearin must not invent a tank total while their properties are missing");
assert(palmOil.surfaces.length > 0, "ordinary crude palm oil at 50 °C must list surfaces");
assert(palmOil.palmInterfaceC === 38.67, "ordinary crude palm oil must use the APO interface 38.67 °C");
assert(palmOil.palmReadyForDischarge === true, "the 50 °C palm calculation must be labelled ready for discharge");
const palmUllage = palmOil.surfaces.find(function (row) { return row.id === "port-ullage-dry" || row.id === "port-ullage-wet"; });
if (palmUllage) {
  assert(palmUllage.gasPath === true && palmUllage.solidLayerPath === false, "a palm ullage surface must stay on the gas path");
  assert(String(palmUllage.reason + palmUllage.phase).indexOf("solidification check") >= 0 || String(palmUllage.phase).indexOf("gas path") >= 0, "an ullage plate temperature must not start a palm solidification check");
}
const palmSide = palmOil.surfaces.find(function (row) { return row.id === "port-dry"; });
assert(palmSide && palmSide.status === "calculated" && palmSide.qKw > 0, "the palm air-side surface must calculate on the 50 °C ready-for-discharge case");
assert(palmSide.tInner > 38.67 && palmSide.solidLayer === false, "when the single-phase palm wall stays above the APO interface, the mushy thickness is not positive");
const palmBottom = palmOil.surfaces.find(function (row) { return row.id === "bottom"; });
assert(palmBottom && palmBottom.status === "calculated" && palmBottom.qKw > 0, "the default palm bottom must calculate when the mushy-layer temperature falls below 25 °C");
assert(palmBottom.tInner < 25 && palmBottom.deltaM > 0, "the default palm bottom must recalculate a wall below 25 °C and a positive mushy thickness");
assert(palmBottom.bottomMethod === "ashrae-fat" && String(palmBottom.phase).indexOf("ASHRAE general fat model") >= 0, "the default palm bottom must show the ASHRAE general fat model");
assert(String(palmBottom.phase).indexOf("not a palm-oil experimental verification") >= 0, "the default palm bottom must not be presented as a palm-oil experimental verification");
assert(palmOil.complete === true && palmOil.totalKw > 0, "the default 50 °C palm case must give a tank total when the bottom uses the ASHRAE general fat model and the deck uses conservative radiation");
assert(palmOil.palmBottomMethodUsed === "ashrae-fat" && palmOil.palmBottomModelLabel === "ASHRAE general fat model", "the default palm result must show that the bottom used the ASHRAE general fat model");
const palmOkaforOnly = context.HeatLossEngine.calculate({
  model: model, draft: 4.5, tAir: 15, tSea: 10, tFwd: 15, tAft: 15, windSpeed: 5, shipSpeed: 1.5,
  cargoId: "palm-oil", tCargo: 50, fill: 0.98, emissivity: 0.9, salinity: 35, lambdaSteel: 52, coilDistanceMm: 200,
  overrides: { palmProduct: "palm-oil", palmBottomModel: "okafor", palmDeckRadiation: "conservative" }
});
const palmOkaforBottom = palmOkaforOnly.surfaces.find(function (row) { return row.id === "bottom"; });
assert(palmOkaforBottom && palmOkaforBottom.status === "stopped" && String(palmOkaforBottom.reason).indexOf("Okafor-only path was selected") >= 0, "an explicitly selected Okafor-only path must stay separate and say it was selected");
assert(palmOkaforOnly.totalKw == null, "the Okafor-only path must not invent a tank total while the bottom is Unavailable");
const palmDeckDefault = palmOil.surfaces.find(function (row) { return row.id === "deck"; });
assert(palmDeckDefault && palmDeckDefault.status === "calculated" && palmDeckDefault.qKw > 0, "the default palm deck must calculate with the conservative radiation upper bound");
assert(palmDeckDefault.epsCargo === 1 && palmDeckDefault.radiativeUpperBound === true, "the default palm deck must use εcargo = 1 and must not copy crude-oil 0.95");
assert(String(palmDeckDefault.phase + palmOil.warnings.join(" ")).indexOf("0.95") >= 0, "the palm deck result must say crude-oil 0.95 was not copied");
assert(palmOil.palmBottomSelectionLabel.indexOf("Automatic") >= 0, "the default palm selection must stay the automatic path");
assert(palmOil.palmDeckRadiationLabel === "Conservative radiation, εcargo = 1", "the default palm deck label must be the conservative radiation option");
const palmAshrae = context.HeatLossEngine.calculate({
  model: model, draft: 4.5, tAir: 15, tSea: 10, tFwd: 15, tAft: 15, windSpeed: 5, shipSpeed: 1.5,
  cargoId: "palm-oil", tCargo: 50, fill: 0.98, emissivity: 0.9, salinity: 35, lambdaSteel: 52, coilDistanceMm: 200,
  overrides: { palmProduct: "palm-oil", palmBottomModel: "ashrae-fat", palmDeckRadiation: "conservative" }
});
const palmAshraeBottom = palmAshrae.surfaces.find(function (row) { return row.id === "bottom"; });
const palmAshraeDeck = palmAshrae.surfaces.find(function (row) { return row.id === "deck"; });
assert(palmAshraeBottom && palmAshraeBottom.status === "calculated" && palmAshraeBottom.qKw > 0, "the ASHRAE fat-property bottom must calculate on the 50 °C case");
assert(palmAshraeBottom.tInner < 25 && palmAshraeBottom.deltaM > 0, "the ASHRAE bottom must keep a wall below 25 °C and a positive mushy thickness");
assert(String(palmAshraeBottom.phase).indexOf("ASHRAE general fat model") >= 0, "the ASHRAE bottom result must be labelled as the ASHRAE general fat model");
assert(String(palmAshraeBottom.phase).indexOf("not a palm-oil sample measurement") >= 0, "the ASHRAE bottom result must not be presented as a measured palm-oil result");
assert(palmAshraeDeck && palmAshraeDeck.status === "calculated", "the ASHRAE case with conservative deck radiation must calculate the deck");
assert(palmAshrae.complete === true && palmAshrae.totalKw > 0, "the ASHRAE bottom with conservative deck radiation must give a tank total");
assert(palmAshrae.palmBottomModelLabel === "ASHRAE general fat model", "the ASHRAE case must show the ASHRAE general fat model label");
const palmReference = context.HeatLossEngine.palmAshraeBottomReference(0.1649);
assert(Math.abs(palmReference.qFlux - 145.69) < 0.02, "the ASHRAE reference case with stored liquid conductivity 0.1649 must give about 145.69 W/m2");
assert(Math.abs(palmReference.tInner - 15.827) < 0.002, "the ASHRAE reference case with stored liquid conductivity 0.1649 must give about 15.827 °C");
assert(Math.abs(palmReference.deltaM * 1000 - 28.68) < 0.02, "the ASHRAE reference case with stored liquid conductivity 0.1649 must give about 28.68 mm");
const palmSpectral = context.HeatLossEngine.calculate({
  model: model, draft: 4.5, tAir: 15, tSea: 10, tFwd: 15, tAft: 15, windSpeed: 5, shipSpeed: 1.5,
  cargoId: "palm-oil", tCargo: 50, fill: 0.98, emissivity: 0.9, salinity: 35, lambdaSteel: 52, coilDistanceMm: 200,
  overrides: { palmProduct: "palm-oil", palmBottomModel: "ashrae-fat", palmDeckRadiation: "spectral" }
});
const palmSpectralDeck = palmSpectral.surfaces.find(function (row) { return row.id === "deck"; });
assert(palmSpectralDeck && palmSpectralDeck.status === "stopped" && String(palmSpectralDeck.reason).indexOf("Figure 3") >= 0, "the spectral deck option must stay Unavailable while Figure 3 cannot be opened");
assert(palmSpectral.totalKw == null, "the spectral deck option must not invent a tank total while the deck is Unavailable");
assert(palmSpectral.palmDeckRadiationLabel === "Spectral model", "the spectral case must show the spectral label");
const palmCarriage = context.HeatLossEngine.calculate({
  model: model, draft: 4.5, tAir: 15, tSea: 10, tFwd: 15, tAft: 15, windSpeed: 5, shipSpeed: 1.5,
  cargoId: "palm-oil", tCargo: 35, fill: 0.98, emissivity: 0.9, salinity: 35, lambdaSteel: 52, coilDistanceMm: 200,
  overrides: { palmProduct: "palm-oil" }
});
assert(palmCarriage.complete === false && String(palmCarriage.reason).indexOf("32–40") >= 0, "palm carriage 35 °C must not run the liquid path");
assert(!palmCarriage.surfaces.length, "the 32–40 °C palm carriage stop must not calculate liquid-path surfaces");

const solids = model.solids.filter(function (s) { return s.role !== "outer" && s.role !== "inner" && s.kind !== "plate"; });
const cargoInterior = solids.filter(function (s) {
  const half = model.envelope.cargoBreadth / 2;
  const insideX = s.x > 0.05 && s.x < model.envelope.L - 0.05;
  const insideZ = Math.abs(s.z) < half - 0.02;
  const insideY = s.y > model.envelope.dbHeight + 0.02 && s.y < model.envelope.D - 0.02;
  return insideX && insideZ && insideY;
});
assert(cargoInterior.length === 0, "no structural member may remain inside the cargo volume");

const fwdMembers = model.solids.filter(function (s) { return s.group === "fwdBulkheadLongs" || s.group === "fwdBulkheadTrans"; });
const aftMembers = model.solids.filter(function (s) { return s.group === "aftBulkheadLongs" || s.group === "aftBulkheadTrans"; });
assert(fwdMembers.length > 0 && fwdMembers.every(function (s) { return s.x > model.envelope.L; }), "forward bulkhead members must be in the forward compartment");
assert(aftMembers.length > 0 && aftMembers.every(function (s) { return s.x < 0; }), "aft bulkhead members must be in the aft compartment");

const comparison = context.HeatLossEngine.compare({
  model: model,
  draft: 4.5,
  fill: 0.98,
  tAir: 15,
  tSea: 10,
  tFwd: 15,
  tAft: 15,
  windSpeed: 5,
  shipSpeed: 1.5,
  salinity: 35,
  lambdaSteel: 52,
  emissivity: 0.9,
  coilDistanceMm: 200,
  selectedCargoId: "crude-oil",
  overrides: {},
  molassesType: "",
  brix: NaN,
  customTemperatures: {}
});
assert(comparison.rows.length === 15, "the comparison must include all 15 cargoes");
const unloading = { tallow: 55, "palm-oil": 50, glycerol: 40, diethanolamine: 40, "propylene-glycol": 35, creosote: 35, molasses: 40, "sodium-hydroxide": 25, "crude-oil": 55, hfo: 60 };
comparison.rows.forEach(function (row) {
  if (unloading[row.cargoId] != null) {
    assert(row.tCargo === unloading[row.cargoId] && row.custom === false, row.cargoId + " must use its HeatlossTNO unloading temperature");
  } else {
    assert(row.tCargo == null && row.custom === false && row.totalAvailable === false, row.cargoId + " must stay unavailable without a sourced unloading temperature");
    assert(row.reasons.join(" ").indexOf("40") < 0 || row.cargoId === "pfad", row.cargoId + " must not reuse the old fatty-acid unloading temperature");
  }
  if (!row.totalAvailable) {
    assert(row.totalKw == null, row.cargoId + " must not turn a stopped calculation into a zero total");
  }
});
const molassesRow = comparison.rows.find(function (row) { return row.cargoId === "molasses"; });
assert(molassesRow && !molassesRow.totalAvailable && molassesRow.reasons.join(" ").indexOf("type and Brix") >= 0, "molasses without type and Brix must be unavailable and must say type and Brix are required");
const tallowRow = comparison.rows.find(function (row) { return row.cargoId === "tallow"; });
assert(tallowRow && tallowRow.surfaces.some(function (surface) { return surface.available; }), "the tallow comparison row must show a calculated surface");
assert(tallowRow && Number.isFinite(tallowRow.partialKw) && tallowRow.partialKw > 0, "the tallow comparison must show the main calculated-surface heat loss");
assert(tallowRow && Number.isFinite(tallowRow.sensitivityPartialKw) && tallowRow.sensitivityPartialKw > 0, "the tallow comparison must show the sensitivity heat loss");
assert(tallowRow && Math.abs(tallowRow.partialKw - tallowRow.sensitivityPartialKw) > 0.05, "the sensitivity viscosity must change the tallow heat loss");
if (!tallowRow.totalAvailable) assert(tallowRow.totalKw == null, "a stopped tallow total must not be given as zero");
const tallowUllage = tallowUnload.surfaces.find(function (row) { return row.id === "port-ullage-dry" || row.id === "port-ullage-wet"; });
assert(tallowUllage && tallowUllage.status === "calculated" && tallowUllage.solidLayerPath === false && tallowUllage.gasPath === true, "an ullage surface must not use the solid-layer path");
assert(String(tallowUllage.reason + tallowUllage.phase).indexOf("solid layer is indicated") < 0, "an ullage plate temperature must not start a tallow solidification check");
assert(tallowUnload.tallowSolidLambda === 0.181 && tallowUnload.tallowSolidLambdaOsb === false, "solid conductivity 0.181 must be recorded as not O-SB");
assert(String(tallowUnload.warnings.join(" ")).indexOf("not measured on Cavalcanti O-SB") >= 0 || String(tallowUnload.warnings.join(" ")).indexOf("not O-SB") >= 0, "the result must record that solid conductivity 0.181 is not an O-SB measurement");
const tallowDeck = tallowUnload.surfaces.find(function (row) { return row.id === "deck"; });
assert(tallowDeck && tallowDeck.status === "calculated" && tallowDeck.epsCargo === 1 && tallowDeck.radiativeUpperBound === true, "tallow deck radiation must use εcargo = 1 as an upper bound");
assert(String(tallowDeck.reason).indexOf("upper bound") >= 0 && String(tallowDeck.reason).indexOf("0.95") >= 0, "the tallow deck must state the radiative upper bound and must not copy crude-oil 0.95 as a measured tallow value");
assert(tallowUnload.interfaceSensitivity && tallowUnload.interfaceSensitivity.length === 2, "tallow must report the 40 °C and 50 °C interface scenarios");
assert(tallowUnload.interfaceSensitivity[0].outsideCavalcantiData === true, "the 40 °C scenario must be marked because the film temperature is outside the Cavalcanti data");
assert(comparison.rows.some(function (row) { return row.surfaces.some(function (surface) { return !surface.available; }); }), "a stopped surface must stay unavailable");

const heatUpEmpty = context.HeatLossEngine.heatUp({
  model: model,
  draft: 4.5,
  fill: 0.98,
  tAir: 15,
  tSea: 10,
  tFwd: 15,
  tAft: 15,
  windSpeed: 5,
  shipSpeed: 1.5,
  salinity: 35,
  lambdaSteel: 52,
  emissivity: 0.9,
  coilDistanceMm: 200,
  selectedCargoId: "crude-oil",
  overrides: {},
  molassesType: "",
  brix: NaN,
  boilerCapacityKw: NaN,
  sparePowerKw: NaN
});
assert(heatUpEmpty.rows.length === 15, "the heat-up table must include all 15 cargoes");
assert(heatUpEmpty.note.indexOf("Boiler capacity is required") >= 0, "an empty boiler capacity must not invent a boiler size");
heatUpEmpty.rows.forEach(function (row) {
  assert(row.hours == null, row.cargoId + " must not receive a heat-up time while boiler capacity is empty");
  if (!row.voyageAvailable) assert(row.heatUpAvailable === false && row.hours !== 0, row.cargoId + " must not give a stopped cargo a zero heat-up time");
});
const heatUpBoiler = context.HeatLossEngine.heatUp({
  model: model,
  draft: 4.5,
  fill: 0.98,
  tAir: 15,
  tSea: 10,
  tFwd: 15,
  tAft: 15,
  windSpeed: 5,
  shipSpeed: 1.5,
  salinity: 35,
  lambdaSteel: 52,
  emissivity: 0.9,
  coilDistanceMm: 200,
  selectedCargoId: "crude-oil",
  overrides: {},
  molassesType: "",
  brix: NaN,
  boilerCapacityKw: 2000,
  sparePowerKw: NaN
});
assert(heatUpBoiler.rows.length === 15, "the heat-up calculation must still include all 15 cargoes");
const tallowHeat = heatUpBoiler.rows.find(function (row) { return row.cargoId === "tallow"; });
assert(tallowHeat && tallowHeat.heatUpAvailable === false && tallowHeat.hours == null && tallowHeat.hours !== 0, "tallow heat-up must stay unavailable while the carriage temperature is outside the O-SB liquid range");
assert(String(tallowHeat.voyageReason + tallowHeat.latentNote).indexOf("50") >= 0, "tallow heat-up must name the liquid-range limit");
const crudeHeat = heatUpBoiler.rows.find(function (row) { return row.cargoId === "crude-oil"; });
assert(crudeHeat && crudeHeat.voyageAvailable === true && crudeHeat.massKg > 0 && crudeHeat.cp > 0, "crude oil heat-up must show voyage loss, mass, and specific heat when the voyage calculation finishes");
if (crudeHeat.spareKw > 0) assert(crudeHeat.heatUpAvailable === true && crudeHeat.hours > 0, "crude oil must receive a heat-up time when spare power covers the voyage loss");
else assert(crudeHeat.hours == null && crudeHeat.reason.indexOf("does not cover") >= 0, "a non-positive spare power must not invent a heat-up time");

console.log("heat-loss-check ok");
console.log("draft 2.0 wet/dry m", areasLow.liquidSplit.wet, areasLow.liquidSplit.dry);
console.log("draft 6.5 wet/dry m", areasHigh.liquidSplit.wet, areasHigh.liquidSplit.dry);
console.log("crude complete", crude.complete, "partialKw", crude.partialKw);
crude.surfaces.forEach(function (row) {
  console.log(row.id, row.status, row.qKw, row.reason || "");
});
console.log("example crude wind 5 complete", exampleCrude.complete, "totalKw", exampleCrude.totalKw);
exampleCrude.surfaces.forEach(function (row) {
  console.log("example", row.id, row.status, row.qKw);
});
console.log("valid crude wind 6.5 complete", validCrude.complete, "totalKw", validCrude.totalKw, "partialKw", validCrude.partialKw);
validCrude.surfaces.forEach(function (row) {
  console.log("valid", row.id, row.status, row.qKw, row.reason ? String(row.reason).slice(0, 180) : "");
});
console.log("glycerol side", glycerolSide.qKw);
console.log("palm 50 complete", palmOil.complete, "totalKw", palmOil.totalKw, "partialKw", palmOil.partialKw, "bottom", palmBottom.tInner, palmBottom.deltaM, palmBottom.qKw, palmOil.palmBottomModelLabel, "reason", palmOil.reason);
console.log("palm reference", palmReference.qFlux, palmReference.tInner, palmReference.deltaM * 1000, palmReference.lambdaLiquid);
console.log("palm okafor only", palmOkaforBottom && palmOkaforBottom.status, palmOkaforBottom && palmOkaforBottom.reason);
console.log("palm ashrae complete", palmAshrae.complete, "totalKw", palmAshrae.totalKw, "bottom", palmAshraeBottom && palmAshraeBottom.tInner, palmAshraeBottom && palmAshraeBottom.deltaM, palmAshraeBottom && palmAshraeBottom.qKw, "deck", palmAshraeDeck && palmAshraeDeck.qKw, palmAshrae.palmBottomModelLabel, palmAshrae.palmDeckRadiationLabel);
console.log("palm spectral deck", palmSpectralDeck && palmSpectralDeck.status, palmSpectralDeck && palmSpectralDeck.reason);
console.log("band fraction", palmAshrae.palmBandFraction);
palmOil.surfaces.forEach(function (row) {
  console.log("palm", row.id, row.status, row.qKw, row.tInner, row.deltaM, row.reason ? String(row.reason).slice(0, 220) : "");
});
console.log("APO film", 44.335, context.HeatLossCargoes.apoDensity(44.335), context.HeatLossCargoes.apoMu(44.335), context.HeatLossCargoes.apoMu(44.335) / context.HeatLossCargoes.apoDensity(44.335));
console.log("palm carriage", palmCarriage.reason);
