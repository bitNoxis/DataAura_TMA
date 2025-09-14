// Particle System - manages particle pooling, spawning, and lifecycle
// Encapsulates all particle-related logic with clean separation from other systems

import * as THREE from "three";
import Particle from "../Particle";
import { ConfigManager, ParticleSystemConfig, ParticleTypeConfig } from "../config/AppConfig";
import { TextureGenerator, ShapeType } from "../utils/TextureGenerator";

export class ParticleSystem {
  private configManager: ConfigManager;
  private textureGenerator: TextureGenerator;
  private sceneManager: any; // Will be injected
  private centerAnchor: THREE.Object3D;
  
  private particlePool: Particle[] = [];
  private activeParticles: Particle[] = [];
  private lastSpawnTime: number = 0;
  private pulse: number = 0; // micro reaction effect
  
  // Optional per-type spawn interval control (ms); null disables spawning for that type
  private typeIntervals: Map<number, number | null> = new Map();
  private lastSpawnByType: Map<number, number> = new Map();
  // Round-robin index to distribute spawns across types deterministically
  private rrIndex: number = 0;
  
  // Performance monitoring for adaptive spawning
  private lastFrameTimes: number[] = [];
  private performanceThreshold: number = 30; // Target minimum FPS
  private adaptiveSpawningEnabled: boolean = true;

  // Target-based spawning control
  private spawnTargetsByType: Map<number, number> = new Map();
  private spawnedCountsByType: Map<number, number> = new Map();
  private doneSpawning: boolean = false;
  private simulationComplete: boolean = false;
  private onCompleteCb: (() => void) | null = null;
  // Track when the last particle was spawned (for graceful completion)
  private lastAnySpawnTime: number = 0;
  private completionGraceMs: number = 3000;
  
  constructor(
    configManager: ConfigManager, 
    textureGenerator: TextureGenerator,
    centerAnchor: THREE.Object3D
  ) {
    this.configManager = configManager;
    this.textureGenerator = textureGenerator;
    this.centerAnchor = centerAnchor;
    
    this.setupConfigListeners();
  }
  
  // Inject scene manager dependency
  setSceneManager(sceneManager: any): void {
    this.sceneManager = sceneManager;
  }
  
  // Configure per-type spawn intervals (ms). Use null to disable a type.
  setTypeIntervals(intervals: Record<number, number | null>): void {
    this.typeIntervals.clear();
    this.lastSpawnByType.clear();
    for (const key in intervals) {
      const id = Number(key);
      this.typeIntervals.set(id, intervals[id]!);
      this.lastSpawnByType.set(id, 0);
    }
  }

  // Set per-type spawn targets (total particles to spawn for each type for this run)
  setSpawnTargets(targets: Record<number, number>): void {
    this.spawnTargetsByType.clear();
    this.spawnedCountsByType.clear();
    this.doneSpawning = false;
    this.simulationComplete = false;
    this.lastAnySpawnTime = 0;
    let totalTarget = 0;
    for (const key in targets) {
      const id = Number(key);
      const val = Math.max(0, Math.floor(targets[id]!));
      this.spawnTargetsByType.set(id, val);
      this.spawnedCountsByType.set(id, 0);
      totalTarget += val;
    }
    // If all targets are zero, consider spawning done immediately
    if (totalTarget === 0) {
      this.doneSpawning = true;
      this.lastAnySpawnTime = performance.now ? performance.now() : Date.now();
    }
  }

  // Optional: register a callback when simulation completes
  onComplete(cb: (() => void) | null): void {
    this.onCompleteCb = cb;
  }

  // Query completion status
  isComplete(): boolean {
    return this.simulationComplete;
  }
  
  private setupConfigListeners(): void {
    // Listen for particle system config changes
    this.configManager.onChange('particleSystem', () => {
      // Reset spawn timers so new spawn rates/limits apply immediately
      this.lastSpawnTime = 0;
      this.lastSpawnByType.clear();
    });

    // Listen for the particle types array being replaced (add/remove types)
    this.configManager.onChange('particleTypes', () => {
      // Re-register per-type listeners and reset timers for immediate effect
      this.lastSpawnByType.clear();
      this.configManager.get('particleTypes').forEach(type => {
        this.configManager.onParticleTypeChange(type.id, (newConfig: ParticleTypeConfig) => {
          this.updateParticleTypeAppearance(newConfig);
        });
      });
    });
    
    // Listen for particle type changes (initial registration)
    this.configManager.get('particleTypes').forEach(type => {
      this.configManager.onParticleTypeChange(type.id, (newConfig: ParticleTypeConfig) => {
        this.updateParticleTypeAppearance(newConfig);
      });
    });
  }
  
  /**
   * Update all active particles of a specific type with new appearance
   */
  private updateParticleTypeAppearance(typeConfig: ParticleTypeConfig): void {
    const texture = this.textureGenerator.generateShapeTexture(typeConfig.shape);
    
    for (const particle of this.activeParticles) {
      if (particle.typeId === typeConfig.id && particle.alive) {
        const material = particle.material as THREE.PointsMaterial;
        material.color.setHex(typeConfig.color);
        material.map = texture;
        if (material.map) {
          material.map.needsUpdate = true;
        }
      }
    }
  }
  
  /**
   * Get total maximum allowed particles across all types
   */
  private getTotalMaxParticles(): number {
    return this.configManager.get('particleTypes').reduce((sum, type) => sum + type.maxCount, 0);
  }
  
  /**
   * Get active particle count for a specific type
   */
  private getActiveCountForType(typeId: number): number {
    return this.activeParticles.filter(p => p.alive && p.typeId === typeId).length;
  }
  
  /**
   * Get a particle from the pool or create a new one
   */
  private getPooledParticle(): Particle | null {
    // Find an inactive particle in pool
    const pooledParticle = this.particlePool.find(p => !p.alive);
    if (pooledParticle) {
      return pooledParticle;
    }
    
    // Create new if under cap (respect global maxParticles as the authoritative cap)
    const systemConfig = this.configManager.get('particleSystem');
    const poolCap = systemConfig.maxParticles;
    
    if (this.particlePool.length < poolCap) {
      const newParticle = new Particle(this.centerAnchor, 1.0);
      this.particlePool.push(newParticle);
      return newParticle;
    }
    
    return null;
  }
  
  /**
   * Generate random point within a sphere (volumetric distribution)
   */
  private randomPointInSphere(radius: number): THREE.Vector3 {
    const u = Math.random();
    const v = Math.random();
    const w = Math.random();
    const theta = 2 * Math.PI * u;
    const phi = Math.acos(2 * v - 1);
    const r = radius * Math.cbrt(w);
    const sinPhi = Math.sin(phi);
    
    return new THREE.Vector3(
      r * sinPhi * Math.cos(theta),
      r * sinPhi * Math.sin(theta),
      r * Math.cos(phi)
    );
  }
  
  /**
   * Spawn a particle for a specific type
   * @returns true if particle was successfully spawned, false otherwise
   */
  private spawnParticle(typeConfig: ParticleTypeConfig): boolean {
    const systemConfig = this.configManager.get('particleSystem');

    // If we have targets, enforce per-type and global completion
    if (this.spawnTargetsByType.size > 0) {
      const targetForType = this.spawnTargetsByType.get(typeConfig.id) ?? Infinity;
      const spawnedForType = this.spawnedCountsByType.get(typeConfig.id) ?? 0;
      if (spawnedForType >= targetForType) {
        return false; // reached this type's target
      }
      if (this.doneSpawning) {
        return false; // global done flag
      }
    }
    
    // Check global limit only; per-type limits handled below
    if (this.activeParticles.length >= systemConfig.maxParticles) {
      return false;
    }
    // Note: per-type maxCount is intentionally not enforced here to allow
    // the system to reliably reach the global maxParticles target. This keeps
    // spawning deterministic and avoids under-filling when per-type caps sum
    // to less than the global cap.
    // if (this.getActiveCountForType(typeConfig.id) >= typeConfig.maxCount) {
    //   return false;
    // }
    
    // Calculate spawn position
    const spawnRadius = THREE.MathUtils.randFloat(
      systemConfig.spawnRadius.min,
      systemConfig.spawnRadius.max
    );
    const direction = this.randomPointInSphere(1).normalize();
    const spawnPosition = direction.clone().multiplyScalar(spawnRadius);
    
    // Calculate initial velocity
    const toCenter = spawnPosition.clone().multiplyScalar(-1).normalize();
    const speed = THREE.MathUtils.randFloat(systemConfig.speed.min, systemConfig.speed.max);
    const tangential = new THREE.Vector3()
      .crossVectors(toCenter, new THREE.Vector3(0, 1, 0))
      .normalize()
      .multiplyScalar(THREE.MathUtils.randFloat(1, 3));
    const initialVelocity = toCenter.multiplyScalar(speed).add(tangential);
    
    // Get particle from pool
    const particle = this.getPooledParticle();
    if (!particle) return false;
    
    // Add to scene if not already there
    if (!particle.parent && this.sceneManager) {
      this.sceneManager.addObject(particle);
    }
    
    // Calculate size
    const size = THREE.MathUtils.lerp(
      systemConfig.size.min,
      systemConfig.size.max,
      Math.random()
    ) * systemConfig.sizeMultiplier * typeConfig.sizeMult;
    
    // Generate texture for the shape
    const texture = this.textureGenerator.generateShapeTexture(typeConfig.shape);
    
    // Spawn the particle
    particle.spawn(spawnPosition, initialVelocity, typeConfig.color, size, texture, typeConfig.id);
    
    // Track totals if targets are defined
    if (this.spawnTargetsByType.size > 0) {
      const prev = this.spawnedCountsByType.get(typeConfig.id) ?? 0;
      const next = prev + 1;
      this.spawnedCountsByType.set(typeConfig.id, next);
      // If all types reached targets, mark doneSpawning
      let allReached = true;
      for (const [id, target] of this.spawnTargetsByType.entries()) {
        const spawned = this.spawnedCountsByType.get(id) ?? 0;
        if (spawned < target) { allReached = false; break; }
      }
      if (allReached) {
        this.doneSpawning = true;
      }
    }
    
    // Add to active particles if not already there
    if (!this.activeParticles.includes(particle)) {
      this.activeParticles.push(particle);
    }
    
    // Add micro pulse effect
    this.pulse = Math.min(0.35, this.pulse + 0.06);
    
    return true;
  }
  
  /**
   * Update the particle system - should be called each frame
   */
  update(deltaTime: number, currentTime: number): void {
    const systemConfig = this.configManager.get('particleSystem');
    const particleTypes = this.configManager.get('particleTypes');

    // Track frame performance for adaptive spawning
    if (this.adaptiveSpawningEnabled) {
      this.updateFramePerformance(deltaTime);
    }

    // Time-based spawning that respects calculated intervals from session settings
    if (!this.doneSpawning) {
      if (this.typeIntervals.size > 0) {
        // Use per-type intervals calculated from session data
        for (const typeConfig of particleTypes) {
          const id = typeConfig.id;
          const configured = this.typeIntervals.has(id);
          const interval = this.typeIntervals.get(id);
          
          // Skip disabled types (null interval)
          if (configured && interval === null) {
            continue;
          }
          
          // If targets exist and this type reached its target, skip
          if (this.spawnTargetsByType.size > 0) {
            const targetForType = this.spawnTargetsByType.get(id) ?? Infinity;
            const spawnedForType = this.spawnedCountsByType.get(id) ?? 0;
            if (spawnedForType >= targetForType) {
              continue;
            }
          }
          
          // Use configured interval or fallback to global spawn rate
          const useInterval = configured && interval != null ? interval : systemConfig.spawnRate;
          const lastSpawn = this.lastSpawnByType.get(id) ?? 0;
          
          // Check if enough time has passed for this type
          if (currentTime - lastSpawn >= useInterval) {
            // Respect global particle limit and performance constraints
            if (this.activeParticles.length < systemConfig.maxParticles && this.shouldSpawnBasedOnPerformance()) {
              const spawned = this.spawnParticle(typeConfig);
              if (spawned) {
                this.lastSpawnByType.set(id, currentTime);
                this.lastAnySpawnTime = currentTime;
              }
            }
          }
        }
      } else {
        // Fallback: spawn all types on global schedule (for backward compatibility)
        if (currentTime - this.lastSpawnTime >= systemConfig.spawnRate) {
          let anySpawned = false;
          for (const typeConfig of particleTypes) {
            // If targets exist and this type reached its target, skip
            if (this.spawnTargetsByType.size > 0) {
              const targetForType = this.spawnTargetsByType.get(typeConfig.id) ?? Infinity;
              const spawnedForType = this.spawnedCountsByType.get(typeConfig.id) ?? 0;
              if (spawnedForType >= targetForType) {
                continue;
              }
            }
            if (this.activeParticles.length < systemConfig.maxParticles && this.shouldSpawnBasedOnPerformance()) {
              const spawned = this.spawnParticle(typeConfig);
              if (spawned) anySpawned = true;
            }
          }
          if (anySpawned) {
            this.lastSpawnTime = currentTime;
            this.lastAnySpawnTime = currentTime;
          }
        }
      }
    }

    // Update active particles and recycle dead ones
    for (let i = this.activeParticles.length - 1; i >= 0; i--) {
      const particle = this.activeParticles[i];
      particle.update(deltaTime);
      
      if (!particle.alive) {
        // Remove from scene but keep in pool
        if (particle.parent && this.sceneManager) {
          this.sceneManager.removeObject(particle);
        }
        this.activeParticles.splice(i, 1);
      }
    }
    
    // Decay pulse effect
    this.pulse *= 0.90;

    // If we've spawned all targets, mark simulation complete after a brief grace period
    if (!this.simulationComplete && this.doneSpawning) {
      const sinceLastSpawn = currentTime - this.lastAnySpawnTime;
      if (this.activeParticles.length === 0 || sinceLastSpawn >= this.completionGraceMs) {
        this.simulationComplete = true;
        if (this.onCompleteCb) {
          try { this.onCompleteCb(); } catch {}
        }
      }
    }
  }

  /**
   * Track frame performance for adaptive spawning
   */
  private updateFramePerformance(deltaTime: number): void {
    // Convert deltaTime (seconds) to frame time (milliseconds) 
    const frameTimeMs = deltaTime * 1000;
    
    // Keep a rolling window of the last 10 frame times
    this.lastFrameTimes.push(frameTimeMs);
    if (this.lastFrameTimes.length > 10) {
      this.lastFrameTimes.shift();
    }
  }

  /**
   * Check if performance is acceptable for spawning
   */
  private shouldSpawnBasedOnPerformance(): boolean {
    if (!this.adaptiveSpawningEnabled || this.lastFrameTimes.length < 3) {
      return true; // Not enough data yet, allow spawning
    }

    // Calculate average FPS from recent frame times
    const avgFrameTime = this.lastFrameTimes.reduce((a, b) => a + b, 0) / this.lastFrameTimes.length;
    const avgFPS = avgFrameTime > 0 ? 1000 / avgFrameTime : 60;

    // If FPS is below threshold, reduce spawning probability
    if (avgFPS < this.performanceThreshold) {
      // The worse the performance, the lower the spawn probability
      const performanceRatio = avgFPS / this.performanceThreshold;
      const spawnProbability = Math.max(0.1, performanceRatio * 0.5); // Minimum 10% spawn rate
      return Math.random() < spawnProbability;
    }

    return true; // Performance is good, allow normal spawning
  }
  
  /**
   * Get current pulse value for effects
   */
  getPulse(): number {
    return this.pulse;
  }
  
  /**
   * Get statistics about the particle system
   */
  getStats(): {
    activeCount: number;
    poolSize: number;
    typeBreakdown: { typeId: number; count: number; maxCount: number; interval: number | null; lastSpawn: number }[];
    globalMaxParticles: number;
    currentTime: number;
    spawnRate: number;
  } {
    const systemConfig = this.configManager.get('particleSystem');
    const currentTime = performance.now();
    
    const typeBreakdown = this.configManager.get('particleTypes').map(type => ({
      typeId: type.id,
      count: this.getActiveCountForType(type.id),
      maxCount: type.maxCount,
      interval: this.typeIntervals.get(type.id) ?? systemConfig.spawnRate,
      lastSpawn: this.lastSpawnByType.get(type.id) ?? 0
    }));
    
    return {
      activeCount: this.activeParticles.length,
      poolSize: this.particlePool.length,
      typeBreakdown,
      globalMaxParticles: systemConfig.maxParticles,
      currentTime,
      spawnRate: systemConfig.spawnRate
    };
  }
  
  /**
   * Dispose of all resources
   */
  dispose(): void {
    // Remove all particles from scene
    if (this.sceneManager) {
      for (const particle of this.particlePool) {
        if (particle.parent) {
          this.sceneManager.removeObject(particle);
        }
      }
    }
    
    // Dispose particle resources
    for (const particle of this.particlePool) {
      particle.disposeResources();
    }
    
    this.particlePool.length = 0;
    this.activeParticles.length = 0;
  }

  /**
   * Report overall spawn/completion progress for timeline UI
   */
  getProgress(): {
    totalTarget: number;
    totalSpawned: number;
    doneSpawning: boolean;
    simulationComplete: boolean;
  } {
    let totalTarget = 0;
    let totalSpawned = 0;
    if (this.spawnTargetsByType.size > 0) {
      for (const [id, target] of this.spawnTargetsByType.entries()) {
        totalTarget += target || 0;
        const spawned = this.spawnedCountsByType.get(id) ?? 0;
        totalSpawned += spawned;
      }
    }
    return {
      totalTarget,
      totalSpawned,
      doneSpawning: this.doneSpawning,
      simulationComplete: this.simulationComplete,
    };
  }
}