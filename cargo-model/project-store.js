(function (root) {
  "use strict";

  const STORE_KEY = "cargoModelProject";
  const GEOMETRY_KEY = "cargoModelState";
  const FORMAT = "cargo-model-project";
  const VERSION = 1;
  const FILE_NAME = "cargo-model-project.json";

  const HEAT_DEFAULTS = {
    draft: "4.50",
    tAir: "15",
    tSea: "10",
    fill: "98",
    tFwd: "15",
    tAft: "15",
    windSpeed: "5",
    shipSpeed: "1.5",
    cargoId: "crude-oil",
    tCargo: "",
    tCargoAuto: true,
    molassesType: "",
    brix: "",
    palmProduct: "",
    palmBottomModel: "okafor",
    palmDeckRadiation: "conservative",
    rho: "",
    beta: "",
    viscosityCs: "",
    coilDistanceMm: "200",
    emissivity: "0.90",
    lambdaSteel: "52",
    salinity: "35",
    boilerCapacityKw: "",
    sparePowerKw: "",
    customTemperatures: {}
  };

  function clone(value) {
    return JSON.parse(JSON.stringify(value));
  }

  function readJson(key) {
    try {
      return JSON.parse(root.localStorage.getItem(key) || "null");
    } catch (err) {
      return null;
    }
  }

  function defaultGeometry() {
    return root.CargoModel ? root.CargoModel.clone(root.CargoModel.DEFAULTS) : null;
  }

  function defaultView() {
    return {
      filter: "all",
      outer: true,
      inner: true,
      structure: true,
      grid: true,
      volumes: false
    };
  }

  function mergeGeometry(saved) {
    const geometry = defaultGeometry() || {};
    if (!saved || typeof saved !== "object") return geometry;
    Object.keys(saved).forEach(function (key) {
      if (key === "members" || key === "view") return;
      geometry[key] = saved[key];
    });
    if (saved.members && typeof saved.members === "object" && geometry.members) {
      Object.keys(saved.members).forEach(function (id) {
        if (!geometry.members[id] || !saved.members[id] || typeof saved.members[id] !== "object") return;
        Object.keys(saved.members[id]).forEach(function (field) {
          geometry.members[id][field] = saved.members[id][field];
        });
      });
    }
    geometry.deckMembers = "above";
    return geometry;
  }

  function mergeHeatLoss(saved) {
    const heat = clone(HEAT_DEFAULTS);
    if (!saved || typeof saved !== "object") return heat;
    Object.keys(HEAT_DEFAULTS).forEach(function (key) {
      if (key === "customTemperatures" || saved[key] == null) return;
      heat[key] = key === "tCargoAuto" ? !!saved[key] : String(saved[key]);
    });
    heat.customTemperatures = {};
    if (saved.customTemperatures && typeof saved.customTemperatures === "object") {
      Object.keys(saved.customTemperatures).forEach(function (id) {
        if (saved.customTemperatures[id] == null || saved.customTemperatures[id] === "") return;
        heat.customTemperatures[id] = String(saved.customTemperatures[id]);
      });
    }
    return heat;
  }

  function mergeView(saved) {
    const view = defaultView();
    if (!saved || typeof saved !== "object") return view;
    if (typeof saved.filter === "string") view.filter = saved.filter;
    ["outer", "inner", "structure", "grid", "volumes"].forEach(function (key) {
      if (typeof saved[key] === "boolean") view[key] = saved[key];
    });
    return view;
  }

  function emptyProject() {
    return {
      format: FORMAT,
      version: VERSION,
      projectName: "Project",
      geometry: defaultGeometry(),
      heatLoss: clone(HEAT_DEFAULTS),
      view: defaultView()
    };
  }

  function normalize(raw) {
    const project = emptyProject();
    if (!raw || typeof raw !== "object") return project;
    if (typeof raw.projectName === "string") project.projectName = raw.projectName;
    project.geometry = mergeGeometry(raw.geometry);
    project.heatLoss = mergeHeatLoss(raw.heatLoss);
    project.view = mergeView(raw.view);
    return project;
  }

  function load() {
    const saved = readJson(STORE_KEY);
    if (saved && typeof saved === "object" && saved.format === FORMAT) return normalize(saved);
    const legacy = readJson(GEOMETRY_KEY);
    const project = emptyProject();
    if (legacy && typeof legacy === "object") project.geometry = mergeGeometry(legacy);
    return project;
  }

  function save(project) {
    const next = normalize(project);
    try {
      root.localStorage.setItem(STORE_KEY, JSON.stringify(next));
      root.localStorage.setItem(GEOMETRY_KEY, JSON.stringify(next.geometry));
    } catch (err) { /* the page still calculates if browser storage is unavailable */ }
    return next;
  }

  function validateFile(text) {
    let parsed;
    try {
      parsed = JSON.parse(text);
    } catch (err) {
      return { ok: false, reason: "The file is not JSON. A cargo-model project file was not read." };
    }
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return { ok: false, reason: "The file is not a cargo-model project file. The top level must be a project object." };
    }
    if (parsed.format !== FORMAT) {
      return { ok: false, reason: "The file is not a cargo-model project file. The format marker cargo-model-project is missing." };
    }
    if (parsed.version !== VERSION) {
      return { ok: false, reason: "The file is not this cargo-model project version. Version " + VERSION + " was expected." };
    }
    if (!parsed.geometry || typeof parsed.geometry !== "object" || Array.isArray(parsed.geometry)) {
      return { ok: false, reason: "The cargo-model project file is missing geometry inputs." };
    }
    if (!parsed.heatLoss || typeof parsed.heatLoss !== "object" || Array.isArray(parsed.heatLoss)) {
      return { ok: false, reason: "The cargo-model project file is missing heat-loss inputs." };
    }
    if (typeof parsed.projectName !== "string") {
      return { ok: false, reason: "The cargo-model project file is missing the project name." };
    }
    return { ok: true, project: normalize(parsed) };
  }

  root.CargoProjectStore = {
    STORE_KEY: STORE_KEY,
    GEOMETRY_KEY: GEOMETRY_KEY,
    FORMAT: FORMAT,
    VERSION: VERSION,
    FILE_NAME: FILE_NAME,
    HEAT_DEFAULTS: HEAT_DEFAULTS,
    load: load,
    save: save,
    normalize: normalize,
    validateFile: validateFile,
    defaultHeatLoss: function () { return clone(HEAT_DEFAULTS); }
  };
})(typeof window !== "undefined" ? window : globalThis);
