// DataAura - Main entry point
// Clean, modular architecture with easy extensibility for AI and human developers

import { DataAuraApp } from "./DataAuraApp";

// Initialize the application
function initializeApp() {
  // Get the canvas element
  const canvasElement = document.getElementById("root") as HTMLCanvasElement;
  
  if (!canvasElement) {
    throw new Error("Canvas element with id 'root' not found");
  }
  
  // Create and start the application
  const app = new DataAuraApp(canvasElement);
  app.start();
  
  // Make app globally available for debugging and external access
  (window as any).dataAuraApp = app;
  
  // Log application info
  console.log("DataAura initialized successfully");
  console.log("Access the application via window.dataAuraApp for debugging");
  
  // Example of how to access systems for advanced usage:
  // const systems = app.getSystems();
  // console.log("Particle stats:", systems.particles.getStats());
  
  return app;
}

// Initialize when DOM is ready
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initializeApp);
} else {
  initializeApp();
}

// For development: add some helpful global functions
if (process.env.NODE_ENV === 'development') {
  (window as any).dataAuraHelpers = {
    getStats: () => (window as any).dataAuraApp?.getStats(),
    exportConfig: () => (window as any).dataAuraApp?.exportConfig(),
    resetToDefaults: () => (window as any).dataAuraApp?.resetToDefaults(),
    toggleNebula: () => (window as any).dataAuraApp?.toggleNebulaVisibility(),
  };
  
  console.log("Development helpers available via window.dataAuraHelpers");
}
