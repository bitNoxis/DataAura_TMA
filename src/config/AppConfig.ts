// Application configuration interface and default settings
// This module centralizes all configuration to make it easy for AI and humans to modify settings

export interface ParticleTypeConfig {
  id: number;
  color: number;
  shape: 'circle' | 'roundedSquare' | 'triangle' | 'diamond' | 'bar' | 'ring' | 'haze';
  sizeMult: number;
  maxCount: number;
}

export interface RenderConfig {
  cameraFOV: number;
  cameraNear: number;
  cameraFar: number;
  initialCameraPosition: [number, number, number];
  backgroundColor: number;
  backgroundAlpha: number;
  antialias: boolean;
}

export interface ParticleSystemConfig {
  maxParticles: number;
  spawnRate: number;
  sizeMultiplier: number;
  coreRadius: number;
  spawnRadius: { min: number; max: number };
  speed: { min: number; max: number };
  size: { min: number; max: number };
}

export interface NebulaConfig {
  pointCount: number;
  coreRadius: number;
  baseSize: number;
  baseOpacity: number;
  animationSpeed: number;
  pulseIntensity: number;
  swirlIntensity: number;
  breatheIntensity: number;
}

export interface ControlsConfig {
  enablePan: boolean;
  minDistance: number;
  maxDistance: number;
  target: [number, number, number];
}

export interface AppConfig {
  render: RenderConfig;
  particleSystem: ParticleSystemConfig;
  nebula: NebulaConfig;
  controls: ControlsConfig;
  particleTypes: ParticleTypeConfig[];
}

// Default configuration - easy to modify for different setups
export const DEFAULT_CONFIG: AppConfig = {
  render: {
    cameraFOV: 75,
    cameraNear: 0.1,
    cameraFar: 2000,
    initialCameraPosition: [-75, -75, -75],
    backgroundColor: 0x000000,
    backgroundAlpha: 1,
    antialias: true
  },
  
  particleSystem: {
    maxParticles: 200,
    spawnRate: 60,
    sizeMultiplier: 1.0,
    coreRadius: 12,
    spawnRadius: { min: 37, max: 57 }, // coreRadius + 25 to coreRadius + 45
    speed: { min: 14, max: 24 },
    size: { min: 0.9, max: 1.6 }
  },
  
  nebula: {
    pointCount: 5000,
    coreRadius: 12,
    baseSize: 0.75,
    baseOpacity: 0.55,
    animationSpeed: 0.0015,
    pulseIntensity: 0.7,
    swirlIntensity: 0.015,
    breatheIntensity: 0.02
  },
  
  controls: {
    enablePan: false,
    minDistance: 40,
    maxDistance: 220,
    target: [0, 0, 0]
  },
  
  particleTypes: [
    // 0: GPS → cyan pulses (dot)
    { id: 0, color: 0x59e3ff, shape: 'circle', sizeMult: 1.0, maxCount: 50 },
    // 1: Trackers → magenta squares
    { id: 1, color: 0xff4de3, shape: 'roundedSquare', sizeMult: 1.1, maxCount: 50 },
    // 2: Telemetry → violet haze (soft glow)
    { id: 2, color: 0xb387ff, shape: 'haze', sizeMult: 1.35, maxCount: 50 },
    // 3: Fitness → pink ripples (ring)
    { id: 3, color: 0xff6fa0, shape: 'ring', sizeMult: 1.2, maxCount: 50 },
  ]
};

// Configuration manager class for runtime modifications
export class ConfigManager {
  private config: AppConfig;
  private listeners: Map<string, ((newValue: any) => void)[]> = new Map();
  
  constructor(initialConfig: AppConfig = DEFAULT_CONFIG) {
    this.config = JSON.parse(JSON.stringify(initialConfig)); // deep clone
  }
  
  get<K extends keyof AppConfig>(section: K): AppConfig[K] {
    return this.config[section];
  }
  
  set<K extends keyof AppConfig>(section: K, value: Partial<AppConfig[K]>): void {
    this.config[section] = { ...this.config[section], ...value };
    
    // Debug logging for particle system config changes
    if (section === 'particleSystem') {
      console.log(`[DEBUG] ConfigManager.set particleSystem:`, this.config[section]);
    }
    
    this.notifyListeners(`${section}`, this.config[section]);
  }
  
  getParticleType(id: number): ParticleTypeConfig | undefined {
    return this.config.particleTypes.find(type => type.id === id);
  }
  
  updateParticleType(id: number, updates: Partial<ParticleTypeConfig>): void {
    const typeIndex = this.config.particleTypes.findIndex(type => type.id === id);
    if (typeIndex >= 0) {
      this.config.particleTypes[typeIndex] = { ...this.config.particleTypes[typeIndex], ...updates };
      this.notifyListeners(`particleType.${id}`, this.config.particleTypes[typeIndex]);
    }
  }
  
  onChange<K extends keyof AppConfig>(section: K, callback: (newValue: AppConfig[K]) => void): void {
    if (!this.listeners.has(section as string)) {
      this.listeners.set(section as string, []);
    }
    this.listeners.get(section as string)!.push(callback);
  }
  
  onParticleTypeChange(id: number, callback: (newValue: ParticleTypeConfig) => void): void {
    const key = `particleType.${id}`;
    if (!this.listeners.has(key)) {
      this.listeners.set(key, []);
    }
    this.listeners.get(key)!.push(callback);
  }
  
  private notifyListeners(key: string, value: any): void {
    const callbacks = this.listeners.get(key);
    if (callbacks) {
      callbacks.forEach(callback => callback(value));
    }
  }
  
  // Export configuration for saving/loading
  exportConfig(): AppConfig {
    return JSON.parse(JSON.stringify(this.config));
  }
  
  // Load configuration from external source
  loadConfig(config: Partial<AppConfig>): void {
    this.config = { ...this.config, ...config };
    // Notify all listeners of changes
    Object.keys(config).forEach(key => {
      this.notifyListeners(key, this.config[key as keyof AppConfig]);
    });
  }
}