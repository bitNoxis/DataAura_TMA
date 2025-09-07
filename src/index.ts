// DataAura - Main entry point
// Clean, modular architecture with easy extensibility for AI and human developers

import { DataAuraApp } from "./DataAuraApp";
import { StepManager, Step } from "./ui/StepManager";
import { sessionStore } from "./stores/SessionStore";

let app: DataAuraApp | null = null;
let stepManager: StepManager;

// Initialize the step manager and handle step transitions
function initializeStepManager() {
  stepManager = new StepManager();
  
  // Listen for step changes
  stepManager.onStepChange((step: Step) => {
    if (step === Step.VISUALIZATION) {
      // Initialize Three.js application when reaching step 2
      initializeVisualization();
    } else if (step === Step.CONFIGURATION && app) {
      // Stop the visualization when going back to configuration
      app.stop();
    }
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
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initializeStepManager);
} else {
  initializeStepManager();
}

// Make reset function globally available
(window as any).resetDataAura = () => {
  // Reset session store to defaults
  sessionStore.reset();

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
