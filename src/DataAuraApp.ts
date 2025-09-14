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
  private finishedEl: HTMLElement | null = null;

  // Test/debug flags
  private testDisableSteps: boolean = false;
  private spawnTargetsSnapshot: Record<number, number> | null = null;
  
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

    // Hook finished overlay element
    this.finishedEl = document.getElementById('finishedOverlay');

    // Subscribe to session updates
    this.unsubscribeSession = sessionStore.subscribe((st) => this.applySession(st));

    // Show finished overlay when particle simulation completes
    this.particleSystem.onComplete(() => {
      try {
        const summaryEl = document.getElementById('finishedSummary');
        if (summaryEl && this.spawnTargetsSnapshot) {
          const t = this.spawnTargetsSnapshot;
          const total = (t[0]||0) + (t[1]||0) + (t[2]||0) + (t[3]||0);
          const st = sessionStore.get();
          const intervals = st.intervals;
          const compressedMs = intervals.compressedDayMs || 0;
          const compressedSec = compressedMs > 0 ? (compressedMs/1000).toFixed(0) : '—';
          summaryEl.innerHTML = `
            <div style="text-align:left;margin:0 auto 14px auto;max-width:520px;">
              <div style="font-size:14px;color:#9cc9d7;margin-bottom:8px;">Color & count summary</div>
              <div style="display:grid;grid-template-columns:1fr;gap:6px;font-size:13px;line-height:1.6;color:#e0f7fa;">
                <div style="display:flex;align-items:center;gap:10px;">
                  <span style="display:inline-block;width:12px;height:12px;border-radius:3px;background:var(--gps);"></span>
                  <span>Cyan — GPS pulses: <strong>${t[0]||0}</strong></span>
                </div>
                <div style="display:flex;align-items:center;gap:10px;">
                  <span style="display:inline-block;width:12px;height:12px;border-radius:3px;background:var(--trackers);"></span>
                  <span>Magenta — Tracker squares: <strong>${t[1]||0}</strong></span>
                </div>
                <div style="display:flex;align-items:center;gap:10px;">
                  <span style="display:inline-block;width:12px;height:12px;border-radius:3px;background:var(--telemetry);"></span>
                  <span>Violet — Telemetry signals: <strong>${t[2]||0}</strong></span>
                </div>
                <div style="display:flex;align-items:center;gap:10px;">
                  <span style="display:inline-block;width:12px;height:12px;border-radius:3px;background:var(--steps);"></span>
                  <span>Pink — Fitness ripples: <strong>${t[3]||0}</strong></span>
                </div>
              </div>
              <div style="font-size:12px;color:#b0bec5;margin-top:10px;">Total rendered: <strong>${total}</strong> particles across ~${compressedSec}s of a compressed day.</div>
            </div>
          `;
        }
        // Hide UI chrome (timeline, gear) now that the experience is complete
        try {
          const gear = document.getElementById('settingsGear') as HTMLElement | null; if (gear) gear.style.display = 'none';
          const popup = document.getElementById('settingsPopup') as HTMLElement | null; if (popup) popup.style.display = 'none';
          const progCont = document.getElementById('progressContainer') as HTMLElement | null; if (progCont) progCont.style.display = 'none';
          const progBar = document.getElementById('progressBar') as HTMLElement | null; if (progBar) (progBar as HTMLElement).style.width = '0%';
        } catch {}
        // Fade out canvas smoothly before showing end overlay
        try {
          const canvas = document.getElementById('root') as HTMLElement | null;
          if (canvas) {
            canvas.style.opacity = '0';
            canvas.style.filter = 'blur(2px)';
          }
        } catch {}
        // Show overlay after brief delay to allow fade
        setTimeout(() => {
          if (this.finishedEl) {
            this.finishedEl.style.display = 'flex';
          }
        }, 650);
      } catch {}
    });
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

    // Optional test flag: disable Steps stream to reduce particles
    let disableSteps = false;
    try {
      const params = new URLSearchParams(window.location.search);
      if (params.has('testNoSteps')) disableSteps = true;
      if ((window as any).DISABLE_STEPS === true) disableSteps = true;
    } catch {}
    if (disableSteps) {
      typeIntervals[3] = null;
    }
    this.testDisableSteps = disableSteps;

    this.particleSystem.setTypeIntervals(typeIntervals);

    // Compute per-type maxCount based on daily events (fixed regardless of time compression)
    // This ensures maxParticles stays constant - only timing changes, not particle count
    const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));
    
    const stepsEventsPerDay = Math.max(0, Math.floor(state.inferred.stepsPerDay / 10));
    let typeMaxCounts = [
      clamp(state.inferred.gpsPerDay, 0, 20000),        // GPS events per day
      clamp(state.inferred.trackersPerDay, 0, 20000),   // Tracker events per day  
      clamp(state.inferred.telemetryPerDay, 0, 20000),  // Telemetry events per day
      clamp(stepsEventsPerDay, 0, 20000),               // Fitness particles: 1 per 10 steps
    ];

    if (disableSteps) {
      typeMaxCounts[3] = 0; // Remove steps contribution in test mode
    }

    // Update particle type configs
    const currentTypes = this.configManager.get('particleTypes');
    currentTypes.forEach((t, i) => {
      const updates: Partial<typeof t> = { maxCount: typeMaxCounts[i] };
      this.configManager.updateParticleType(t.id, updates);
    });

    // Establish total spawn targets so the simulation can finish deterministically
    const targets = {
      0: typeMaxCounts[0],
      1: typeMaxCounts[1],
      2: typeMaxCounts[2],
      3: typeMaxCounts[3],
    };
    this.particleSystem.setSpawnTargets(targets);
    // snapshot for debug overlay
    this.spawnTargetsSnapshot = { ...targets };

    // Update global particle system config
    const nonNull = Object.values(typeIntervals).filter((v): v is number => v != null && isFinite(v));
    const spawnRate = nonNull.length > 0 ? Math.max(1, Math.min(...nonNull)) : this.configManager.get('particleSystem').spawnRate;

    // Adjust speed for reduced motion
    const base = DEFAULT_CONFIG.particleSystem;
    const speed = sel.reducedMotion ? { min: Math.max(6, base.speed.min * 0.7), max: Math.max(10, base.speed.max * 0.7) } : base.speed;

    const sum = typeMaxCounts.reduce((a, b) => a + b, 0);
    // Calculate maxParticles with monotonic growth - never decrease the displayed value
    // Cap at 20000 for performance but avoid "going back" behavior (matches StepManager.ts logic)
    const bufferSize = 500;
    const maxParticles = Math.min(sum + bufferSize, 20000);

    // Enhanced debug logging with detailed calculation breakdown
    console.log(`[DEBUG_LOG] === PARTICLE CALCULATION BREAKDOWN ===`);
    console.log(`[DEBUG_LOG] Raw daily events (before 20k cap per stream):`);
    console.log(`[DEBUG_LOG]   GPS events/day: ${state.inferred.gpsPerDay}`);
    console.log(`[DEBUG_LOG]   Tracker events/day: ${state.inferred.trackersPerDay}`);
    console.log(`[DEBUG_LOG]   Telemetry events/day: ${state.inferred.telemetryPerDay}`);
    console.log(`[DEBUG_LOG]   Steps/day: ${state.inferred.stepsPerDay}`);
    console.log(`[DEBUG_LOG] Clamped daily events (after 20k cap per stream): ${JSON.stringify(typeMaxCounts)}`);
    console.log(`[DEBUG_LOG] Sum of daily events: ${sum}`);
    console.log(`[DEBUG_LOG] Buffer size: ${bufferSize}`);
    console.log(`[DEBUG_LOG] Final maxParticles (monotonic - no going back): ${maxParticles}`);
    console.log(`[DEBUG_LOG] Calculation: Math.min(${sum} + ${bufferSize}, 20000) = ${maxParticles}`);
    console.log(`[DEBUG_LOG] WHY 20,000 CAP: Performance/memory management - limits particle pool size`);
    console.log(`[DEBUG_LOG]   to prevent browser slowdown and excessive memory usage.`);
    console.log(`[DEBUG_LOG] Current spawn rate (fastest interval): ${spawnRate}ms`);
    console.log(`[DEBUG_LOG] ============================================`);
    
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
    this.progressMs = 0;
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

    // Update progress bar (compressed day timeline)
    this.updateProgress(deltaTime);

    // If simulation completed, stop the app (no further rendering needed)
    if (this.particleSystem.isComplete()) {
      console.log('Simulation completed. Stopping visualization.');
      this.stop();
      return;
    }
    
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

    // Update debug display
    this.updateDebugDisplay();
  }
  
  /**
   * Update the bottom progress bar to reflect simulated day time
   */
  private updateProgress(deltaTime: number): void {
    // Link progress bar directly to particle spawning/completion so it ends just before finish
    const prog = this.particleSystem.getProgress();
    if (!prog) return;

    // No targets configured: hold near-end until completion, then fill
    if (prog.totalTarget <= 0) {
      const fracNoTargets = prog.simulationComplete ? 1 : 0.99;
      if (this.progressEl) (this.progressEl as HTMLElement).style.width = `${(fracNoTargets * 100).toFixed(1)}%`;
      return;
    }

    let frac = Math.max(0, Math.min(1, prog.totalSpawned / Math.max(1, prog.totalTarget)));

    // During grace period after last spawn but before overlay, hold just shy of 100%
    if (prog.doneSpawning && !prog.simulationComplete) {
      frac = Math.max(frac, 0.99);
    }
    if (prog.simulationComplete) {
      frac = 1;
    }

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

    // Show compression and test flags to clarify outcomes
    const compressedMs = sessionState.intervals.compressedDayMs;
    const compressedSec = (compressedMs / 1000).toFixed(1);
    html += `
      <div style="color:#ffffff;margin-bottom:8px;">
        <strong>COMPRESSION:</strong> ${compressedMs} ms (~${compressedSec}s)
      </div>
    `;
    if (this.testDisableSteps) {
      html += `
        <div style="color:#ff8080;margin-bottom:8px;">
          <strong>TEST MODE:</strong> Steps stream disabled (?testNoSteps)
        </div>
      `;
    }

    if (this.spawnTargetsSnapshot) {
      const t = this.spawnTargetsSnapshot;
      const total = (t[0]||0) + (t[1]||0) + (t[2]||0) + (t[3]||0);
      html += `
        <div style="color:#ffffff;margin-bottom:8px;">
          <strong>TARGETS (per type):</strong> GPS=${t[0]||0}, Trackers=${t[1]||0}, Telemetry=${t[2]||0}, Steps=${t[3]||0} | Total=${total}
        </div>
      `;
    }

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