// Tiny global session store for customization form and visualization settings
// Minimal implementation (no external deps) using module-level state and subscriptions

export type GPSMode = 'always' | 'navigating' | 'off' | 'unknown';
export type BlockingLevel = 'none' | 'some' | 'strict' | 'unknown';
export type BackgroundRefresh = 'yes' | 'no' | 'unknown';
export type WearableUse = 'yes' | 'no' | 'unknown';

export interface InferredDailyValues {
  gpsPerDay: number; // events per day
  trackersPerDay: number; // events per day
  telemetryPerDay: number; // events per day
  stepsPerDay: number; // steps per day
}

export interface DisplayIntervalsMs {
  gpsIntervalMs: number | null;
  trackersIntervalMs: number | null;
  telemetryIntervalMs: number | null;
  stepsIntervalMs: number | null;
  compressedDayMs: number; // duration of a simulated day in ms (after compression)
}

export interface CustomizationSelections {
  compressionFactor: number; // e.g., 288 (24h -> 5m)
  gpsMode: GPSMode;
  sitesPerDay: number; // trackers usage proxy
  blockingLevel: BlockingLevel;
  appsOpenedPerDay: number;
  backgroundRefresh: BackgroundRefresh;
  wearableUse: WearableUse;
  stepsInput: number | null; // null means empty
  reducedMotion: boolean;
}

export interface SessionState {
  selections: CustomizationSelections;
  inferred: InferredDailyValues;
  intervals: DisplayIntervalsMs;
  ready: boolean;
}

// Compute default intervals from default inferred values
const defaultInferred = {
  gpsPerDay: 200,
  trackersPerDay: 88,
  telemetryPerDay: 180,
  stepsPerDay: 7000,
};

const defaultIntervals = computeIntervals(defaultInferred, 1440);

// Defaults aligning with requirements
const DEFAULT_STATE: SessionState = {
  selections: {
    compressionFactor: 1440,
    gpsMode: 'unknown',
    sitesPerDay: 20,
    blockingLevel: 'some',
    appsOpenedPerDay: 12,
    backgroundRefresh: 'unknown',
    wearableUse: 'unknown',
    stepsInput: null,
    reducedMotion: false,
  },
  inferred: defaultInferred,
  intervals: defaultIntervals,
  ready: true,
};

let state: SessionState = JSON.parse(JSON.stringify(DEFAULT_STATE));

type Listener = (s: SessionState) => void;
const listeners: Set<Listener> = new Set();

export const sessionStore = {
  get: (): SessionState => state,
  set: (partial: Partial<SessionState>) => {
    state = { ...state, ...partial };
    listeners.forEach((l) => l(state));
  },
  updateSelections: (sel: Partial<CustomizationSelections>) => {
    state = { ...state, selections: { ...state.selections, ...sel } };
    listeners.forEach((l) => l(state));
  },
  updateInferred: (inf: Partial<InferredDailyValues>) => {
    state = { ...state, inferred: { ...state.inferred, ...inf } };
    listeners.forEach((l) => l(state));
  },
  updateIntervals: (iv: Partial<DisplayIntervalsMs>) => {
    state = { ...state, intervals: { ...state.intervals, ...iv } };
    listeners.forEach((l) => l(state));
  },
  subscribe: (listener: Listener) => {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },
  reset: () => {
    state = JSON.parse(JSON.stringify(DEFAULT_STATE));
    listeners.forEach((l) => l(state));
  },
};

// Utility to compute inferred daily values from selections
export function inferDaily(selections: CustomizationSelections): InferredDailyValues {
  // gps
  const gpsPerDay = selections.gpsMode === 'always'
    ? 260
    : selections.gpsMode === 'navigating'
    ? 80
    : selections.gpsMode === 'off'
    ? 5
    : 200; // unknown

  // trackers
  const baseTrackers = 88;
  // usage scaling: normalize sites 0..200 => 0..1, scale 0.5..2.0
  const usageNorm = Math.max(0, Math.min(1, selections.sitesPerDay / 200));
  const usageScale = 0.5 + 1.5 * usageNorm;
  const blockingScale = selections.blockingLevel === 'none' ? 1.0
    : selections.blockingLevel === 'some' ? 0.8
    : selections.blockingLevel === 'strict' ? 0.6
    : 0.9; // unknown tends slightly high
  const trackersPerDay = Math.round(baseTrackers * usageScale * blockingScale);

  // telemetry
  const base = selections.appsOpenedPerDay * 15;
  const bgScale = selections.backgroundRefresh === 'yes' ? 1.25
    : selections.backgroundRefresh === 'no' ? 1.0
    : 1.1; // unknown
  const telemetryPerDay = Math.round(base * bgScale);

  // steps
  let stepsPerDay: number;
  if (selections.stepsInput != null) {
    stepsPerDay = selections.stepsInput;
  } else {
    if (selections.wearableUse === 'no') stepsPerDay = 0;
    else stepsPerDay = 7000; // yes or unknown
  }

  return { gpsPerDay, trackersPerDay, telemetryPerDay, stepsPerDay };
}

export function computeIntervals(inferred: InferredDailyValues, compressionFactor: number): DisplayIntervalsMs {
  const dayMs = 24 * 60 * 60 * 1000;
  const compressedDayMs = dayMs / Math.max(1, compressionFactor);
  const safeInterval = (count: number) => (count > 0 ? Math.max(1, Math.round(compressedDayMs / count)) : null);
  const stepsEventsPerDay = Math.max(0, Math.floor(inferred.stepsPerDay / 10));
  return {
    gpsIntervalMs: safeInterval(inferred.gpsPerDay),
    trackersIntervalMs: safeInterval(inferred.trackersPerDay),
    telemetryIntervalMs: safeInterval(inferred.telemetryPerDay),
    stepsIntervalMs: safeInterval(stepsEventsPerDay),
    compressedDayMs,
  };
}
