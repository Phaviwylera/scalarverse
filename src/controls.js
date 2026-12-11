/**
 * Scalarverse — orbit / fly camera controls.
 * Drag to orbit, wheel to zoom (with inertia), smooth fly-to for
 * star located by scalar. Click detection is separated from drag.
 */
import * as THREE from 'three';

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

export class OrbitControls {
  constructor(camera, dom, opts = {}) {
    this.camera = camera;
    this.dom = dom;
    this.target = new THREE.Vector3(0, 0, 0);
    this.desiredTarget = this.target.clone();
    this.yaw = 0.72;
    this.pitch = 0.32;
    this.distance = 3.15;
    this.desiredDistance = 3.15;
    this.autoRotate = true;
    this.dragging = false;
    this.moved = 0;
    this.yawVel = 0;
    this.pitchVel = 0;
    this.onZoom = opts.onZoom || (() => {});
    this.onClick = opts.onClick || (() => {});

    dom.addEventListener('pointerdown', (e) => {
      this.dragging = true;
      this.moved = 0;
      this.lastX = e.clientX;
      this.lastY = e.clientY;
      this.yawVel = 0;
      this.pitchVel = 0;
      dom.setPointerCapture(e.pointerId);
    });
    dom.addEventListener('pointermove', (e) => {
      if (!this.dragging) return;
      const dx = e.clientX - this.lastX;
      const dy = e.clientY - this.lastY;
      this.lastX = e.clientX;
      this.lastY = e.clientY;
      this.moved += Math.abs(dx) + Math.abs(dy);
      this.yaw -= dx * 0.005;
      this.pitch = clamp(this.pitch + dy * 0.005, -1.35, 1.35);
      this.yawVel = -dx * 0.25;
      this.pitchVel = dy * 0.25;
    });
    const up = (e) => {
      if (!this.dragging) return;
      this.dragging = false;
      // 8px of pointer travel still counts as a click — a tight tap on a
      // small sprite should land, not silently turn into an orbit.
      if (this.moved < 8) this.onClick(e.clientX, e.clientY);
    };
    dom.addEventListener('pointerup', up);
    dom.addEventListener('pointercancel', () => { this.dragging = false; });
    dom.addEventListener('wheel', (e) => {
      e.preventDefault();
      const factor = Math.exp(e.deltaY * 0.0011);
      // Floor 0.05 (was 0.22): the old floor bottomed out long before a star
      // could fill the view — zoom-in felt "stuck" one notch short of the
      // points. The renderer caps sprite size and the camera near plane
      // follows the distance, so closing to 0.05 is safe.
      this.desiredDistance = clamp(this.desiredDistance * factor, 0.05, 32);
      this.onZoom(factor);
    }, { passive: false });
  }

  update(dt) {
    if (this.autoRotate && !this.dragging) this.yaw += dt * 0.045;
    this.yaw += this.yawVel * dt;
    this.pitch = clamp(this.pitch + this.pitchVel * dt, -1.35, 1.35);
    const decay = Math.exp(-dt * 4);
    this.yawVel *= decay;
    this.pitchVel *= decay;

    const lerp = 1 - Math.exp(-dt * 5);
    this.distance += (this.desiredDistance - this.distance) * lerp;
    this.target.lerp(this.desiredTarget, lerp);

    const cp = Math.cos(this.pitch);
    this.camera.position.set(
      this.target.x + this.distance * cp * Math.sin(this.yaw),
      this.target.y + this.distance * Math.sin(this.pitch),
      this.target.z + this.distance * cp * Math.cos(this.yaw));
    this.camera.lookAt(this.target);
  }

  zoomBy(factor) {
    this.desiredDistance = clamp(this.desiredDistance * factor, 0.05, 32);
  }

  flyTo(pos, dist = 1.15) {
    this.desiredTarget.copy(pos);
    this.desiredDistance = dist;
  }

  reset() {
    this.desiredTarget.set(0, 0, 0);
    this.desiredDistance = 3.15;
    this.yaw = 0.72;
    this.pitch = 0.32;
  }
}
