import { Mesh, MeshBasicMaterial, Plane, ShaderMaterial, SphereGeometry, Vector3 } from "three";
import _ from "lodash";

const colors = [0xff9500, 0x00bc7f, 0xf856b3, 0x5f43e9];

class Particle extends Mesh {
  rotationSpeed: number;
  angle: Vector3;
  center: Mesh;

  constructor(center: Mesh, sizeMultiplier: number = 1.0) {
    const randomRadius = _.random(0.5, 1.2) * sizeMultiplier;
    const particleGeo = new SphereGeometry(randomRadius, 32, 32);
    const particleMaterial = new MeshBasicMaterial({ color: _.sample(colors) });
    super(particleGeo, particleMaterial);
    this.center = center;

    const plane = new Plane();
    const point = new Vector3();
    this.angle = new Vector3(
      Math.random(),
      Math.random(),
      Math.random()
    ).normalize();
    this.rotationSpeed = _.random(-0.002, 0.002);
    plane.normal.copy(this.angle);
    point.set(Math.random(), Math.random(), Math.random());
    plane.projectPoint(point, this.position);
    this.position.setLength(_.random(15, 50));
    this.position.applyAxisAngle(this.angle, Math.random() / 10);
    this.position.add(this.center.position);
  }

  render() {
    this.position.sub(this.center.position);
    this.position.applyAxisAngle(this.angle, this.rotationSpeed);
    this.position.add(this.center.position);
  }
}

export default Particle;
