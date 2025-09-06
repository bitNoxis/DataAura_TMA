# DataAura Tracker Calculations Explained

This document explains how DataAura calculates the number of trackers and other data streams, which directly affects the maxParticles value in the visualization.

## Overview

The particle system calculates maxParticles based on four data streams:
- **GPS** (Type 0): Blue particles (#59e3ff)
- **Trackers** (Type 1): Orange particles (#ffc247) 
- **Telemetry** (Type 2): Purple particles (#b387ff)
- **Steps** (Type 3): Pink particles (#ff6fa0)

## Tracker Calculation Formula

Trackers are calculated using this formula in the `inferDaily()` function:

```typescript
// Base trackers per day
const baseTrackers = 88;

// Usage scaling: normalize sites 0..200 => 0..1, scale 0.5..2.0
const usageNorm = Math.max(0, Math.min(1, selections.sitesPerDay / 200));
const usageScale = 0.5 + 1.5 * usageNorm;

// Blocking scaling based on ad blocking level
const blockingScale = selections.blockingLevel === 'none' ? 1.0
  : selections.blockingLevel === 'some' ? 0.8
  : selections.blockingLevel === 'strict' ? 0.6
  : 0.9; // unknown tends slightly high

// Final calculation
const trackersPerDay = Math.round(baseTrackers * usageScale * blockingScale);
```

### Examples

**Example 1: Low usage, some blocking**
- sitesPerDay: 20
- blockingLevel: 'some'
- usageNorm: 20/200 = 0.1
- usageScale: 0.5 + 1.5 * 0.1 = 0.65
- blockingScale: 0.8 (some blocking)
- trackersPerDay: Math.round(88 * 0.65 * 0.8) = Math.round(45.76) = **46**

**Example 2: High usage, no blocking**  
- sitesPerDay: 100
- blockingLevel: 'none'
- usageNorm: 100/200 = 0.5
- usageScale: 0.5 + 1.5 * 0.5 = 1.25
- blockingScale: 1.0 (no blocking)
- trackersPerDay: Math.round(88 * 1.25 * 1.0) = Math.round(110) = **110**

## Other Stream Calculations

### GPS Events
```typescript
const gpsPerDay = selections.gpsMode === 'always' ? 260
  : selections.gpsMode === 'navigating' ? 80
  : selections.gpsMode === 'off' ? 5
  : 200; // unknown default
```

### Telemetry Events
```typescript
const base = selections.appsOpenedPerDay * 15;
const bgScale = selections.backgroundRefresh === 'yes' ? 1.25
  : selections.backgroundRefresh === 'no' ? 1.0
  : 1.1; // unknown
const telemetryPerDay = Math.round(base * bgScale);
```

### Steps
```typescript
let stepsPerDay: number;
if (selections.stepsInput != null) {
  stepsPerDay = selections.stepsInput; // User input
} else {
  stepsPerDay = selections.wearableUse === 'no' ? 0 : 7000;
}
```

## MaxParticles Calculation

The final maxParticles is calculated in `applySession()`:

```typescript
// Calculate concurrent particles for each type
const lifetimeMs = sel.reducedMotion ? 6000 : 8000;
const maxFor = (ms: number | null) => 
  ms == null ? 0 : clamp(Math.ceil(lifetimeMs / Math.max(1, ms)), 0, 10000);

const typeMaxCounts = [
  maxFor(typeIntervals[0]), // GPS
  maxFor(typeIntervals[1]), // Trackers  
  maxFor(typeIntervals[2]), // Telemetry
  maxFor(typeIntervals[3]), // Steps
];

const sum = typeMaxCounts.reduce((a, b) => a + b, 0);
const maxParticles = clamp(sum + 500, 0, 10000); // +500 buffer
```

## Debug Log Analysis

From your debug logs:

**Session 1:** `typeMaxCounts=[6,2,6,187], sum=201, maxParticles=701`
- GPS: 6 concurrent particles
- Trackers: 2 concurrent particles  
- Telemetry: 6 concurrent particles
- Steps: 187 concurrent particles
- Total: 201 + 500 buffer = 701

**Session 2:** `typeMaxCounts=[7,4,88,534], sum=633, maxParticles=1133`
- GPS: 7 concurrent particles
- Trackers: 4 concurrent particles
- Telemetry: 88 concurrent particles  
- Steps: 534 concurrent particles
- Total: 633 + 500 buffer = 1133

The differences come from different user settings affecting the daily event calculations and resulting spawn intervals.

## Reset Functionality

The new "Complete Reset" button:
1. Calls `sessionStore.reset()` to restore default settings
2. Disposes the existing 3D scene completely
3. Creates a brand new DataAuraApp instance
4. Reinitializes all particle systems from scratch

This ensures that changing settings always results in a fresh visualization with no residual state from previous configurations.