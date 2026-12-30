(function (root) {
  "use strict";

  const COLORS = {
    outer: 0x8ea0b5,
    inner: 0xc4a574,
    structure: 0x3d5a73,
    deep: 0xb85c38,
    transverse: 0x1f5f9a,
    longitudinal: 0x2f8a4e,
    deepTransverse: 0xb8431d,
    deepLongitudinal: 0x7a4aa8,
    cargo: 0xd7a441,
    wing: 0x3d7ea6,
    db: 0x2f6f8f,
    fwd: 0x5f8f6a,
    aft: 0x8f6a5f,
    grid: 0x1c3f66
  };

  function memberColor(solid) {
    if (solid.role === "outer") return COLORS.outer;
    if (solid.role === "inner") return COLORS.inner;
    if (solid.role === "deep" && solid.kind === "longitudinal") return COLORS.deepLongitudinal;
    if (solid.role === "deep") return COLORS.deepTransverse;
    if (solid.kind === "longitudinal") return COLORS.longitudinal;
    if (solid.kind === "transverse") return COLORS.transverse;
    return COLORS.structure;
  }

  function CargoViewer(canvas) {
    this.canvas = canvas;
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0xd9e4ef);
    this.camera = new THREE.PerspectiveCamera(45, 1, 0.1, 500);
    this.renderer = new THREE.WebGLRenderer({ canvas: canvas, antialias: true, preserveDrawingBuffer: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.target = new THREE.Vector3(0, 0, 0);
    this.radius = 40;
    this.theta = Math.PI * 0.28;
    this.phi = Math.PI * 0.38;
    this.group = new THREE.Group();
    this.scene.add(this.group);
    this.scene.add(new THREE.AmbientLight(0xffffff, 0.72));
    const key = new THREE.DirectionalLight(0xffffff, 0.85);
    key.position.set(30, 40, 20);
    this.scene.add(key);
    const fill = new THREE.DirectionalLight(0xd6e6f5, 0.35);
    fill.position.set(-20, 10, -25);
    this.scene.add(fill);
    this.grid = new THREE.GridHelper(120, 48, 0x9bb0c4, 0xc5d4e2);
    this.scene.add(this.grid);
    this.visibility = { outer: true, inner: true, structure: true, grid: true, volumes: false, region: "all" };
    this._cargoHalf = 6.5;
    this._framed = false;
    this._bind();
    this.resize();
    this._updateCamera();
    this._tick();
  }

  CargoViewer.prototype._bind = function () {
    const self = this;
    const canvas = this.canvas;
    let dragging = false;
    let mode = "orbit";
    let lastX = 0;
    let lastY = 0;
    let pinch = 0;

    function lockPage(event) {
      if (event.cancelable) event.preventDefault();
      event.stopPropagation();
      document.body.classList.add("view-lock");
    }

    function unlockPage() {
      dragging = false;
      pinch = 0;
      document.body.classList.remove("view-lock");
    }

    canvas.addEventListener("contextmenu", function (event) { event.preventDefault(); });
    canvas.addEventListener("pointerdown", function (event) {
      lockPage(event);
      canvas.setPointerCapture(event.pointerId);
      dragging = true;
      mode = event.button === 2 || event.shiftKey ? "pan" : "orbit";
      lastX = event.clientX;
      lastY = event.clientY;
    });
    canvas.addEventListener("pointermove", function (event) {
      if (!dragging) return;
      lockPage(event);
      const dx = event.clientX - lastX;
      const dy = event.clientY - lastY;
      lastX = event.clientX;
      lastY = event.clientY;
      if (mode === "pan") self._pan(dx, dy);
      else {
        self.theta -= dx * 0.008;
        self.phi = Math.min(Math.PI - 0.08, Math.max(0.08, self.phi - dy * 0.008));
      }
      self._updateCamera();
    });
    canvas.addEventListener("pointerup", unlockPage);
    canvas.addEventListener("pointercancel", unlockPage);
    canvas.addEventListener("lostpointercapture", unlockPage);
    canvas.addEventListener("wheel", function (event) {
      lockPage(event);
      self.radius = Math.min(180, Math.max(6, self.radius * (event.deltaY > 0 ? 1.08 : 0.92)));
      self._updateCamera();
      document.body.classList.remove("view-lock");
    }, { passive: false });

    canvas.addEventListener("touchstart", function (event) {
      lockPage(event);
      if (event.touches.length === 2) {
        const a = event.touches[0];
        const b = event.touches[1];
        pinch = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
      }
    }, { passive: false });
    canvas.addEventListener("touchmove", function (event) {
      lockPage(event);
      if (event.touches.length === 2) {
        const a = event.touches[0];
        const b = event.touches[1];
        const dist = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
        if (pinch > 0) {
          self.radius = Math.min(180, Math.max(6, self.radius * (pinch / dist)));
          self._updateCamera();
        }
        pinch = dist;
      }
    }, { passive: false });
    canvas.addEventListener("touchend", unlockPage, { passive: false });
    canvas.addEventListener("touchcancel", unlockPage, { passive: false });

    window.addEventListener("resize", function () { self.resize(); });
  };

  CargoViewer.prototype._pan = function (dx, dy) {
    const panSpeed = this.radius * 0.0018;
    const right = new THREE.Vector3();
    const up = new THREE.Vector3();
    this.camera.matrix.extractBasis(right, up, new THREE.Vector3());
    this.target.addScaledVector(right, -dx * panSpeed);
    this.target.addScaledVector(up, dy * panSpeed);
  };

  CargoViewer.prototype._updateCamera = function () {
    const sinPhi = Math.sin(this.phi);
    this.camera.position.set(
      this.target.x + this.radius * sinPhi * Math.sin(this.theta),
      this.target.y + this.radius * Math.cos(this.phi),
      this.target.z + this.radius * sinPhi * Math.cos(this.theta)
    );
    this.camera.lookAt(this.target);
  };

  CargoViewer.prototype.resize = function () {
    const width = this.canvas.clientWidth || 640;
    const height = this.canvas.clientHeight || 420;
    this.camera.aspect = width / Math.max(height, 1);
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height, false);
  };

  CargoViewer.prototype.setModel = function (model) {
    while (this.group.children.length) {
      const child = this.group.children[0];
      this.group.remove(child);
      if (child.geometry) child.geometry.dispose();
      if (child.material) child.material.dispose();
    }
    const env = model.envelope;
    this._cargoHalf = env.cargoBreadth / 2;
    this._cargoL = env.L;
    const xMin = env.xMin == null ? 0 : env.xMin;
    const xMax = env.xMax == null ? env.L : env.xMax;
    const totalLength = env.totalLength || env.L;
    this.grid.position.set((xMin + xMax) / 2, 0, 0);
    if (!this._framed) {
      this.target.set((xMin + xMax) / 2, env.D / 2, 0);
      this.radius = Math.max(totalLength, env.B, env.D) * 1.35;
      this.theta = Math.PI * 0.28;
      this.phi = Math.PI * 0.38;
      this._framed = true;
    }

    const self = this;
    model.solids.forEach(function (solid) {
      const geometry = new THREE.BoxGeometry(solid.sx, solid.sy, solid.sz);
      const transparent = solid.role === "outer" || solid.role === "inner";
      const material = new THREE.MeshLambertMaterial({
        color: memberColor(solid),
        transparent: transparent,
        opacity: solid.role === "outer" ? 0.22 : solid.role === "inner" ? 0.2 : 1,
        side: THREE.DoubleSide,
        depthWrite: !transparent
      });
      const mesh = new THREE.Mesh(geometry, material);
      mesh.position.set(solid.x, solid.y, solid.z);
      mesh.userData.role = solid.role;
      mesh.userData.kind = solid.kind;
      mesh.userData.group = solid.group;
      mesh.userData.region = solid.region;
      mesh.userData.band = solid.band;
      self.group.add(mesh);
    });

    function addVolume(sx, sy, sz, x, y, z, color, region, band) {
      const mesh = new THREE.Mesh(
        new THREE.BoxGeometry(sx, sy, sz),
        new THREE.MeshLambertMaterial({ color: color, transparent: true, opacity: 0.16, depthWrite: false })
      );
      mesh.position.set(x, y, z);
      mesh.userData.role = "volume";
      mesh.userData.region = region;
      mesh.userData.band = band;
      self.group.add(mesh);
    }
    addVolume(env.L * 0.98, env.cargoHeight * 0.96, env.cargoBreadth * 0.96, env.L / 2, env.dbHeight + env.cargoHeight / 2, 0, COLORS.cargo, "cargo", "hold");
    addVolume(env.L * 0.98, env.cargoHeight * 0.96, env.wingWidth * 0.9, env.L / 2, env.dbHeight + env.cargoHeight / 2, env.cargoBreadth / 2 + env.wingWidth / 2, COLORS.wing, "wingStarboard", "hold");
    addVolume(env.L * 0.98, env.cargoHeight * 0.96, env.wingWidth * 0.9, env.L / 2, env.dbHeight + env.cargoHeight / 2, -(env.cargoBreadth / 2 + env.wingWidth / 2), COLORS.wing, "wingPort", "hold");
    addVolume(env.L * 0.98, env.dbHeight * 0.9, env.B * 0.96, env.L / 2, env.dbHeight / 2, 0, COLORS.db, "bottom", "db");
    if (env.aftLength > 0) addVolume(env.aftLength * 0.96, env.D * 0.96, env.B * 0.96, -env.aftLength / 2, env.D / 2, 0, COLORS.aft, "aftComp", "hold");
    if (env.fwdLength > 0) addVolume(env.fwdLength * 0.96, env.D * 0.96, env.B * 0.96, env.L + env.fwdLength / 2, env.D / 2, 0, COLORS.fwd, "fwdComp", "hold");

    if (model.grid && model.grid.lines && model.grid.lines.length) {
      const positions = [];
      model.grid.lines.forEach(function (line) {
        positions.push(line.x1, line.y1, line.z1, line.x2, line.y2, line.z2);
      });
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
      const gridMesh = new THREE.LineSegments(
        geometry,
        new THREE.LineBasicMaterial({ color: COLORS.grid, transparent: true, opacity: 0.85 })
      );
      gridMesh.userData.role = "grid";
      gridMesh.userData.region = "cargo";
      gridMesh.userData.band = "hold";
      self.group.add(gridMesh);
    }

    this.applyVisibility();
    this._updateCamera();
  };

  CargoViewer.prototype._regionVisible = function (mesh, filter) {
    if (!filter || filter === "all") return true;
    const role = mesh.userData.role;
    const region = mesh.userData.region;
    const band = mesh.userData.band;
    const group = mesh.userData.group;
    if (role === "grid") return filter === "all" || filter === "cargo" || filter === "deck" || filter === "bottom";
    if (filter === "bottom") return band === "db" || region === "bottom";
    if (filter === "deck") return band === "deck" || region === "deck";
    if (filter === "cargo") {
      if (role === "grid") return true;
      if (group === "fwdBulkheadTrans" || group === "fwdBulkheadLongs" || group === "aftBulkheadTrans" || group === "aftBulkheadLongs") return false;
      if (region === "cargo" || group === "sideInnerHull") return true;
      if (band === "deck") return Math.abs(mesh.position.z) <= this._cargoHalf + 0.05;
      return false;
    }
    if (filter === "wingPort") return region === "wingPort";
    if (filter === "wingStarboard") return region === "wingStarboard";
    if (filter === "fwdComp") return region === "fwdComp" || group === "fwdBulkheadTrans" || group === "fwdBulkheadLongs" || (group === "endBulkheads" && mesh.position.x > this._cargoL / 2);
    if (filter === "aftComp") return region === "aftComp" || group === "aftBulkheadTrans" || group === "aftBulkheadLongs" || (group === "endBulkheads" && mesh.position.x < this._cargoL / 2);
    return true;
  };

  CargoViewer.prototype.applyVisibility = function () {
    const vis = this.visibility;
    const self = this;
    this.group.children.forEach(function (mesh) {
      const role = mesh.userData.role;
      let shown = self._regionVisible(mesh, vis.region);
      if (role === "outer") shown = shown && vis.outer;
      else if (role === "inner") shown = shown && vis.inner;
      else if (role === "structure" || role === "deep") shown = shown && vis.structure;
      else if (role === "grid") shown = shown && vis.grid;
      else if (role === "volume") shown = shown && vis.volumes;
      mesh.visible = shown;
    });
  };

  CargoViewer.prototype._tick = function () {
    const self = this;
    this.renderer.render(this.scene, this.camera);
    requestAnimationFrame(function () { self._tick(); });
  };

  root.CargoViewer = CargoViewer;
})(window);
