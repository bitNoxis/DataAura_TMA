import { BufferGeometry, Float32BufferAttribute, Object3D, Points, PointsMaterial, Vector3, Texture, AdditiveBlending } from "three";
import _ from "lodash";

// Stream color palette will be controlled by caller; keep default white.

class Particle extends Points {
  velocity: Vector3;
  opacity: number;
  alive: boolean;
  center: Object3D;
  radiusFadeIn: number;
  typeId: number;

  constructor(center: Object3D, size: number = 1.0, color: number = 0xffffff) {
    const geo = new BufferGeometry();
    // single vertex at origin; we'll position the whole Points object.
    geo.setAttribute("position", new Float32BufferAttribute([0, 0, 0], 3));
    const mat = new PointsMaterial({ size, color, transparent: true, opacity: 1.0, depthWrite: false, sizeAttenuation: true });
    mat.blending = AdditiveBlending;
    mat.alphaTest = 0.3;
    super(geo, mat);
    this.center = center;
    this.velocity = new Vector3();
    this.opacity = 1.0;
    this.alive = false;
    this.radiusFadeIn = 12; // start fading when within this radius of center
    this.typeId = -1;
  }

  spawn(at: Vector3, initialVelocity: Vector3, color: number, size: number, map: Texture | null, typeId: number) {
    const mat = (this.material as PointsMaterial);
    mat.color.setHex(color);
    mat.size = size;
    mat.map = map || null;
    if (mat.map) mat.map.needsUpdate = true;
    this.typeId = typeId;
    this.position.copy(at);
    this.velocity.copy(initialVelocity);
    this.opacity = 1.0;
    mat.opacity = this.opacity;
    this.alive = true;
  }

  update(dt: number) {
    if (!this.alive) return;
    // Accelerate slightly toward center
    const toCenter = new Vector3().subVectors(this.center.position, this.position);
    const dist = toCenter.length();
    if (dist > 0.0001) {
      toCenter.normalize();
      // gentle attraction toward center
      this.velocity.addScaledVector(toCenter, 4.0 * dt);
    }
    // slight swirl component
    const swirl = new Vector3(-toCenter.y, toCenter.x, toCenter.z).multiplyScalar(0.5 * dt);
    this.velocity.add(swirl);

    // Inside the core radius, damp movement and prevent outward motion to avoid any 'bounce'
    if (dist < this.radiusFadeIn) {
      // damp overall speed
      this.velocity.multiplyScalar(0.6);
      // remove outward radial component
      const outward = this.position.clone().sub(this.center.position).normalize();
      const radialSpeed = this.velocity.dot(outward);
      if (radialSpeed > 0) {
        this.velocity.addScaledVector(outward, -radialSpeed);
      }
    }

    // Integrate position
    this.position.addScaledVector(this.velocity, dt);

    // Recompute distance after integration for correct fade/removal
    const distAfter = this.position.distanceTo(this.center.position);

    // Fade out when entering core radius (based on post-integration distance)
    if (distAfter < this.radiusFadeIn) {
      this.opacity = Math.max(0, Math.min(1, distAfter / this.radiusFadeIn));
      (this.material as PointsMaterial).opacity = this.opacity;
    }

    // Recycle if fully faded or actually reached very close to center
    if (this.opacity <= 0.02 || distAfter < 1.5) {
      this.alive = false;
      // Hide without disposing (pooling)
      (this.material as PointsMaterial).opacity = 0.0;
    }
  }

  disposeResources() {
    this.geometry.dispose();
    (this.material as PointsMaterial).dispose();
  }
}

export default Particle;
