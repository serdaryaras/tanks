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
const areasLow = context.HeatLossEngine.areasFromModel(model, 2.0, 1);
const areasHigh = context.HeatLossEngine.areasFromModel(model, 6.5, 1);

function assert(cond, message) {
  if (!cond) throw new Error(message);
}

assert(areasLow.portLiquidWet.area > 0, "low draft must produce a wet area");
assert(areasLow.portLiquidDry.area > 0, "low draft must produce a dry area");
assert(areasHigh.portLiquidWet.area > areasLow.portLiquidWet.area, "wet area must increase when draft increases");
assert(areasHigh.portLiquidDry.area < areasLow.portLiquidDry.area, "dry area must decrease when draft increases");
assert(Math.abs((areasLow.portLiquidWet.area + areasLow.portLiquidDry.area) - model.envelope.L * model.envelope.cargoHeight) < 1e-6, "wet plus dry side area must equal the cargo height");

const html = fs.readFileSync(path.join(dir, "isi-kaybi.html"), "utf8");
assert(html.indexOf('value="0.90"') >= 0, "emissivity field must be prefilled");
assert(html.indexOf('id="coilDistanceMm"') >= 0 && html.indexOf('value="200"') >= 0, "coil distance must default to 200 mm");
assert(html.indexOf("BS 5422") >= 0, "emissivity source must be shown");
assert(html.indexOf("lang=\"en\"") >= 0, "heat-loss page must be English");

const zero = context.HeatLossEngine.calculate({
  model: model,
  draft: 4.5,
  tAir: 20,
  tSea: 20,
  cargoId: "crude-oil",
  tCargo: 20,
  fill: 1,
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
assert(ids.length === 11, "eleven cargoes must be listed");
["tallow", "palm-oil", "fatty-acids", "glycerol", "diethanolamine", "propylene-glycol", "creosote", "molasses", "sodium-hydroxide", "crude-oil", "hfo"].forEach(function (id) {
  assert(ids.indexOf(id) >= 0, id + " must be listed");
  assert(context.HeatLossCargoes.phaseOf(id), id + " must have a phase finding");
});

const tallow = context.HeatLossEngine.calculate({
  model: model,
  draft: 4.5,
  tAir: 15,
  tSea: 10,
  cargoId: "tallow",
  tCargo: 45,
  fill: 1,
  emissivity: 0.9,
  salinity: 35,
  lambdaSteel: 52,
  coilDistanceMm: 200
});
assert(tallow.complete === false, "tallow must stay blocked while Newtonian viscosity is missing");
assert(tallow.totalKw == null, "a blocked cargo must not invent a tank total");
assert(tallow.missing.join(" ").indexOf("viscosity") >= 0, "tallow must name the missing viscosity");

const glycerol = context.HeatLossEngine.calculate({
  model: model,
  draft: 4.5,
  tAir: 15,
  tSea: 10,
  cargoId: "glycerol",
  tCargo: 25,
  fill: 1,
  emissivity: 0.9,
  salinity: 35,
  lambdaSteel: 52,
  coilDistanceMm: 200
});
assert(glycerol.surfaces.length > 0, "glycerol must produce surface rows");
const glycerolSide = glycerol.surfaces.find(function (row) { return row.id === "port-dry"; });
assert(glycerolSide && glycerolSide.status === "calculated" && glycerolSide.qKw > 0, "glycerol side must calculate");

const crude = context.HeatLossEngine.calculate({
  model: model,
  draft: 4.5,
  tAir: 15,
  tSea: 10,
  cargoId: "crude-oil",
  tCargo: 45,
  fill: 1,
  emissivity: 0.9,
  salinity: 35,
  lambdaSteel: 52,
  coilDistanceMm: 200
});
assert(crude.surfaces.length > 0, "crude oil must produce surface rows");
const side = crude.surfaces.find(function (row) { return row.id === "port-dry"; });
assert(side && side.status === "calculated" && side.qKw > 0, "port dry surface must calculate");
const fwd = crude.surfaces.find(function (row) { return row.id === "forward"; });
assert(fwd && fwd.status === "calculated", "forward end must calculate at the default draft");
assert(crude.phaseFinding.indexOf("pour point") >= 0, "crude oil must state the wax check");
const bottom = crude.surfaces.find(function (row) { return row.id === "bottom"; });
assert(bottom && bottom.status === "stopped", "bottom must stop when outer-film Ra is outside the sourced range");
assert(String(bottom.reason).indexOf("Rayleigh") >= 0, "bottom stop must name the Rayleigh range");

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

console.log("heat-loss-check ok");
console.log("draft 2.0 wet/dry m", areasLow.liquidSplit.wet, areasLow.liquidSplit.dry);
console.log("draft 6.5 wet/dry m", areasHigh.liquidSplit.wet, areasHigh.liquidSplit.dry);
console.log("crude complete", crude.complete, "partialKw", crude.partialKw);
crude.surfaces.forEach(function (row) {
  console.log(row.id, row.status, row.qKw, row.reason || "");
});
console.log("glycerol side", glycerolSide.qKw);
