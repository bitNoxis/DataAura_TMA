# DataAura - Modular Architecture Documentation

## Overview

This document describes the refactored modular architecture of DataAura, designed to make changes quick and easy for both AI and human developers. The original monolithic 390-line file has been transformed into a clean, extensible system with clear separation of concerns.

## Architecture Summary

The application follows a modular design with dependency injection and reactive configuration management:

```
DataAuraApp (Main Coordinator)
├── ConfigManager (Centralized Configuration)
├── SceneManager (Three.js Scene Management)
├── TextureGenerator (Procedural Textures)
├── ParticleSystem (Particle Logic)
├── NebulaSystem (Nebula Effects)
└── ControlsManager (UI Controls)
```

## Module Structure

### 1. Configuration System (`src/config/`)

**`AppConfig.ts`** - Centralized configuration management
- **Purpose**: Single source of truth for all application settings
- **Key Features**: 
  - Type-safe configuration interfaces
  - Reactive configuration with listeners
  - Easy import/export functionality
  - Default configuration presets

**Quick Changes**:
```typescript
// Add new particle type
const newType = { id: 4, color: 0xff0000, shape: 'circle', sizeMult: 1.5, maxCount: 30 };
configManager.get('particleTypes').push(newType);

// Modify system settings
configManager.set('particleSystem', { spawnRate: 30, maxParticles: 500 });
```

### 2. Core Systems (`src/core/`)

**`SceneManager.ts`** - Three.js scene, camera, renderer, controls
- **Purpose**: Manages all Three.js rendering infrastructure
- **Benefits**: Isolated rendering concerns, reactive to config changes
- **Extension**: Easy to add new Three.js objects or modify rendering settings

### 3. Particle System (`src/systems/`)

**`ParticleSystem.ts`** - Particle pooling, spawning, lifecycle
- **Purpose**: Manages all particle-related logic
- **Benefits**: Clean separation from rendering and UI
- **Extension**: Easy to add new particle behaviors or types

### 4. Effects (`src/effects/`)

**`NebulaSystem.ts`** - Nebula core with animation effects
- **Purpose**: Manages the central nebula visualization
- **Benefits**: Self-contained effect system
- **Extension**: Easy to add new visual effects or modify animations

### 5. UI Controls (`src/ui/`)

**`ControlsManager.ts`** - DOM interaction and event handling
- **Purpose**: Bridge between HTML controls and application logic
- **Benefits**: Clean separation of UI concerns
- **Extension**: Easy to add new controls or modify existing ones

### 6. Utilities (`src/utils/`)

**`TextureGenerator.ts`** - Procedural texture generation
- **Purpose**: Creates and caches particle shape textures
- **Benefits**: Reusable texture system with caching
- **Extension**: Easy to add new shapes or modify existing ones

## Making Changes - Quick Guide

### Adding a New Particle Shape

1. **Add shape type** in `TextureGenerator.ts`:
```typescript
// Add to ShapeType union
export type ShapeType = 'circle' | 'roundedSquare' | 'triangle' | 'diamond' | 'star';

// Add drawing method
function drawStar(ctx, centerX, centerY, radius) {
  // Star drawing logic
}
```

2. **Update shape options** in `ControlsManager.ts` (automatically handled by the system)

### Modifying Particle Behavior

**Edit `ParticleSystem.ts`**:
```javascript
// Modify spawn behavior
function spawnParticle(typeConfig) {
  // Change spawn position calculation
  const spawnRadius = typeConfig.shape === 'star' ? 100 : 50;
  // Custom logic for new particle type
}
```

### Adding New Configuration Options

1. **Extend config interfaces** in `AppConfig.ts`:
```typescript
export interface ParticleSystemConfig {
  // existing properties...
  newProperty: number;
}

export const DEFAULT_CONFIG: AppConfig = {
  particleSystem: {
    // existing values...
    newProperty: 42
  }
}
```

2. **Use in systems**: Configuration is automatically available via `configManager.get('particleSystem').newProperty`

### Adding New UI Controls

**Extend `ControlsManager.ts`**:
```javascript
function setupCustomControls() {
  const customSlider = document.getElementById('customControl');
  if (customSlider) {
    customSlider.addEventListener('input', (e) => {
      const value = parseFloat(e.target.value);
      this.configManager.set('particleSystem', { newProperty: value });
    });
  }
}
```

## System Communication

All systems communicate through the `ConfigManager` using reactive patterns:

```typescript
// System A updates config
configManager.set('particleSystem', { spawnRate: 30 });

// System B automatically receives updates
configManager.onChange('particleSystem', (newConfig) => {
  // React to configuration changes
});
```

## Development Workflow

### For Human Developers

1. **Settings First**: Modify `AppConfig.ts` to add new configuration options
2. **System Implementation**: Update relevant system modules
3. **UI Integration**: Add controls in `ControlsManager.ts`
4. **Testing**: Use browser console: `window.dataAuraApp.getStats()`

### For AI Developers

1. **Clear Interfaces**: All modules have well-defined TypeScript interfaces
2. **Modular Changes**: Each change typically affects only one module
3. **Reactive System**: Configuration changes automatically propagate
4. **Debugging Support**: Built-in stats and debugging helpers

## Extension Points

### Easy Extensions

- **New Particle Types**: Add to `particleTypes` array in config
- **New Visual Effects**: Create new system in `effects/` folder
- **New UI Controls**: Add methods to `ControlsManager`
- **New Textures**: Extend `TextureGenerator` with new shapes

### Advanced Extensions

- **Custom Animation Systems**: Implement new classes following the existing patterns
- **External Configuration**: Use `importConfig()` / `exportConfig()` methods
- **Plugin System**: Extend `DataAuraApp` with custom system injection

## Performance Considerations

- **Texture Caching**: Automatic texture reuse via `TextureGenerator`
- **Object Pooling**: Particle recycling in `ParticleSystem`
- **Selective Updates**: Only changed configurations trigger updates
- **Clean Disposal**: Proper resource cleanup in all systems

## Benefits of This Architecture

1. **Easy Maintenance**: Each module has a single responsibility
2. **Quick Changes**: Modify settings in one place, effects propagate automatically
3. **Extensible**: Add new features without modifying existing code
4. **Testable**: Each module can be tested independently
5. **AI-Friendly**: Clear interfaces and predictable patterns
6. **Human-Friendly**: Well-documented and logically organized

## Migration from Original Code

The original 390-line monolithic file has been completely replaced with this modular system while preserving all functionality. All original features work exactly as before, but are now much easier to modify and extend.

## Quick Reference

- **Main App**: `src/DataAuraApp.ts` - Application coordinator
- **Entry Point**: `src/index.ts` - Clean initialization
- **Configuration**: `src/config/AppConfig.ts` - All settings
- **Development Console**: `window.dataAuraApp` - Access to all systems
- **Debug Helpers**: `window.dataAuraHelpers` - Quick debugging functions