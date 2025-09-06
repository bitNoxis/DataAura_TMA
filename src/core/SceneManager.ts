// Three.js Scene Manager - handles scene setup, camera, renderer, and controls
// Provides clean separation of Three.js concerns from application logic

import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls";
import { ConfigManager, RenderConfig, ControlsConfig } from "../config/AppConfig";

export class SceneManager {
  public readonly scene: THREE.Scene;
  public readonly camera: THREE.PerspectiveCamera;
  public readonly renderer: THREE.WebGLRenderer;
  public readonly controls: OrbitControls;
  private configManager: ConfigManager;
  private canvasElement: HTMLCanvasElement;

  constructor(configManager: ConfigManager, canvasElement: HTMLCanvasElement) {
    this.configManager = configManager;
    this.canvasElement = canvasElement;
    
    // Initialize Three.js components
    this.scene = this.createScene();
    this.camera = this.createCamera();
    this.renderer = this.createRenderer();
    this.controls = this.createControls();
    
    // Setup event listeners
    this.setupEventListeners();
    
    // Listen for config changes
    this.setupConfigListeners();
  }

  private createScene(): THREE.Scene {
    return new THREE.Scene();
  }

  private createCamera(): THREE.PerspectiveCamera {
    const renderConfig = this.configManager.get('render');
    const camera = new THREE.PerspectiveCamera(
      renderConfig.cameraFOV,
      window.innerWidth / window.innerHeight,
      renderConfig.cameraNear,
      renderConfig.cameraFar
    );
    
    const [x, y, z] = renderConfig.initialCameraPosition;
    camera.position.set(x, y, z);
    camera.lookAt(0, 0, 0);
    
    return camera;
  }

  private createRenderer(): THREE.WebGLRenderer {
    const renderConfig = this.configManager.get('render');
    const renderer = new THREE.WebGLRenderer({
      canvas: this.canvasElement,
      alpha: true,
      antialias: renderConfig.antialias,
    });
    
    renderer.setClearColor(renderConfig.backgroundColor, renderConfig.backgroundAlpha);
    renderer.setSize(window.innerWidth, window.innerHeight);
    
    return renderer;
  }

  private createControls(): OrbitControls {
    const controlsConfig = this.configManager.get('controls');
    const controls = new OrbitControls(this.camera, this.renderer.domElement);
    
    controls.enablePan = controlsConfig.enablePan;
    controls.minDistance = controlsConfig.minDistance;
    controls.maxDistance = controlsConfig.maxDistance;
    
    const [x, y, z] = controlsConfig.target;
    controls.target.set(x, y, z);
    
    return controls;
  }

  private setupEventListeners(): void {
    // Handle window resize
    window.addEventListener('resize', this.onWindowResize.bind(this));
    
    // Handle cleanup on unload
    window.addEventListener('beforeunload', this.dispose.bind(this));
  }

  private setupConfigListeners(): void {
    // Listen for render config changes
    this.configManager.onChange('render', (renderConfig: RenderConfig) => {
      this.updateRenderConfig(renderConfig);
    });
    
    // Listen for controls config changes
    this.configManager.onChange('controls', (controlsConfig: ControlsConfig) => {
      this.updateControlsConfig(controlsConfig);
    });
  }

  private updateRenderConfig(config: RenderConfig): void {
    this.camera.fov = config.cameraFOV;
    this.camera.near = config.cameraNear;
    this.camera.far = config.cameraFar;
    this.camera.updateProjectionMatrix();
    
    this.renderer.setClearColor(config.backgroundColor, config.backgroundAlpha);
    
    const [x, y, z] = config.initialCameraPosition;
    this.camera.position.set(x, y, z);
  }

  private updateControlsConfig(config: ControlsConfig): void {
    this.controls.enablePan = config.enablePan;
    this.controls.minDistance = config.minDistance;
    this.controls.maxDistance = config.maxDistance;
    
    const [x, y, z] = config.target;
    this.controls.target.set(x, y, z);
  }

  private onWindowResize(): void {
    this.camera.aspect = window.innerWidth / window.innerHeight;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(window.innerWidth, window.innerHeight);
  }

  // Add object to scene
  addObject(object: THREE.Object3D): void {
    this.scene.add(object);
  }

  // Remove object from scene
  removeObject(object: THREE.Object3D): void {
    this.scene.remove(object);
  }

  // Create center anchor object
  createCenterAnchor(): THREE.Object3D {
    const centerAnchor = new THREE.Object3D();
    this.scene.add(centerAnchor);
    return centerAnchor;
  }

  // Render the scene
  render(): void {
    this.controls.update();
    this.renderer.render(this.scene, this.camera);
  }

  // Get screen dimensions
  getScreenDimensions(): { width: number; height: number } {
    return {
      width: window.innerWidth,
      height: window.innerHeight
    };
  }

  // Dispose of resources
  dispose(): void {
    this.controls.dispose();
    this.renderer.dispose();
    
    // Remove event listeners
    window.removeEventListener('resize', this.onWindowResize.bind(this));
    window.removeEventListener('beforeunload', this.dispose.bind(this));
  }
}