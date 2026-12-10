/**
 * Minimal THREE stub for the DOM smoke test. Records geometry traffic so
 * tests can assert on draw ranges and attribute sizes.
 */

export class BufferGeometry {
  static instances = [];
  constructor() {
    this.attributes = {};
    this.drawRange = { start: 0, count: Infinity };
    this.boundingSphere = null;
    BufferGeometry.instances.push(this);
  }
  setAttribute(name, attr) { this.attributes[name] = attr; return this; }
  getAttribute(name) { return this.attributes[name]; }
  setDrawRange(start, count) { this.drawRange = { start, count }; }
  computeBoundingSphere() { this.boundingSphere = { radius: 1.5 }; }
}

export class BufferAttribute {
  constructor(array, itemSize) {
    this.array = array;
    this.itemSize = itemSize;
    this.needsUpdate = false;
  }
  setXYZ() {}
}

export class Vector2 {
  constructor(x = 0, y = 0) { this.x = x; this.y = y; }
  set(x, y) { this.x = x; this.y = y; return this; }
}

export class Vector3 {
  constructor(x = 0, y = 0, z = 0) { this.x = x; this.y = y; this.z = z; }
  set(x, y, z) { this.x = x; this.y = y; this.z = z; return this; }
  copy(v) { this.x = v.x; this.y = v.y; this.z = v.z; return this; }
  clone() { return new Vector3(this.x, this.y, this.z); }
  lerp() { return this; }
}

export class Vector4 {
  constructor(x = 0, y = 0, z = 0, w = 0) { this.x = x; this.y = y; this.z = z; this.w = w; }
}

export class WebGLRenderer {
  constructor() { this.domElement = null; }
  setClearColor() {}
  setPixelRatio() {}
  setSize() {}
  render() {}
}

export class Scene {
  constructor() { this.children = []; }
  add(...objs) { this.children.push(...objs); }
}

export class PerspectiveCamera {
  constructor(fov, aspect, near, far) {
    this.fov = fov; this.aspect = aspect; this.near = near; this.far = far;
    this.position = new Vector3();
  }
  updateProjectionMatrix() {}
  lookAt() {}
}

export class Points {
  constructor(geometry, material) {
    this.geometry = geometry;
    this.material = material;
    this.visible = true;
  }
}

export class Mesh {
  constructor(geometry, material) {
    this.geometry = geometry;
    this.material = material;
    this.position = new Vector3();
    this.renderOrder = 0;
    this.visible = true;
  }
}

export class ShaderMaterial {
  constructor(opts = {}) { Object.assign(this, opts); }
}

export class PointsMaterial { constructor(opts = {}) { Object.assign(this, opts); } }
export class LineBasicMaterial { constructor(opts = {}) { Object.assign(this, opts); } }
export class LineSegments {
  constructor(geometry, material) { this.geometry = geometry; this.material = material; this.visible = true; }
}
export class SphereGeometry { constructor() {} }
export class Raycaster {
  constructor() { this.params = { Points: {} }; }
  setFromCamera() {}
  intersectObject() { return []; }
}

export const AdditiveBlending = 2;
export const BackSide = 1;
