// Nebula System - manages the volumetric nebula core with animation effects
// Provides the central nebula visual with pulsation, swirl, and breathing effects

import * as THREE from "three";
import { ConfigManager, NebulaConfig } from "../config/AppConfig";

export class NebulaSystem {
  private configManager: ConfigManager;
  private sceneManager: any; // Will be injected
  
  private nebulaPoints: THREE.Points;
  private geometry: THREE.BufferGeometry;
  private material: THREE.PointsMaterial;
  private basePositions: Float32Array;
  private phases: Float32Array;
  
  constructor(configManager: ConfigManager) {
    this.configManager = configManager;
    
    this.createNebula();
    this.setupConfigListeners();
  }
  
  // Inject scene manager dependency
  setSceneManager(sceneManager: any): void {
    this.sceneManager = sceneManager;
    if (this.nebulaPoints) {
      this.sceneManager.addObject(this.nebulaPoints);
    }
  }
  
  private createNebula(): void {
    const config = this.configManager.get('nebula');
    
    this.geometry = new THREE.BufferGeometry();
    this.basePositions = new Float32Array(config.pointCount * 3);
    this.phases = new Float32Array(config.pointCount);
    
    // Generate volumetric distribution of points
    this.generateNebulaPoints(config);
    
    // Create material
    this.material = new THREE.PointsMaterial({
      color: 0xffffff,
      size: config.baseSize,
      transparent: true,
      opacity: config.baseOpacity,
      depthWrite: false,
      sizeAttenuation: true,
      blending: THREE.AdditiveBlending,
    });
    
    // Create the nebula object
    this.nebulaPoints = new THREE.Points(this.geometry, this.material);
  }
  
  private generateNebulaPoints(config: NebulaConfig): void {
    for (let i = 0; i < config.pointCount; i++) {
      const point = this.randomPointInSphere(config.coreRadius);
      this.basePositions[i * 3 + 0] = point.x;
      this.basePositions[i * 3 + 1] = point.y;
      this.basePositions[i * 3 + 2] = point.z;
      this.phases[i] = Math.random() * Math.PI * 2;
    }
    
    this.geometry.setAttribute("position", new THREE.Float32BufferAttribute(this.basePositions.slice(), 3));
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
  
  private setupConfigListeners(): void {
    this.configManager.onChange('nebula', (config: NebulaConfig) => {
      this.updateNebulaConfig(config);
    });
  }
  
  private updateNebulaConfig(config: NebulaConfig): void {
    // Update material properties
    this.material.size = config.baseSize;
    this.material.opacity = config.baseOpacity;
    
    // Regenerate points if count changed
    if (this.basePositions.length !== config.pointCount * 3) {
      this.regenerateNebula(config);
    }
  }
  
  private regenerateNebula(config: NebulaConfig): void {
    // Dispose old geometry
    this.geometry.dispose();
    
    // Create new arrays
    this.basePositions = new Float32Array(config.pointCount * 3);
    this.phases = new Float32Array(config.pointCount);
    
    // Generate new points
    this.geometry = new THREE.BufferGeometry();
    this.generateNebulaPoints(config);
    
    // Update the Points object
    this.nebulaPoints.geometry = this.geometry;
  }
  
  /**
   * Update nebula animation - should be called each frame
   */
  update(currentTime: number, pulseIntensity: number = 0): void {
    const config = this.configManager.get('nebula');
    const positions = this.geometry.getAttribute("position") as THREE.BufferAttribute;
    
    const t = currentTime * config.animationSpeed;
    
    // Calculate size with pulsation and pulse effect
    const basePulse = 1.0 + 0.06 * Math.sin(t * 1.7);
    const pulseEffect = 1.0 + pulseIntensity * config.pulseIntensity;
    this.material.size = config.baseSize * basePulse * pulseEffect;
    
    // Calculate opacity with breathing effect
    const breatheEffect = 0.08 * Math.sin(t * 1.3 + 1.0);
    this.material.opacity = config.baseOpacity + breatheEffect * pulseEffect * 0.5;
    
    // Update point positions with swirl and breathing
    for (let i = 0; i < config.pointCount; i++) {
      const i3 = i * 3;
      const baseX = this.basePositions[i3 + 0];
      const baseY = this.basePositions[i3 + 1];
      const baseZ = this.basePositions[i3 + 2];
      const phase = this.phases[i];
      
      // Apply swirl rotation around Y axis
      const swirlAngle = config.swirlIntensity * Math.sin(t * 2.0 + phase);
      const cosAngle = Math.cos(swirlAngle);
      const sinAngle = Math.sin(swirlAngle);
      const rotatedX = cosAngle * baseX - sinAngle * baseZ;
      const rotatedZ = sinAngle * baseX + cosAngle * baseZ;
      
      // Apply breathing effect (radial scaling)
      const breatheScale = 1.0 + config.breatheIntensity * Math.sin(t * 1.2 + phase);
      
      positions.setXYZ(i, rotatedX * breatheScale, baseY * breatheScale, rotatedZ * breatheScale);
    }
    
    positions.needsUpdate = true;
  }
  
  /**
   * Get the nebula object for external manipulation
   */
  getNebulaObject(): THREE.Points {
    return this.nebulaPoints;
  }
  
  /**
   * Set nebula visibility
   */
  setVisible(visible: boolean): void {
    this.nebulaPoints.visible = visible;
  }
  
  /**
   * Get nebula configuration
   */
  getConfig(): NebulaConfig {
    return this.configManager.get('nebula');
  }
  
  /**
   * Get nebula statistics
   */
  getStats(): {
    pointCount: number;
    geometryMemory: number;
    isVisible: boolean;
  } {
    const config = this.configManager.get('nebula');
    return {
      pointCount: config.pointCount,
      geometryMemory: this.basePositions.length * 4 + this.phases.length * 4, // bytes
      isVisible: this.nebulaPoints.visible
    };
  }
  
  /**
   * Dispose of all resources
   */
  dispose(): void {
    if (this.sceneManager && this.nebulaPoints.parent) {
      this.sceneManager.removeObject(this.nebulaPoints);
    }
    
    this.geometry.dispose();
    this.material.dispose();
  }
}