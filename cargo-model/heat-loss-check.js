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

assert(areasLow.portLiquidWet.area > 0, "düşük draft ıslak alan üretmeli");
assert(areasLow.portLiquidDry.area > 0, "düşük draft kuru alan üretmeli");
assert(areasHigh.portLiquidWet.area > areasLow.portLiquidWet.area, "draft artınca ıslak alan artmalı");
assert(areasHigh.portLiquidDry.area < areasLow.portLiquidDry.area, "draft artınca kuru alan azalmalı");
assert(Math.abs((areasLow.portLiquidWet.area + areasLow.portLiquidDry.area) - model.envelope.L * model.envelope.cargoHeight) < 1e-6, "ıslak+kuru borda alanı kargo yüksekliğini vermeli");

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
  lambdaSteel: 52
});
assert(zero.complete === true, "eşit sıcaklıkta hesap tamamlanmalı");
assert(zero.totalKw === 0, "eşit sıcaklıkta toplam sıfır olmalı");
zero.surfaces.forEach(function (row) {
  assert(row.qKw === 0, row.label + " eşit sıcaklıkta sıfır olmalı");
});

const blocked = context.HeatLossEngine.calculate({
  model: model,
  draft: 4.5,
  tAir: 15,
  tSea: 10,
  cargoId: "palm-oil",
  tCargo: 35,
  fill: 1,
  emissivity: 0.9,
  salinity: 35,
  lambdaSteel: 52
});
assert(blocked.complete === false, "palm yağı eksik özellikle durmalı");
assert(blocked.totalKw == null, "eksik kargo toplam uydurmamalı");
assert(blocked.missing.indexOf("yoğunluk ρ") >= 0, "palm yağında yoğunluk eksik yazılmalı");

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
  lambdaSteel: 52
});
assert(crude.surfaces.length > 0, "ham petrol yüzey satırı üretmeli");
const side = crude.surfaces.find(function (row) { return row.id === "port-dry"; });
assert(side, "iskele kuru yüzey satırı olmalı");

const solids = model.solids.filter(function (s) { return s.role !== "outer" && s.role !== "inner" && s.kind !== "plate"; });
const cargoInterior = solids.filter(function (s) {
  const half = model.envelope.cargoBreadth / 2;
  const insideX = s.x > 0.05 && s.x < model.envelope.L - 0.05;
  const insideZ = Math.abs(s.z) < half - 0.02;
  const insideY = s.y > model.envelope.dbHeight + 0.02 && s.y < model.envelope.D - 0.02;
  return insideX && insideZ && insideY;
});
assert(cargoInterior.length === 0, "kargo hacmi içinde yapı elemanı kalmamalı");

const fwd = model.solids.filter(function (s) { return s.group === "fwdBulkheadLongs" || s.group === "fwdBulkheadTrans"; });
const aft = model.solids.filter(function (s) { return s.group === "aftBulkheadLongs" || s.group === "aftBulkheadTrans"; });
assert(fwd.length > 0 && fwd.every(function (s) { return s.x > model.envelope.L; }), "baş perde elemanları baş kompartmanda olmalı");
assert(aft.length > 0 && aft.every(function (s) { return s.x < 0; }), "kıç perde elemanları kıç kompartmanda olmalı");

console.log("heat-loss-check ok");
console.log("draft 2.0 ıslak/kuru m", areasLow.liquidSplit.wet, areasLow.liquidSplit.dry);
console.log("draft 6.5 ıslak/kuru m", areasHigh.liquidSplit.wet, areasHigh.liquidSplit.dry);
console.log("crude complete", crude.complete, "partialKw", crude.partialKw);
crude.surfaces.forEach(function (row) {
  console.log(row.id, row.status, row.qKw, row.reason || "");
});
