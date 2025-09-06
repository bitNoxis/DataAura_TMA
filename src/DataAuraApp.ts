// DataAura Application - Main coordinator that brings all modules together
// Provides clean, modular architecture with easy extensibility

import { ConfigManager, DEFAULT_CONFIG } from "./config/AppConfig";
import { SceneManager } from "./core/SceneManager";
import { TextureGenerator } from "./utils/TextureGenerator";
import { ParticleSystem } from "./systems/ParticleSystem";
import { NebulaSystem } from "./effects/NebulaSystem";
import { ControlsManager } from "./ui/ControlsManager";

export class DataAuraApp {
  // Core systems
  private configManager: ConfigManager;
  private sceneManager: SceneManager;
  private textureGenerator: TextureGenerator;
  private particleSystem: ParticleSystem;
  private nebulaSystem: NebulaSystem;
  private controlsManager: ControlsManager;
  
  // Animation state
  private isRunning: boolean = false;
  private lastTime: number = 0;
  private animationFrameId: number | null = null;
  
  constructor(canvasElement: HTMLCanvasElement) {
    // Initialize core systems in dependency order
    this.configManager = new ConfigManager(DEFAULT_CONFIG);
    this.sceneManager = new SceneManager(this.configManager, canvasElement);
    this.textureGenerator = new TextureGenerator();
    
    // Create center anchor for particles
    const centerAnchor = this.sceneManager.createCenterAnchor();
    
    // Initialize particle and nebula systems
    this.particleSystem = new ParticleSystem(this.configManager, this.textureGenerator, centerAnchor);
    this.nebulaSystem = new NebulaSystem(this.configManager);
    
    // Initialize UI controls
    this.controlsManager = new ControlsManager(this.configManager, this.textureGenerator);
    
    // Setup system dependencies
    this.setupSystemDependencies();
    
    // Setup configuration listeners for cross-system coordination
    this.setupConfigurationListeners();
  }
  
  private setupSystemDependencies(): void {
    // Inject scene manager into systems that need it
    this.particleSystem.setSceneManager(this.sceneManager);
    this.nebulaSystem.setSceneManager(this.sceneManager);
  }
  
  private setupConfigurationListeners(): void {
    // Listen for particle type changes to regenerate textures if needed
    this.configManager.get('particleTypes').forEach(type => {
      this.configManager.onParticleTypeChange(type.id, (newConfig) => {
        // Texture generation is handled automatically by the particle system
        // through its own config listeners, no additional coordination needed
      });
    });
  }
  
  /**
   * Start the application
   */
  start(): void {
    if (this.isRunning) return;
    
    this.isRunning = true;
    this.lastTime = performance.now();
    this.animate();
    
    console.log('DataAura application started');
  }
  
  /**
   * Stop the application
   */
  stop(): void {
    if (!this.isRunning) return;
    
    this.isRunning = false;
    if (this.animationFrameId !== null) {
      cancelAnimationFrame(this.animationFrameId);
      this.animationFrameId = null;
    }
    
    console.log('DataAura application stopped');
  }
  
  /**
   * Main animation loop
   */
  private animate(): void {
    if (!this.isRunning) return;
    
    this.animationFrameId = requestAnimationFrame(() => this.animate());
    
    const currentTime = performance.now();
    const deltaTime = Math.min(0.05, (currentTime - this.lastTime) / 1000); // Clamp to 50ms max
    this.lastTime = currentTime;
    
    // Update all systems
    this.update(deltaTime, currentTime);
    
    // Render the scene
    this.render();
  }
  
  /**
   * Update all systems
   */
  private update(deltaTime: number, currentTime: number): void {
    // Update particle system (includes spawning and lifecycle management)
    this.particleSystem.update(deltaTime, currentTime);
    
    // Update nebula system with pulse effect from particle system
    const pulseIntensity = this.particleSystem.getPulse();
    this.nebulaSystem.update(currentTime, pulseIntensity);
  }
  
  /**
   * Render the scene
   */
  private render(): void {
    this.sceneManager.render();
  }
  
  /**
   * Get application statistics for debugging
   */
  getStats(): {
    particle: ReturnType<typeof this.particleSystem.getStats>;
    nebula: ReturnType<typeof this.nebulaSystem.getStats>;
    texture: { cacheSize: number };
    controls: ReturnType<typeof this.controlsManager.getControlState>;
    performance: { isRunning: boolean; fps: number };
  } {
    return {
      particle: this.particleSystem.getStats(),
      nebula: this.nebulaSystem.getStats(),
      texture: { cacheSize: this.textureGenerator.getCacheSize() },
      controls: this.controlsManager.getControlState(),
      performance: {
        isRunning: this.isRunning,
        fps: this.calculateFPS()
      }
    };
  }
  
  private calculateFPS(): number {
    // Simple FPS calculation - could be improved with a rolling average
    const now = performance.now();
    const timeSinceLastFrame = now - this.lastTime;
    return timeSinceLastFrame > 0 ? 1000 / timeSinceLastFrame : 0;
  }
  
  /**
   * Export current configuration
   */
  exportConfig(): ReturnType<typeof this.configManager.exportConfig> {
    return this.configManager.exportConfig();
  }
  
  /**
   * Import configuration from external source
   */
  importConfig(config: Parameters<typeof this.configManager.loadConfig>[0]): void {
    this.configManager.loadConfig(config);
    this.controlsManager.refresh();
  }
  
  /**
   * Reset to default configuration
   */
  resetToDefaults(): void {
    this.configManager.loadConfig(DEFAULT_CONFIG);
    this.controlsManager.refresh();
  }
  
  /**
   * Get system references for advanced usage
   */
  getSystems(): {
    config: ConfigManager;
    scene: SceneManager;
    particles: ParticleSystem;
    nebula: NebulaSystem;
    controls: ControlsManager;
    textures: TextureGenerator;
  } {
    return {
      config: this.configManager,
      scene: this.sceneManager,
      particles: this.particleSystem,
      nebula: this.nebulaSystem,
      controls: this.controlsManager,
      textures: this.textureGenerator
    };
  }
  
  /**
   * Add custom particle type (for future extensibility)
   */
  addParticleType(typeConfig: Parameters<typeof this.controlsManager.addParticleTypeControl>[0]): void {
    const currentTypes = this.configManager.get('particleTypes');
    const newTypes = [...currentTypes, typeConfig];
    this.configManager.set('particleTypes', newTypes);
    this.controlsManager.addParticleTypeControl(typeConfig);
  }
  
  /**
   * Remove particle type (for future extensibility)
   */
  removeParticleType(typeId: number): void {
    const currentTypes = this.configManager.get('particleTypes');
    const newTypes = currentTypes.filter(type => type.id !== typeId);
    this.configManager.set('particleTypes', newTypes);
    this.controlsManager.removeParticleTypeControl(typeId);
  }
  
  /**
   * Toggle nebula visibility
   */
  toggleNebulaVisibility(): void {
    const currentVisibility = this.nebulaSystem.getNebulaObject().visible;
    this.nebulaSystem.setVisible(!currentVisibility);
  }
  
  /**
   * Dispose of all resources
   */
  dispose(): void {
    this.stop();
    
    // Dispose all systems in reverse order
    this.particleSystem.dispose();
    this.nebulaSystem.dispose();
    this.textureGenerator.dispose();
    this.sceneManager.dispose();
    
    console.log('DataAura application disposed');
  }
}