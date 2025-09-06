// Controls Manager - handles all UI interactions and DOM event management
// Provides clean separation between HTML controls and application logic

import { ConfigManager, ParticleTypeConfig } from "../config/AppConfig";
import { TextureGenerator, ShapeType } from "../utils/TextureGenerator";

export class ControlsManager {
  private configManager: ConfigManager;
  private textureGenerator: TextureGenerator;
  
  constructor(configManager: ConfigManager, textureGenerator: TextureGenerator) {
    this.configManager = configManager;
    this.textureGenerator = textureGenerator;
    
    this.initializeControls();
  }
  
  private initializeControls(): void {
    this.setupGlobalControls();
    this.setupParticleTypeControls();
    this.setupBackgroundToggle();
    this.updateDisplayValues();
  }
  
  /**
   * Setup global particle system controls
   */
  private setupGlobalControls(): void {
    const particleCountSlider = document.getElementById('particleCount') as HTMLInputElement;
    const spawnRateSlider = document.getElementById('spawnRate') as HTMLInputElement;
    const particleSizeSlider = document.getElementById('particleSize') as HTMLInputElement;
    
    const particleCountValue = document.getElementById('particleCountValue') as HTMLSpanElement;
    const spawnRateValue = document.getElementById('spawnRateValue') as HTMLSpanElement;
    const particleSizeValue = document.getElementById('particleSizeValue') as HTMLSpanElement;
    
    // Particle Count Control
    if (particleCountSlider && particleCountValue) {
      const currentConfig = this.configManager.get('particleSystem');
      particleCountSlider.value = currentConfig.maxParticles.toString();
      particleCountValue.textContent = currentConfig.maxParticles.toString();
      
      particleCountSlider.addEventListener('input', (e) => {
        const value = parseInt((e.target as HTMLInputElement).value);
        this.configManager.set('particleSystem', { maxParticles: value });
        particleCountValue.textContent = value.toString();
      });
    }
    
    // Spawn Rate Control
    if (spawnRateSlider && spawnRateValue) {
      const currentConfig = this.configManager.get('particleSystem');
      spawnRateSlider.value = currentConfig.spawnRate.toString();
      spawnRateValue.textContent = currentConfig.spawnRate.toString();
      
      spawnRateSlider.addEventListener('input', (e) => {
        const value = parseInt((e.target as HTMLInputElement).value);
        this.configManager.set('particleSystem', { spawnRate: value });
        spawnRateValue.textContent = value.toString();
      });
    }
    
    // Particle Size Control
    if (particleSizeSlider && particleSizeValue) {
      const currentConfig = this.configManager.get('particleSystem');
      particleSizeSlider.value = currentConfig.sizeMultiplier.toString();
      particleSizeValue.textContent = currentConfig.sizeMultiplier.toFixed(1);
      
      particleSizeSlider.addEventListener('input', (e) => {
        const value = parseFloat((e.target as HTMLInputElement).value);
        this.configManager.set('particleSystem', { sizeMultiplier: value });
        particleSizeValue.textContent = value.toFixed(1);
      });
    }
  }
  
  /**
   * Setup individual particle type controls
   */
  private setupParticleTypeControls(): void {
    const particleTypes = this.configManager.get('particleTypes');
    
    for (const typeConfig of particleTypes) {
      this.setupTypeControl(typeConfig);
    }
  }
  
  private setupTypeControl(typeConfig: ParticleTypeConfig): void {
    const typeId = typeConfig.id;
    
    // Count controls
    const countSlider = document.getElementById(`type${typeId}Count`) as HTMLInputElement | null;
    const countValue = document.getElementById(`type${typeId}CountValue`) as HTMLSpanElement | null;
    
    // Size controls
    const sizeSlider = document.getElementById(`type${typeId}Size`) as HTMLInputElement | null;
    const sizeValue = document.getElementById(`type${typeId}SizeValue`) as HTMLSpanElement | null;
    
    // Color controls
    const colorInput = document.getElementById(`type${typeId}Color`) as HTMLInputElement | null;
    
    // Shape controls
    const shapeSelect = document.getElementById(`type${typeId}Shape`) as HTMLSelectElement | null;
    
    // Setup count controls
    if (countSlider && countValue) {
      countSlider.value = typeConfig.maxCount.toString();
      countValue.textContent = typeConfig.maxCount.toString();
      
      countSlider.addEventListener('input', (e) => {
        const value = parseInt((e.target as HTMLInputElement).value);
        this.configManager.updateParticleType(typeId, { maxCount: value });
        countValue.textContent = value.toString();
      });
    }
    
    // Setup size controls
    if (sizeSlider && sizeValue) {
      sizeSlider.value = typeConfig.sizeMult.toString();
      sizeValue.textContent = typeConfig.sizeMult.toFixed(1);
      
      sizeSlider.addEventListener('input', (e) => {
        const value = parseFloat((e.target as HTMLInputElement).value);
        this.configManager.updateParticleType(typeId, { sizeMult: value });
        sizeValue.textContent = value.toFixed(1);
      });
    }
    
    // Setup color controls
    if (colorInput) {
      const hexColor = '#' + typeConfig.color.toString(16).padStart(6, '0');
      colorInput.value = hexColor;
      
      colorInput.addEventListener('input', (e) => {
        const hexValue = (e.target as HTMLInputElement).value;
        const colorValue = this.hexStringToNumber(hexValue);
        this.configManager.updateParticleType(typeId, { color: colorValue });
      });
    }
    
    // Setup shape controls
    if (shapeSelect) {
      shapeSelect.value = typeConfig.shape;
      
      // Populate shape options if empty
      if (shapeSelect.options.length === 0) {
        this.populateShapeOptions(shapeSelect);
      }
      
      shapeSelect.addEventListener('change', (e) => {
        const shapeValue = (e.target as HTMLSelectElement).value as ShapeType;
        this.configManager.updateParticleType(typeId, { shape: shapeValue });
      });
    }
  }
  
  /**
   * Setup background toggle control
   */
  private setupBackgroundToggle(): void {
    const backgroundToggle = document.getElementById('backgroundToggle') as HTMLInputElement | null;
    
    if (backgroundToggle) {
      backgroundToggle.addEventListener('change', (e) => {
        const isWhiteBackground = (e.target as HTMLInputElement).checked;
        this.updateBackground(isWhiteBackground);
      });
    }
  }
  
  /**
   * Populate shape select options
   */
  private populateShapeOptions(selectElement: HTMLSelectElement): void {
    const shapes = this.textureGenerator.getAvailableShapes();
    
    shapes.forEach(shape => {
      const option = document.createElement('option');
      option.value = shape;
      option.textContent = this.formatShapeName(shape);
      selectElement.appendChild(option);
    });
  }
  
  /**
   * Format shape name for display
   */
  private formatShapeName(shape: ShapeType): string {
    switch (shape) {
      case 'circle': return 'Circle';
      case 'roundedSquare': return 'Rounded Square';
      case 'triangle': return 'Triangle';
      case 'diamond': return 'Diamond';
      default: return shape;
    }
  }
  
  /**
   * Convert hex string to number
   */
  private hexStringToNumber(hex: string): number {
    return parseInt(hex.replace('#', '0x'));
  }
  
  /**
   * Update background color
   */
  private updateBackground(isWhiteBackground: boolean): void {
    const body = document.body;
    body.style.backgroundImage = 'none';
    body.style.backgroundColor = isWhiteBackground ? '#ffffff' : '#000000';
    
    // Also update the render config
    const newBackgroundColor = isWhiteBackground ? 0xffffff : 0x000000;
    this.configManager.set('render', { backgroundColor: newBackgroundColor });
  }
  
  /**
   * Update all display values to match current configuration
   */
  private updateDisplayValues(): void {
    // Update global controls
    const particleSystem = this.configManager.get('particleSystem');
    this.updateElementText('particleCountValue', particleSystem.maxParticles.toString());
    this.updateElementText('spawnRateValue', particleSystem.spawnRate.toString());
    this.updateElementText('particleSizeValue', particleSystem.sizeMultiplier.toFixed(1));
    
    // Update type-specific controls
    const particleTypes = this.configManager.get('particleTypes');
    for (const typeConfig of particleTypes) {
      const typeId = typeConfig.id;
      this.updateElementText(`type${typeId}CountValue`, typeConfig.maxCount.toString());
      this.updateElementText(`type${typeId}SizeValue`, typeConfig.sizeMult.toFixed(1));
    }
  }
  
  /**
   * Helper to update element text content safely
   */
  private updateElementText(id: string, text: string): void {
    const element = document.getElementById(id);
    if (element) {
      element.textContent = text;
    }
  }
  
  /**
   * Add a new particle type control (for future extensibility)
   */
  addParticleTypeControl(typeConfig: ParticleTypeConfig): void {
    this.setupTypeControl(typeConfig);
  }
  
  /**
   * Remove particle type control (for future extensibility)
   */
  removeParticleTypeControl(typeId: number): void {
    const controlIds = [
      `type${typeId}Count`,
      `type${typeId}CountValue`,
      `type${typeId}Size`,
      `type${typeId}SizeValue`,
      `type${typeId}Color`,
      `type${typeId}Shape`
    ];
    
    controlIds.forEach(id => {
      const element = document.getElementById(id);
      if (element && element.parentNode) {
        element.parentNode.removeChild(element);
      }
    });
  }
  
  /**
   * Get control state for debugging
   */
  getControlState(): { [key: string]: string | number | boolean } {
    const state: { [key: string]: string | number | boolean } = {};
    
    // Collect input values
    const inputs = document.querySelectorAll('#controls input, #controls select');
    inputs.forEach((input: any) => {
      if (input.id) {
        if (input.type === 'checkbox') {
          state[input.id] = input.checked;
        } else if (input.type === 'range' || input.type === 'number') {
          state[input.id] = parseFloat(input.value) || 0;
        } else {
          state[input.id] = input.value;
        }
      }
    });
    
    return state;
  }
  
  /**
   * Refresh all controls to match current configuration
   */
  refresh(): void {
    this.updateDisplayValues();
    
    // Update slider values
    const particleSystem = this.configManager.get('particleSystem');
    this.updateSliderValue('particleCount', particleSystem.maxParticles);
    this.updateSliderValue('spawnRate', particleSystem.spawnRate);
    this.updateSliderValue('particleSize', particleSystem.sizeMultiplier);
    
    // Update type-specific sliders
    const particleTypes = this.configManager.get('particleTypes');
    for (const typeConfig of particleTypes) {
      const typeId = typeConfig.id;
      this.updateSliderValue(`type${typeId}Count`, typeConfig.maxCount);
      this.updateSliderValue(`type${typeId}Size`, typeConfig.sizeMult);
      
      // Update color input
      const colorInput = document.getElementById(`type${typeId}Color`) as HTMLInputElement;
      if (colorInput) {
        const hexColor = '#' + typeConfig.color.toString(16).padStart(6, '0');
        colorInput.value = hexColor;
      }
      
      // Update shape select
      const shapeSelect = document.getElementById(`type${typeId}Shape`) as HTMLSelectElement;
      if (shapeSelect) {
        shapeSelect.value = typeConfig.shape;
      }
    }
  }
  
  private updateSliderValue(id: string, value: number): void {
    const slider = document.getElementById(id) as HTMLInputElement;
    if (slider) {
      slider.value = value.toString();
    }
  }
}