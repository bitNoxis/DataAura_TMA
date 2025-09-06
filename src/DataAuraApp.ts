// DataAura Application - Main coordinator that brings all modules together
// Provides clean, modular architecture with easy extensibility

import { ConfigManager, DEFAULT_CONFIG, ParticleTypeConfig } from "./config/AppConfig";
import { SceneManager } from "./core/SceneManager";
import { TextureGenerator } from "./utils/TextureGenerator";
import { ParticleSystem } from "./systems/ParticleSystem";
import { NebulaSystem } from "./effects/NebulaSystem";
import { sessionStore, SessionState } from "./stores/SessionStore";

export class DataAuraApp {
  // Core systems
  private readonly configManager: ConfigManager;
  private readonly sceneManager: SceneManager;
  private readonly textureGenerator: TextureGenerator;
  private readonly particleSystem: ParticleSystem;
  private readonly nebulaSystem: NebulaSystem;
  
  // Session subscription
  private unsubscribeSession: (() => void) | null = null;
  
  // Animation state
  private isRunning: boolean = false;
  private lastTime: number = 0;
  private animationFrameId: number | null = null;

  // UI progress state
  private progressMs: number = 0;
  private progressEl: HTMLElement | null = null;

  // Debug display state
  private debugEl: HTMLElement | null = null;
  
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
    
    // No legacy UI controls; visualization is driven by session form
    
    // Setup system dependencies
    this.setupSystemDependencies();
    
    // Setup configuration listeners for cross-system coordination
    this.setupConfigurationListeners();

    // Hook progress bar element
    this.progressEl = document.getElementById('progressBar');

    // Hook debug overlay element
    this.debugEl = document.getElementById('debugContent');

    // Subscribe to session updates
    this.unsubscribeSession = sessionStore.subscribe((st) => this.applySession(st));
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
  
  // Apply session-driven settings to the visualization
  private applySession(state: SessionState): void {
    const intervals = state.intervals;
    const sel = state.selections;

    // Map streams to particle type ids: 0=gps,1=trackers,2=telemetry,3=steps
    const scale = sel.reducedMotion ? 1.8 : 1.0;
    const scaled = (ms: number | null) => (ms == null ? null : Math.round(ms * scale));

    const typeIntervals: Record<number, number | null> = {
      0: scaled(intervals.gpsIntervalMs),
      1: scaled(intervals.trackersIntervalMs),
      2: scaled(intervals.telemetryIntervalMs),
      3: scaled(intervals.stepsIntervalMs),
    };
    this.particleSystem.setTypeIntervals(typeIntervals);

    // Compute per-type maxCount based on expected concurrent particles
    const lifetimeMs = sel.reducedMotion ? 6000 : 8000;
    const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));
    // Allow very high concurrent counts (up to 10,000 per type)
    const maxFor = (ms: number | null) => ms == null ? 0 : clamp(Math.ceil(lifetimeMs / Math.max(1, ms)), 0, 10000);

    const typeMaxCounts = [
      maxFor(typeIntervals[0]),
      maxFor(typeIntervals[1]),
      maxFor(typeIntervals[2]),
      maxFor(typeIntervals[3]),
    ];

    // Update particle type configs
    const currentTypes = this.configManager.get('particleTypes');
    currentTypes.forEach((t, i) => {
      const updates: Partial<typeof t> = { maxCount: typeMaxCounts[i] };
      this.configManager.updateParticleType(t.id, updates);
    });

    // Update global particle system config
    const nonNull = Object.values(typeIntervals).filter((v): v is number => v != null && isFinite(v));
    const spawnRate = nonNull.length > 0 ? Math.max(1, Math.min(...nonNull)) : this.configManager.get('particleSystem').spawnRate;

    // Adjust speed for reduced motion
    const base = DEFAULT_CONFIG.particleSystem;
    const speed = sel.reducedMotion ? { min: Math.max(6, base.speed.min * 0.7), max: Math.max(10, base.speed.max * 0.7) } : base.speed;

    const sum = typeMaxCounts.reduce((a, b) => a + b, 0);
    // Global cap up to 10,000 with a small buffer for staggered spawns
    const maxParticles = clamp(sum + 500, 0, 10000);

    console.log(`[DEBUG] applySession: typeMaxCounts=${JSON.stringify(typeMaxCounts)}, sum=${sum}, maxParticles=${maxParticles}, spawnRate=${spawnRate}`);
    
    this.configManager.set('particleSystem', { spawnRate, maxParticles, speed });
  }
  
  /**
   * Start the application
   */
  start(): void {
    if (this.isRunning) return;

    // Re-subscribe to session updates if needed
    if (!this.unsubscribeSession) {
      this.unsubscribeSession = sessionStore.subscribe((st) => this.applySession(st));
    }
    
    // Apply current session settings at start
    this.applySession(sessionStore.get());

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

    // Unsubscribe from session updates when stopping
    if (this.unsubscribeSession) {
      this.unsubscribeSession();
      this.unsubscribeSession = null;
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

    // Update time progress UI
    this.updateProgress(deltaTime);

    // Update debug display
    this.updateDebugDisplay();
  }
  
  /**
   * Update the bottom progress bar to reflect simulated day time
   */
  private updateProgress(deltaTime: number): void {
    const compressedDayMs = sessionStore.get().intervals.compressedDayMs;
    if (!compressedDayMs || !isFinite(compressedDayMs)) return;
    this.progressMs = (this.progressMs + deltaTime * 1000) % Math.max(1, compressedDayMs);
    const frac = Math.max(0, Math.min(1, this.progressMs / Math.max(1, compressedDayMs)));
    if (this.progressEl) {
      (this.progressEl as HTMLElement).style.width = `${(frac * 100).toFixed(1)}%`;
    }
  }

  /**
   * Update the debug display with real-time particle statistics
   */
  private updateDebugDisplay(): void {
    if (!this.debugEl) return;

    const stats = this.particleSystem.getStats();
    const sessionState = sessionStore.get();
    const typeNames = ['GPS', 'Trackers', 'Telemetry', 'Steps'];
    const colors = ['#59e3ff', '#ffc247', '#b387ff', '#ff6fa0'];

    let html = `
      <div style="color:#ffffff;margin-bottom:8px;">
        <strong>GLOBAL:</strong> ${stats.activeCount}/${stats.globalMaxParticles} active | Pool: ${stats.poolSize}
      </div>
      <div style="color:#ffffff;margin-bottom:8px;">
        <strong>SPAWN RATE:</strong> ${stats.spawnRate}ms
      </div>
    `;

    stats.typeBreakdown.forEach((type, index) => {
      const timeSinceLastSpawn = stats.currentTime - type.lastSpawn;
      const nextSpawnIn = type.interval ? Math.max(0, type.interval - timeSinceLastSpawn) : 0;
      const isSpawning = type.interval !== null && nextSpawnIn <= type.interval;
      const calculatedPerDay = sessionState.inferred[
        ['gpsPerDay', 'trackersPerDay', 'telemetryPerDay', 'stepsPerDay'][index] as keyof typeof sessionState.inferred
      ];
      
      html += `
        <div style="color:${colors[index]};margin-bottom:6px;border-left:3px solid ${colors[index]};padding-left:8px;">
          <strong>${typeNames[index]}:</strong><br>
          Active: <span style="color:#00ff00">${type.count}</span>/${type.maxCount}<br>
          Calculated/Day: <span style="color:#ffff00">${calculatedPerDay}</span><br>
          Interval: <span style="color:#ffffff">${type.interval || 'disabled'}ms</span><br>
          Next spawn: <span style="color:${isSpawning ? '#00ff00' : '#ff0000'}">${nextSpawnIn.toFixed(0)}ms</span><br>
          Last spawn: ${type.lastSpawn > 0 ? `${timeSinceLastSpawn.toFixed(0)}ms ago` : 'never'}
        </div>
      `;
    });

    // Add session info
    html += `
      <div style="color:#888;margin-top:10px;font-size:10px;">
        Compression: ${sessionState.selections.compressionFactor}x<br>
        Day length: ${(sessionState.intervals.compressedDayMs / 1000).toFixed(1)}s<br>
        Progress: ${((this.progressMs / sessionState.intervals.compressedDayMs) * 100).toFixed(1)}%
      </div>
    `;

    this.debugEl.innerHTML = html;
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
    performance: { isRunning: boolean; fps: number };
  } {
    return {
      particle: this.particleSystem.getStats(),
      nebula: this.nebulaSystem.getStats(),
      texture: { cacheSize: this.textureGenerator.getCacheSize() },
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
  }
  
  /**
   * Reset to default configuration
   */
  resetToDefaults(): void {
    this.configManager.loadConfig(DEFAULT_CONFIG);
  }
  
  /**
   * Get system references for advanced usage
   */
  getSystems(): {
    config: ConfigManager;
    scene: SceneManager;
    particles: ParticleSystem;
    nebula: NebulaSystem;
    textures: TextureGenerator;
  } {
    return {
      config: this.configManager,
      scene: this.sceneManager,
      particles: this.particleSystem,
      nebula: this.nebulaSystem,
      textures: this.textureGenerator
    };
  }
  
  /**
   * Add custom particle type (for future extensibility)
   */
  addParticleType(typeConfig: ParticleTypeConfig): void {
    const currentTypes = this.configManager.get('particleTypes');
    const newTypes = [...currentTypes, typeConfig];
    this.configManager.set('particleTypes', newTypes);
  }
  
  /**
   * Remove particle type (for future extensibility)
   */
  removeParticleType(typeId: number): void {
    const currentTypes = this.configManager.get('particleTypes');
    const newTypes = currentTypes.filter(type => type.id !== typeId);
    this.configManager.set('particleTypes', newTypes);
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