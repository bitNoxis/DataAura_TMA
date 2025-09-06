import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls";
import Particle from "./Particle";

// Particle type configuration (4 types with distinct colors and shapes)
type ShapeName = 'circle' | 'roundedSquare' | 'triangle' | 'diamond';

type TypeConfig = {
  id: number;
  color: number;
  shape: ShapeName;
  sizeMult: number;
  maxCount: number;
  texture: THREE.Texture | null;
};

const DEFAULT_COLORS: number[] = [0x59e3ff, 0xffc247, 0xb387ff, 0xff6fa0];

function makeShapeTexture(shape: ShapeName, size: number = 64): THREE.Texture {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, size, size);
  ctx.fillStyle = 'white';
  ctx.strokeStyle = 'white';
  ctx.lineWidth = Math.max(2, size * 0.06);
  const r = size * 0.42;
  const cx = size / 2;
  const cy = size / 2;
  ctx.beginPath();
  if (shape === 'circle') {
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
  } else if (shape === 'roundedSquare') {
    const rad = size * 0.18;
    const x = cx - r;
    const y = cy - r;
    const w = r * 2;
    const h = r * 2;
    ctx.moveTo(x + rad, y);
    ctx.lineTo(x + w - rad, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
    ctx.lineTo(x + w, y + h - rad);
    ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
    ctx.lineTo(x + rad, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
    ctx.lineTo(x, y + rad);
    ctx.quadraticCurveTo(x, y, x + rad, y);
    ctx.closePath();
    ctx.fill();
  } else if (shape === 'triangle') {
    const h = r * Math.sqrt(3);
    ctx.moveTo(cx, cy - r);
    ctx.lineTo(cx - h / 2, cy + r / 2);
    ctx.lineTo(cx + h / 2, cy + r / 2);
    ctx.closePath();
    ctx.fill();
  } else if (shape === 'diamond') {
    ctx.moveTo(cx, cy - r);
    ctx.lineTo(cx + r, cy);
    ctx.lineTo(cx, cy + r);
    ctx.lineTo(cx - r, cy);
    ctx.closePath();
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  tex.generateMipmaps = true;
  return tex;
}

const types: TypeConfig[] = [
  { id: 0, color: DEFAULT_COLORS[0], shape: 'circle',        sizeMult: 1.0, maxCount: 50, texture: null },
  { id: 1, color: DEFAULT_COLORS[1], shape: 'roundedSquare', sizeMult: 1.0, maxCount: 50, texture: null },
  { id: 2, color: DEFAULT_COLORS[2], shape: 'triangle',      sizeMult: 1.0, maxCount: 50, texture: null },
  { id: 3, color: DEFAULT_COLORS[3], shape: 'diamond',       sizeMult: 1.0, maxCount: 50, texture: null },
];

for (const t of types) {
  t.texture = makeShapeTexture(t.shape);
}

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(
  75,
  window.innerWidth / window.innerHeight,
  0.1,
  2000
);

const canvReference = document.getElementById("root") as HTMLCanvasElement;
const renderer = new THREE.WebGLRenderer({
  canvas: canvReference,
  alpha: true,
  antialias: true,
});
renderer.setClearColor(0x000000, 0);
renderer.setSize(window.innerWidth, window.innerHeight);

// Center anchor (no visible mesh)
const centerAnchor = new THREE.Object3D();
scene.add(centerAnchor);

// OrbitControls with constraints
const controls = new OrbitControls(camera, renderer.domElement);
controls.enablePan = false;
controls.minDistance = 40;
controls.maxDistance = 220;
controls.target.set(0, 0, 0);

camera.position.set(-75, -75, -75);
camera.lookAt(0, 0, 0);

// Nebula core as volumetric point cloud
const CORE_RADIUS = 12; // influences fade-in for stream particles too
const NEBULA_POINTS = 5000;
const nebulaGeometry = new THREE.BufferGeometry();
const basePositions = new Float32Array(NEBULA_POINTS * 3);
const phases = new Float32Array(NEBULA_POINTS);

function randomPointInSphere(r: number): THREE.Vector3 {
  // Proper volumetric distribution using radius^(1/3)
  const u = Math.random();
  const v = Math.random();
  const w = Math.random();
  const theta = 2 * Math.PI * u;
  const phi = Math.acos(2 * v - 1);
  const rr = r * Math.cbrt(w);
  const sinPhi = Math.sin(phi);
  return new THREE.Vector3(
    rr * sinPhi * Math.cos(theta),
    rr * sinPhi * Math.sin(theta),
    rr * Math.cos(phi)
  );
}

for (let i = 0; i < NEBULA_POINTS; i++) {
  const p = randomPointInSphere(CORE_RADIUS);
  basePositions[i * 3 + 0] = p.x;
  basePositions[i * 3 + 1] = p.y;
  basePositions[i * 3 + 2] = p.z;
  phases[i] = Math.random() * Math.PI * 2;
}
nebulaGeometry.setAttribute("position", new THREE.Float32BufferAttribute(basePositions.slice(), 3));

const nebulaMaterial = new THREE.PointsMaterial({
  color: 0xffffff,
  size: 0.8,
  transparent: true,
  opacity: 0.65,
  depthWrite: false,
  sizeAttenuation: true,
  blending: THREE.AdditiveBlending,
});
const nebulaPoints = new THREE.Points(nebulaGeometry, nebulaMaterial);
scene.add(nebulaPoints);

// Particle streams with pooling
let maxParticles = 200; // legacy overall cap (kept for compatibility)
let spawnRate = 60; // ms between spawn cycles (we spawn 4 per cycle)
let sizeMultiplier = 1.0; // global multiplier applied on top of per-type size

const particlePool: Particle[] = [];
const activeParticles: Particle[] = [];

function totalMaxParticles(): number {
  return types.reduce((sum, t) => sum + t.maxCount, 0);
}

function activeCountForType(typeId: number): number {
  let n = 0;
  for (const p of activeParticles) if (p.alive && p.typeId === typeId) n++;
  return n;
}

function getPooledParticle(): Particle | null {
  // Find an inactive particle in pool
  const p = particlePool.find((pp) => !pp.alive);
  if (p) return p;
  // Create new if under cap
  const poolCap = Math.max(maxParticles, totalMaxParticles());
  if (particlePool.length < poolCap) {
    const created = new Particle(centerAnchor, 1.0);
    particlePool.push(created);
    return created;
  }
  return null;
}

function spawnTypeParticle(t: TypeConfig) {
  // Respect legacy overall cap and per-type cap
  if (activeParticles.length >= Math.max(maxParticles, totalMaxParticles())) return;
  if (activeCountForType(t.id) >= t.maxCount) return;

  const spawnR = THREE.MathUtils.randFloat(CORE_RADIUS + 25, CORE_RADIUS + 45);
  const dir = randomPointInSphere(1).normalize();
  const at = dir.clone().multiplyScalar(spawnR);
  const toCenter = at.clone().multiplyScalar(-1).normalize();
  const speed = THREE.MathUtils.randFloat(14, 24); // units per second
  const tangential = new THREE.Vector3().crossVectors(toCenter, new THREE.Vector3(0, 1, 0)).normalize().multiplyScalar(THREE.MathUtils.randFloat(1, 3));
  const initialVel = toCenter.multiplyScalar(speed).add(tangential);

  const p = getPooledParticle();
  if (!p) return;
  if (!p.parent) scene.add(p);
  const size = THREE.MathUtils.lerp(0.9, 1.6, Math.random()) * sizeMultiplier * t.sizeMult;
  p.spawn(at, initialVel, t.color, size, t.texture, t.id);
  if (!activeParticles.includes(p)) activeParticles.push(p);
  // Micro pulse
  pulse = Math.min(0.35, pulse + 0.06);
}

// UI elements
const particleCountSlider = document.getElementById('particleCount') as HTMLInputElement;
const spawnRateSlider = document.getElementById('spawnRate') as HTMLInputElement;
const particleSizeSlider = document.getElementById('particleSize') as HTMLInputElement;
const backgroundToggle = document.getElementById('backgroundToggle') as HTMLInputElement;

const particleCountValue = document.getElementById('particleCountValue') as HTMLSpanElement;
const spawnRateValue = document.getElementById('spawnRateValue') as HTMLSpanElement;
const particleSizeValue = document.getElementById('particleSizeValue') as HTMLSpanElement;

particleCountSlider?.addEventListener('input', (e) => {
  maxParticles = parseInt((e.target as HTMLInputElement).value);
  particleCountValue && (particleCountValue.textContent = maxParticles.toString());
});

spawnRateSlider?.addEventListener('input', (e) => {
  spawnRate = parseInt((e.target as HTMLInputElement).value);
  spawnRateValue && (spawnRateValue.textContent = spawnRate.toString());
});

particleSizeSlider?.addEventListener('input', (e) => {
  sizeMultiplier = parseFloat((e.target as HTMLInputElement).value);
  particleSizeValue && (particleSizeValue.textContent = sizeMultiplier.toFixed(1));
});

backgroundToggle?.addEventListener('change', (e) => {
  const isWhiteBackground = (e.target as HTMLInputElement).checked;
  const body = document.body;
  body.style.backgroundImage = 'none';
  body.style.backgroundColor = isWhiteBackground ? '#ffffff' : '#000000';
});

// Helpers for per-type UI
function hexStringToNumber(hex: string): number {
  return parseInt(hex.replace('#','0x'));
}

function updateActiveParticlesAppearance(typeId: number, opts: { color?: number, texture?: THREE.Texture | null }) {
  for (const p of activeParticles) {
    if (p.typeId === typeId) {
      const mat = (p.material as THREE.PointsMaterial);
      if (opts.color !== undefined) mat.color.setHex(opts.color);
      if (opts.texture !== undefined) {
        mat.map = opts.texture;
        if (mat.map) mat.map.needsUpdate = true;
      }
    }
  }
}

// Bind per-type controls if present
for (const t of types) {
  const idx = t.id;
  const countSlider = document.getElementById(`type${idx}Count`) as HTMLInputElement | null;
  const countValue = document.getElementById(`type${idx}CountValue`) as HTMLSpanElement | null;
  const sizeSlider = document.getElementById(`type${idx}Size`) as HTMLInputElement | null;
  const sizeValue = document.getElementById(`type${idx}SizeValue`) as HTMLSpanElement | null;
  const colorInput = document.getElementById(`type${idx}Color`) as HTMLInputElement | null;
  const shapeSelect = document.getElementById(`type${idx}Shape`) as HTMLSelectElement | null;

  if (countSlider && countValue) {
    countSlider.value = t.maxCount.toString();
    countValue.textContent = t.maxCount.toString();
    countSlider.addEventListener('input', (e) => {
      t.maxCount = parseInt((e.target as HTMLInputElement).value);
      countValue.textContent = t.maxCount.toString();
    });
  }

  if (sizeSlider && sizeValue) {
    sizeSlider.value = t.sizeMult.toString();
    sizeValue.textContent = t.sizeMult.toFixed(1);
    sizeSlider.addEventListener('input', (e) => {
      t.sizeMult = parseFloat((e.target as HTMLInputElement).value);
      sizeValue.textContent = t.sizeMult.toFixed(1);
      // New spawns will use it; we keep existing sizes as-is for performance.
    });
  }

  if (colorInput) {
    // initialize color input as hex string
    const hex = '#' + t.color.toString(16).padStart(6, '0');
    colorInput.value = hex;
    colorInput.addEventListener('input', (e) => {
      const val = (e.target as HTMLInputElement).value;
      const col = hexStringToNumber(val);
      t.color = col;
      updateActiveParticlesAppearance(t.id, { color: col });
    });
  }

  if (shapeSelect) {
    shapeSelect.value = t.shape;
    shapeSelect.addEventListener('change', (e) => {
      const val = (e.target as HTMLSelectElement).value as ShapeName;
      t.shape = val;
      t.texture = makeShapeTexture(t.shape);
      updateActiveParticlesAppearance(t.id, { texture: t.texture });
    });
  }
}

// Animation state
let lastTime = performance.now();
let lastSpawnTime = performance.now();
let pulse = 0; // micro reaction

function animate() {
  requestAnimationFrame(animate);
  const now = performance.now();
  const dt = Math.min(0.05, (now - lastTime) / 1000); // clamp dt to 50ms
  lastTime = now;

  // Spawn one particle per type on schedule
  if (now - lastSpawnTime > spawnRate) {
    for (const t of types) spawnTypeParticle(t);
    lastSpawnTime = now;
  }

  // Update active particles and recycle dead ones
  for (let i = activeParticles.length - 1; i >= 0; i--) {
    const p = activeParticles[i];
    p.update(dt);
    if (!p.alive) {
      // hide from scene but keep in pool
      if (p.parent) scene.remove(p);
      activeParticles.splice(i, 1);
    }
  }

  // Nebula gentle pulsation and subtle swirl
  const positions = nebulaGeometry.getAttribute("position") as THREE.BufferAttribute;
  const t = now * 0.0015;
  const sizeBase = 0.75;
  pulse *= 0.90; // decay
  const pulseEffect = 1.0 + pulse * 0.7;
  nebulaMaterial.size = sizeBase * (1.0 + 0.06 * Math.sin(t * 1.7)) * pulseEffect;
  nebulaMaterial.opacity = 0.55 + 0.08 * Math.sin(t * 1.3 + 1.0) * pulseEffect * 0.5;

  for (let i = 0; i < NEBULA_POINTS; i++) {
    const i3 = i * 3;
    const bx = basePositions[i3 + 0];
    const by = basePositions[i3 + 1];
    const bz = basePositions[i3 + 2];
    const phase = phases[i];
    const swirl = 0.015 * Math.sin(t * 2.0 + phase);
    // rotate around Y a bit and apply tiny radial breathing
    const cosA = Math.cos(swirl);
    const sinA = Math.sin(swirl);
    const rx = cosA * bx - sinA * bz;
    const rz = sinA * bx + cosA * bz;
    const breathe = 1.0 + 0.02 * Math.sin(t * 1.2 + phase);
    positions.setXYZ(i, rx * breathe, by * breathe, rz * breathe);
  }
  positions.needsUpdate = true;

  controls.update();
  renderer.render(scene, camera);
}

animate();

// Handle resize
window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

// Cleanup/dispose on unload
window.addEventListener('beforeunload', () => {
  nebulaGeometry.dispose();
  nebulaMaterial.dispose();
  for (const p of particlePool) p.disposeResources();
  renderer.dispose();
});
