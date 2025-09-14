// DataAura - Main entry point
// Clean, modular architecture with easy extensibility for AI and human developers

import { DataAuraApp } from "./DataAuraApp";
import { StepManager, Step } from "./ui/StepManager";
import { sessionStore, computeIntervals } from "./stores/SessionStore";

let app: DataAuraApp | null = null;
let stepManager: StepManager;

// Apply test parameters (e.g., 30s compression) before UI initialization
function applyTestParamsIfAny() {
  try {
    const params = new URLSearchParams(window.location.search);
    const has30s = params.has('test30s') || params.get('compressionSeconds') === '30' || params.get('compress') === '30s';
    if (has30s) {
      const factor = Math.floor((24 * 60 * 60 * 1000) / 30000); // 24h -> 30s
      const current = sessionStore.get();
      sessionStore.updateSelections({ compressionFactor: factor });
      const iv = computeIntervals(current.inferred, factor);
      sessionStore.updateIntervals(iv);
      console.log(`[DEBUG_LOG] Applied test compression: 30s (factor=${factor}) via URL params`);
    }
  } catch (e) {
    console.warn('Failed to apply test params', e);
  }
}

// Initialize the step manager and handle step transitions
function initializeStepManager() {
  stepManager = new StepManager();
  
  // Listen for step changes
  stepManager.onStepChange((step: Step) => {
    const gear = document.getElementById('settingsGear') as HTMLElement | null;
    const popup = document.getElementById('settingsPopup') as HTMLElement | null;
    const progCont = document.getElementById('progressContainer') as HTMLElement | null;
    const progBar = document.getElementById('progressBar') as HTMLElement | null;

    if (step === Step.VISUALIZATION) {
      // Show a brief transition for immersion, respecting reduced motion
      const reduced = sessionStore.get().selections.reducedMotion;
      showTransitionOverlay();
      const delay = reduced ? 800 : 6200;
      // Start visualization only after loading animation completes
      window.setTimeout(() => {
        initializeVisualization();
        hideTransitionOverlay();
        // Show gear and timeline only after transition is complete
        if (gear) gear.style.display = 'flex';
        if (progCont) progCont.style.display = 'block';
      }, delay);
    } else if (step === Step.CONFIGURATION) {
      // Stop the visualization when going back to configuration and hide any overlays
      if (app) {
        app.stop();
      }
      // Hide gear and popup
      if (gear) gear.style.display = 'none';
      if (popup) popup.style.display = 'none';
      // Hide and reset timeline
      if (progCont) progCont.style.display = 'none';
      if (progBar) progBar.style.width = '0%';
      hideTransitionOverlay();
    }
  });
  
  // Wire settings gear and popup
  const gearBtn = document.getElementById('settingsGear') as HTMLButtonElement | null;
  const settingsPopup = document.getElementById('settingsPopup') as HTMLDivElement | null;
  const backBtn = document.getElementById('btnBackToSettings') as HTMLButtonElement | null;
  const resumeBtn = document.getElementById('btnResume') as HTMLButtonElement | null;

  gearBtn?.addEventListener('click', () => {
    if (!settingsPopup) return;
    const cur = settingsPopup.style.display;
    settingsPopup.style.display = (cur === 'none' || cur === '') ? 'block' : 'none';
  });

  backBtn?.addEventListener('click', () => {
    if (settingsPopup) settingsPopup.style.display = 'none';
    stepManager.setStep(Step.CONFIGURATION);
  });

  resumeBtn?.addEventListener('click', () => {
    if (settingsPopup) settingsPopup.style.display = 'none';
  });

  // Make step manager globally available
  (window as any).stepManager = stepManager;
  
  console.log("StepManager initialized - Starting with configuration step");
}

// Initialize the Three.js visualization (called when reaching step 2)
function initializeVisualization() {
  if (app) {
    // App already exists, just restart it
    app.start();
    return app;
  }

  // Get the canvas element
  const canvasElement = document.getElementById("root") as HTMLCanvasElement;
  
  if (!canvasElement) {
    throw new Error("Canvas element with id 'root' not found");
  }
  
  // Create and start the application
  app = new DataAuraApp(canvasElement);
  app.start();
  
  // Make app globally available for debugging and external access
  (window as any).dataAuraApp = app;
  
  // Log application info
  console.log("DataAura visualization initialized successfully");
  console.log("Access the application via window.dataAuraApp for debugging");
  
  return app;
}

// Complete reset of the visualization - disposes old app and creates new one
function resetVisualization() {
  if (app) {
    console.log("Disposing existing DataAura application for complete reset");
    app.stop();
    app.dispose();
    app = null;
    (window as any).dataAuraApp = null;
  }
  
  // Create completely new app instance
  return initializeVisualization();
}

// Initialize when DOM is ready
applyTestParamsIfAny();
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initializeStepManager);
} else {
  initializeStepManager();
}

// Make reset function globally available
(window as any).resetDataAura = () => {
  // Reset session store to defaults
  sessionStore.reset();

  // Hide overlays
  try {
    const fin = document.getElementById('finishedOverlay'); if (fin) fin.style.display = 'none';
    const trn = document.getElementById('transitionOverlay'); if (trn) trn.style.display = 'none';
  } catch {}

  // Hide gear and popup, hide/reset timeline
  try {
    const gear = document.getElementById('settingsGear') as HTMLElement | null; if (gear) gear.style.display = 'none';
    const popup = document.getElementById('settingsPopup') as HTMLElement | null; if (popup) popup.style.display = 'none';
    const progCont = document.getElementById('progressContainer') as HTMLElement | null; if (progCont) progCont.style.display = 'none';
    const progBar = document.getElementById('progressBar') as HTMLElement | null; if (progBar) (progBar as HTMLElement).style.width = '0%';
  } catch {}

  // Navigate back to configuration (Step 1) and reset the form UI
  if (stepManager) {
    stepManager.setStep(Step.CONFIGURATION);
    stepManager.resetFormFromStore?.();
  }

  // Stop and dispose visualization if running
  if (app) {
    try { app.stop(); } catch {}
    try { app.dispose(); } catch {}
    app = null;
    (window as any).dataAuraApp = null;
  }

  console.log("DataAura reset: returned to Step 1 and settings restored to defaults");
};

// For development: add some helpful global functions
if (process.env.NODE_ENV === 'development') {
  (window as any).dataAuraHelpers = {
    getStats: () => (window as any).dataAuraApp?.getStats(),
    exportConfig: () => (window as any).dataAuraApp?.exportConfig(),
    resetToDefaults: () => (window as any).dataAuraApp?.resetToDefaults(),
    toggleNebula: () => (window as any).dataAuraApp?.toggleNebulaVisibility(),
    completeReset: () => (window as any).resetDataAura(),
  };
  
  console.log("Development helpers available via window.dataAuraHelpers");
}


// --- UI Overlay helpers ---
function showTransitionOverlay() {
  try {
    const el = document.getElementById('transitionOverlay');
    if (el) {
      el.style.display = 'flex';
    }
    // Hide canvas while generating so the previous scene is not visible
    const canvas = document.getElementById('root') as HTMLElement | null;
    if (canvas) {
      canvas.style.opacity = '0';
      canvas.style.filter = 'blur(2px)';
    }
  } catch {}
}

function hideTransitionOverlay() {
  try {
    const el = document.getElementById('transitionOverlay');
    if (el) {
      el.style.display = 'none';
    }
    // Restore canvas visibility when generation overlay disappears
    const canvas = document.getElementById('root') as HTMLElement | null;
    if (canvas) {
      canvas.style.opacity = '1';
      canvas.style.filter = '';
    }
  } catch {}
}

// Toggle for the research accordion on the Finished overlay
(window as any).toggleResearchAccordion = () => {
  try {
    const body = document.getElementById('researchAccordionBody') as HTMLElement | null;
    const arrow = document.getElementById('researchAccordionArrow') as HTMLElement | null;
    if (!body || !arrow) return;
    const isOpen = body.style.display !== 'none';
    body.style.display = isOpen ? 'none' : 'block';
    arrow.textContent = isOpen ? '⯆' : '⯅';
  } catch {}
};

// Intro overlay dismiss handler
(window as any).dismissIntro = () => {
  try {
    const el = document.getElementById('introOverlay');
    if (el) el.style.display = 'none';
    const form = document.getElementById('customization-form') as HTMLElement | null;
    if (form) form.style.display = 'block';
  } catch {}
};
