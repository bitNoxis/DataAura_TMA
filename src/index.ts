import * as THREE from "three";
import _ from "lodash";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls";

import Particle from "./Particle";

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(
  75,
  window.innerWidth / window.innerHeight,
  0.1,
  1000
);

const canvReference = document.getElementById("root") as HTMLCanvasElement;
const renderer = new THREE.WebGLRenderer({
  canvas: canvReference,
  alpha: true,
});
renderer.setClearColor(0xff0000, 0);
renderer.setSize(window.innerWidth, window.innerHeight);


// Create a simple neutral 3D tetrahedron as the center object
const tetraGeom = new THREE.TetrahedronGeometry(10, 0);
const tetraMat = new THREE.MeshStandardMaterial({ color: 0x808080, metalness: 0.1, roughness: 0.8 });
const centerPoint = new THREE.Mesh(tetraGeom, tetraMat);
scene.add(centerPoint);
// Basic lighting for 3D shading
const ambientLight = new THREE.AmbientLight(0xffffff, 0.6);
scene.add(ambientLight);
const directionalLight = new THREE.DirectionalLight(0xffffff, 1.0);
directionalLight.position.set(50, 50, 50);
scene.add(directionalLight);
const controls = new OrbitControls(camera, renderer.domElement);

// Dynamic particle management
const moons: Particle[] = [];
let maxParticles = 100;
let spawnRate = 50;
let sizeMultiplier = 1.0;
let lastSpawnTime = 0;

camera.position.z = -75;
camera.position.x = -75;
camera.position.y = -75;

// Dynamic particle spawning and cleanup
function spawnParticle() {
  if (moons.length < maxParticles) {
    const moon = new Particle(centerPoint, sizeMultiplier);
    scene.add(moon);
    moons.push(moon);
  }
}

function cleanupExcessParticles() {
  while (moons.length > maxParticles) {
    const removedParticle = moons.pop();
    if (removedParticle) {
      scene.remove(removedParticle);
      removedParticle.geometry.dispose();
      (removedParticle.material as THREE.Material).dispose();
    }
  }
}

const animate = function () {
  requestAnimationFrame(animate);
  
  const currentTime = Date.now();
  
  // Spawn particles based on spawn rate
  if (currentTime - lastSpawnTime > spawnRate) {
    spawnParticle();
    lastSpawnTime = currentTime;
  }
  
  // Clean up excess particles if max count was reduced
  cleanupExcessParticles();
  
  controls.update();
  moons.forEach((m) => m.render());
  renderer.render(scene, camera);
};

// Event listeners for sliders
const particleCountSlider = document.getElementById('particleCount') as HTMLInputElement;
const spawnRateSlider = document.getElementById('spawnRate') as HTMLInputElement;
const particleSizeSlider = document.getElementById('particleSize') as HTMLInputElement;
const backgroundToggle = document.getElementById('backgroundToggle') as HTMLInputElement;

const particleCountValue = document.getElementById('particleCountValue') as HTMLSpanElement;
const spawnRateValue = document.getElementById('spawnRateValue') as HTMLSpanElement;
const particleSizeValue = document.getElementById('particleSizeValue') as HTMLSpanElement;

// Update max particles
particleCountSlider.addEventListener('input', (e) => {
  maxParticles = parseInt((e.target as HTMLInputElement).value);
  particleCountValue.textContent = maxParticles.toString();
});

// Update spawn rate
spawnRateSlider.addEventListener('input', (e) => {
  spawnRate = parseInt((e.target as HTMLInputElement).value);
  spawnRateValue.textContent = spawnRate.toString();
});

// Update particle size multiplier
particleSizeSlider.addEventListener('input', (e) => {
  sizeMultiplier = parseFloat((e.target as HTMLInputElement).value);
  particleSizeValue.textContent = sizeMultiplier.toFixed(1);
});

// Background toggle functionality
backgroundToggle.addEventListener('change', (e) => {
  const isWhiteBackground = (e.target as HTMLInputElement).checked;
  const body = document.body;
  
  if (isWhiteBackground) {
    // Set white background and ensure no background image
    body.style.backgroundColor = '#ffffff';
    body.style.backgroundImage = 'none';
  } else {
    // Set dark (black) background and ensure no background image
    body.style.backgroundColor = '#000000';
    body.style.backgroundImage = 'none';
  }
});

animate();
