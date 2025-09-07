// StepManager - Controls the two-step wizard flow
// Step 1: Configuration form
// Step 2: Three.js scene display

export enum Step {
  CONFIGURATION = 1,
  VISUALIZATION = 2
}

import { sessionStore, inferDaily, computeIntervals, SessionState } from "../stores/SessionStore";

export class StepManager {
  private currentStep: Step = Step.CONFIGURATION;
  private onStepChangeCallbacks: ((step: Step) => void)[] = [];
  private formContainer: HTMLDivElement | null = null;
  private manualEdited = { gps: false, trackers: false, telemetry: false, steps: false };

  constructor() {
    this.initializeStepUI();
  }

  private initializeStepUI(): void {
    // Create step navigation container
    const stepNavigation = document.createElement('div');
    stepNavigation.id = 'step-navigation';
    stepNavigation.innerHTML = `
      <div class="step-header">
        <h2 id="step-title">DataAura Configuration</h2>
        <div class="step-indicator">
          <span class="step-dot active" data-step="1">1</span>
          <span class="step-dot" data-step="2">2</span>
        </div>
      </div>
      <div class="step-buttons">
        <button id="prevBtn" style="display: none;">Previous</button>
        <button id="resetBtn" class="reset-button">Complete Reset</button>
        <button id="nextBtn">Start Visualization</button>
      </div>
    `;

    // Add styles for step navigation
    const stepStyles = document.createElement('style');
    stepStyles.textContent = `
      #step-navigation {
        position: fixed;
        top: 0;
        left: 0;
        right: 0;
        background: rgba(0, 0, 0, 0.9);
        color: white;
        padding: 20px;
        z-index: 2000;
        font-family: Arial, sans-serif;
      }

      .step-header {
        display: flex;
        justify-content: space-between;
        align-items: center;
        margin-bottom: 20px;
      }

      .step-header h2 {
        margin: 0;
        font-size: 24px;
      }

      .step-indicator {
        display: flex;
        gap: 20px;
      }

      .step-dot {
        width: 40px;
        height: 40px;
        border-radius: 50%;
        background: #333;
        color: white;
        display: flex;
        align-items: center;
        justify-content: center;
        font-weight: bold;
        transition: all 0.3s ease;
      }

      .step-dot.active {
        background: #4CAF50;
      }

      .step-dot.completed {
        background: #2196F3;
      }

      .step-buttons {
        display: flex;
        justify-content: space-between;
        gap: 10px;
      }

      .step-buttons button {
        padding: 12px 24px;
        border: none;
        border-radius: 6px;
        font-size: 16px;
        cursor: pointer;
        transition: all 0.3s ease;
      }

      #prevBtn {
        background: #666;
        color: white;
      }

      #prevBtn:hover {
        background: #777;
      }

      #nextBtn {
        background: #4CAF50;
        color: white;
      }

      #nextBtn:hover {
        background: #45a049;
      }

      .reset-button {
        background: #ff6b35 !important;
        color: white !important;
        font-weight: bold !important;
      }

      .reset-button:hover {
        background: #e55a2b !important;
      }

      /* Adjust controls panel for step layout */
      #controls {
        top: 120px;
        max-height: calc(100vh - 140px);
        overflow-y: auto;
      }

      /* Hide canvas initially */
      #root {
        display: none;
      }

      /* Step 2 specific styles */
      .step-2 #root {
        display: block;
      }

      .step-2 #controls {
        display: none;
      }

      .step-2 #step-navigation {
        background: rgba(0, 0, 0, 0.7);
        padding: 10px 20px;
      }

      .step-2 .step-header h2 {
        font-size: 18px;
      }
    `;

    // Insert navigation at the top of the page
    document.head.appendChild(stepStyles);
    document.body.insertBefore(stepNavigation, document.body.firstChild);

    // Create customization form overlay
    this.createCustomizationForm();

    // Set up event listeners
    this.setupEventListeners();
    this.updateStepDisplay();
  }

  private createCustomizationForm(): void {
    // Styles
    const styles = document.createElement('style');
    styles.id = 'customization-styles';
    styles.textContent = `
      #customization-form {
        position: fixed;
        inset: 80px 20px 20px 20px;
        background: linear-gradient(180deg, rgba(10,10,10,0.95), rgba(0,0,0,0.9));
        color: #eaeaea;
        border: 1px solid rgba(255,255,255,0.08);
        border-radius: 12px;
        padding: 24px;
        z-index: 1500;
        overflow: auto;
        opacity: 1;
        transition: opacity 300ms ease;
      }
      #customization-form.fade-out { opacity: 0; }
      #customization-form h3 { margin: 0 0 10px 0; }
      .form-section { margin-bottom: 20px; padding: 12px; background: rgba(255,255,255,0.03); border-radius: 8px; }
      .row { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; }
      .row-3 { display: grid; grid-template-columns: repeat(3, 1fr); gap: 16px; }
      .field { display: flex; flex-direction: column; gap: 6px; }
      .field label { font-size: 13px; color: #ccc; }
      .inline { display: flex; gap: 12px; align-items: center; flex-wrap: wrap; }
      .review { display: grid; grid-template-columns: repeat(5, 1fr); gap: 12px; }
      .review input { width: 100%; padding: 6px 8px; border-radius: 6px; border: 1px solid #333; background: #111; color: #fff; }
      select, input[type="number"], input[type="range"] { background: #111; color: #fff; border: 1px solid #333; border-radius: 6px; padding: 6px 8px; }
      .hint { font-size: 12px; color: #9aa; }
      .pill { padding: 6px 10px; border: 1px solid #333; border-radius: 999px; cursor: pointer; }
      .btn-primary { background: #4CAF50; border: none; color: #fff; padding: 10px 16px; border-radius: 8px; cursor: pointer; }
    `;
    document.head.appendChild(styles);

    // Container
    const container = document.createElement('div');
    container.id = 'customization-form';

    const s = sessionStore.get().selections;

    container.innerHTML = `
      <div class="form-section">
        <h3>Time Compression</h3>
        <div class="row">
          <div class="field">
            <label for="compressionSlider">24h compressed to minutes (× factor)</label>
            <input id="compressionSlider" type="range" min="24" max="1000" step="1" value="${s.compressionFactor}">
            <div class="hint">Current: <span id="compressionLabel"></span></div>
          </div>
          <div class="field">
            <label>Reduced motion</label>
            <div class="inline"><input id="reducedMotion" type="checkbox" ${s.reducedMotion ? 'checked' : ''}> <span class="hint">Optional, default off</span></div>
          </div>
        </div>
      </div>

      <div class="form-section">
        <h3>GPS</h3>
        <div class="row">
          <div class="field">
            <label for="gpsMode">Is location on most of the day?</label>
            <select id="gpsMode">
              <option value="always">Always</option>
              <option value="navigating">Only when navigating</option>
              <option value="off">Off</option>
              <option value="unknown">I don't know</option>
            </select>
          </div>
        </div>
      </div>

      <div class="form-section">
        <h3>Trackers</h3>
        <div class="row">
          <div class="field">
            <label for="sitesPerDay">How many sites/apps per day?</label>
            <input id="sitesPerDay" type="range" min="0" max="200" step="1" value="${s.sitesPerDay}">
            <div class="hint"><span id="sitesPerDayLabel"></span> per day</div>
          </div>
          <div class="field">
            <label for="blockingLevel">Ad/tracker blocking?</label>
            <select id="blockingLevel">
              <option value="none">None</option>
              <option value="some">Some</option>
              <option value="strict">Strict</option>
              <option value="unknown">I don't know</option>
            </select>
          </div>
        </div>
      </div>

      <div class="form-section">
        <h3>App telemetry</h3>
        <div class="row">
          <div class="field">
            <label for="appsOpenedPerDay">How many apps do you open per day?</label>
            <input id="appsOpenedPerDay" type="range" min="0" max="200" step="1" value="${s.appsOpenedPerDay}">
            <div class="hint"><span id="appsOpenedPerDayLabel"></span> per day</div>
          </div>
          <div class="field">
            <label for="backgroundRefresh">Background refresh allowed?</label>
            <select id="backgroundRefresh">
              <option value="yes">Yes</option>
              <option value="no">No</option>
              <option value="unknown">I don't know</option>
            </select>
          </div>
        </div>
      </div>

      <div class="form-section">
        <h3>Fitness</h3>
        <div class="row">
          <div class="field">
            <label for="wearableUse">Do you wear a smartwatch/band daily?</label>
            <select id="wearableUse">
              <option value="yes">Yes</option>
              <option value="no">No</option>
              <option value="unknown">I don't know</option>
            </select>
          </div>
          <div class="field">
            <label for="stepsInput">Typical steps/day? (optional)</label>
            <input id="stepsInput" type="number" min="0" max="40000" step="100" placeholder="Leave empty to infer" ${s.stepsInput == null ? '' : `value="${s.stepsInput}"`}>
          </div>
        </div>
      </div>

      <div class="form-section">
        <h3>Review (editable)</h3>
        <div class="review">
          <div class="field"><label>gpsPerDay</label><input id="gpsPerDay" type="number" min="0"></div>
          <div class="field"><label>trackersPerDay</label><input id="trackersPerDay" type="number" min="0"></div>
          <div class="field"><label>telemetryPerDay</label><input id="telemetryPerDay" type="number" min="0"></div>
          <div class="field"><label>stepsPerDay</label><input id="stepsPerDay" type="number" min="0"></div>
          <div class="field"><label>Compression ×</label><input id="compressionDisplay" type="number" min="1"></div>
        </div>
      </div>

      <div class="form-section">
        <h3>Calculated Particles (debug)</h3>
        <div class="row-3">
          <div class="field"><label>GPS interval (ms)</label><span id="calc_gpsInterval">-</span></div>
          <div class="field"><label>Trackers interval (ms)</label><span id="calc_trackersInterval">-</span></div>
          <div class="field"><label>Telemetry interval (ms)</label><span id="calc_telemetryInterval">-</span></div>
        </div>
        <div class="row-3" style="margin-top:10px;">
          <div class="field"><label>Steps interval (ms)</label><span id="calc_stepsInterval">-</span></div>
          <div class="field"><label>Spawn rate (ms)</label><span id="calc_spawnRate">-</span></div>
          <div class="field"><label>Compressed day (ms)</label><span id="calc_compressedDay">-</span></div>
        </div>
        <div class="row-3" style="margin-top:10px;">
          <div class="field"><label>GPS max concurrent</label><span id="calc_maxGPS">-</span></div>
          <div class="field"><label>Trackers max concurrent</label><span id="calc_maxTrackers">-</span></div>
          <div class="field"><label>Telemetry max concurrent</label><span id="calc_maxTelemetry">-</span></div>
        </div>
        <div class="row-3" style="margin-top:10px;">
          <div class="field"><label>Steps max concurrent</label><span id="calc_maxSteps">-</span></div>
          <div class="field"><label>Total maxParticles</label><span id="calc_maxParticles">-</span></div>
          <div class="field"><label>Reduced motion scale</label><span id="calc_motionScale">-</span></div>
        </div>
        <div class="hint" style="margin-top:8px;">Values mirror DataAuraApp.applySession for comparison with debug logs.</div>
      </div>
    `;

    document.body.appendChild(container);
    this.formContainer = container;

    // Set selects to current values
    (document.getElementById('gpsMode') as HTMLSelectElement).value = s.gpsMode;
    (document.getElementById('blockingLevel') as HTMLSelectElement).value = s.blockingLevel;
    (document.getElementById('backgroundRefresh') as HTMLSelectElement).value = s.backgroundRefresh;
    (document.getElementById('wearableUse') as HTMLSelectElement).value = s.wearableUse;

    // Hook up events and initial render
    this.bindFormEvents();
    this.updateInferencesAndReview();
  }

  private setupEventListeners(): void {
    const nextBtn = document.getElementById('nextBtn') as HTMLButtonElement;
    const prevBtn = document.getElementById('prevBtn') as HTMLButtonElement;
    const resetBtn = document.getElementById('resetBtn') as HTMLButtonElement;

    nextBtn?.addEventListener('click', () => {
      this.handleContinue();
    });

    prevBtn?.addEventListener('click', () => {
      (window as any).resetDataAura?.();
    });

    resetBtn?.addEventListener('click', () => {
      if (confirm('Are you sure you want to reset and return to settings? This will reset all settings and return to Step 1.')) {
        (window as any).resetDataAura?.();
      }
    });
  }

  public getCurrentStep(): Step {
    return this.currentStep;
  }

  public nextStep(): boolean {
    if (this.currentStep === Step.CONFIGURATION) {
      this.setStep(Step.VISUALIZATION);
      return true;
    }
    return false;
  }

  public previousStep(): boolean {
    if (this.currentStep === Step.VISUALIZATION) {
      this.setStep(Step.CONFIGURATION);
      return true;
    }
    return false;
  }

  public setStep(step: Step): void {
    this.currentStep = step;
    this.updateStepDisplay();
    this.notifyStepChange();
  }

  private updateStepDisplay(): void {
    const stepTitle = document.getElementById('step-title');
    const nextBtn = document.getElementById('nextBtn') as HTMLButtonElement;
    const prevBtn = document.getElementById('prevBtn') as HTMLButtonElement;
    const stepDots = document.querySelectorAll('.step-dot');

    // Update body class for CSS targeting
    document.body.className = `step-${this.currentStep}`;

    // Toggle external controls visibility to ensure fullscreen form on step 1
    const controls = document.getElementById('controls') as HTMLElement | null;
    if (controls) {
      controls.style.display = 'none';
    }
    // Show/hide customization form appropriately
    const form = this.formContainer || (document.getElementById('customization-form') as HTMLDivElement | null);
    if (form) {
      if (this.currentStep === Step.CONFIGURATION) {
        form.style.display = 'block';
        form.classList.remove('fade-out');
      } else {
        form.style.display = 'none';
      }
    }

    // Update step indicators
    stepDots.forEach((dot, index) => {
      const stepNumber = index + 1;
      dot.classList.remove('active', 'completed');
      
      if (stepNumber === this.currentStep) {
        dot.classList.add('active');
      } else if (stepNumber < this.currentStep) {
        dot.classList.add('completed');
      }
    });

    // Update content based on current step
    switch (this.currentStep) {
      case Step.CONFIGURATION:
        if (stepTitle) stepTitle.textContent = 'DataAura Configuration';
        if (nextBtn) {
          nextBtn.textContent = 'Start Visualization';
          nextBtn.style.display = 'block';
        }
        if (prevBtn) prevBtn.style.display = 'none';
        break;

      case Step.VISUALIZATION:
        if (stepTitle) stepTitle.textContent = 'DataAura Visualization';
        if (nextBtn) nextBtn.style.display = 'none';
        if (prevBtn) {
          prevBtn.textContent = 'Back to Settings';
          prevBtn.style.display = 'block';
        }
        break;
    }
  }

  public onStepChange(callback: (step: Step) => void): void {
    this.onStepChangeCallbacks.push(callback);
  }

  private notifyStepChange(): void {
    this.onStepChangeCallbacks.forEach(callback => callback(this.currentStep));
  }

  public isVisualizationStep(): boolean {
    return this.currentStep === Step.VISUALIZATION;
  }

  public isConfigurationStep(): boolean {
    return this.currentStep === Step.CONFIGURATION;
  }

  public resetFormFromStore(): void {
    // Reset manual edit flags
    this.manualEdited = { gps: false, trackers: false, telemetry: false, steps: false };

    const getEl = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
    const s = sessionStore.get().selections;

    // Inputs from selections
    const compressionSlider = getEl<HTMLInputElement>('compressionSlider');
    const compressionDisplay = getEl<HTMLInputElement>('compressionDisplay');
    const reducedMotion = getEl<HTMLInputElement>('reducedMotion');

    const gpsMode = getEl<HTMLSelectElement>('gpsMode');
    const sitesPerDay = getEl<HTMLInputElement>('sitesPerDay');
    const blockingLevel = getEl<HTMLSelectElement>('blockingLevel');

    const appsOpenedPerDay = getEl<HTMLInputElement>('appsOpenedPerDay');
    const backgroundRefresh = getEl<HTMLSelectElement>('backgroundRefresh');

    const wearableUse = getEl<HTMLSelectElement>('wearableUse');
    const stepsInput = getEl<HTMLInputElement>('stepsInput');

    // Set values based on store
    if (compressionSlider) compressionSlider.value = String(s.compressionFactor);
    if (compressionDisplay) compressionDisplay.value = String(s.compressionFactor);
    if (reducedMotion) reducedMotion.checked = !!s.reducedMotion;

    if (gpsMode) gpsMode.value = s.gpsMode;
    if (sitesPerDay) sitesPerDay.value = String(s.sitesPerDay);
    if (blockingLevel) blockingLevel.value = s.blockingLevel;

    if (appsOpenedPerDay) appsOpenedPerDay.value = String(s.appsOpenedPerDay);
    if (backgroundRefresh) backgroundRefresh.value = s.backgroundRefresh;

    if (wearableUse) wearableUse.value = s.wearableUse;
    if (stepsInput) {
      if (s.stepsInput == null) stepsInput.value = '';
      else stepsInput.value = String(s.stepsInput);
    }

    // Update labels and dependent fields
    const sitesLbl = getEl<HTMLSpanElement>('sitesPerDayLabel');
    if (sitesLbl && sitesPerDay) sitesLbl.textContent = String(sitesPerDay.value);
    const appsLbl = getEl<HTMLSpanElement>('appsOpenedPerDayLabel');
    if (appsLbl && appsOpenedPerDay) appsLbl.textContent = String(appsOpenedPerDay.value);

    this.updateCompressionLabel();
    this.updateInferencesAndReview();
    this.updateCalculatedParticles();
  }

  private bindFormEvents(): void {
    const getEl = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

    const compressionSlider = getEl<HTMLInputElement>('compressionSlider');
    const compressionDisplay = getEl<HTMLInputElement>('compressionDisplay');
    const reducedMotion = getEl<HTMLInputElement>('reducedMotion');

    const gpsMode = getEl<HTMLSelectElement>('gpsMode');
    const sitesPerDay = getEl<HTMLInputElement>('sitesPerDay');
    const blockingLevel = getEl<HTMLSelectElement>('blockingLevel');

    const appsOpenedPerDay = getEl<HTMLInputElement>('appsOpenedPerDay');
    const backgroundRefresh = getEl<HTMLSelectElement>('backgroundRefresh');

    const wearableUse = getEl<HTMLSelectElement>('wearableUse');
    const stepsInput = getEl<HTMLInputElement>('stepsInput');

    const gpsPerDay = getEl<HTMLInputElement>('gpsPerDay');
    const trackersPerDay = getEl<HTMLInputElement>('trackersPerDay');
    const telemetryPerDay = getEl<HTMLInputElement>('telemetryPerDay');
    const stepsPerDay = getEl<HTMLInputElement>('stepsPerDay');

    const updateSitesLabel = () => {
      const lbl = getEl<HTMLSpanElement>('sitesPerDayLabel');
      if (lbl) lbl.textContent = String(sitesPerDay.value);
    };
    const updateAppsLabel = () => {
      const lbl = getEl<HTMLSpanElement>('appsOpenedPerDayLabel');
      if (lbl) lbl.textContent = String(appsOpenedPerDay.value);
    };

    // initial labels
    updateSitesLabel();
    updateAppsLabel();
    this.updateCompressionLabel();

    compressionSlider.addEventListener('input', () => {
      const factor = Math.max(1, parseInt(compressionSlider.value, 10) || 1);
      sessionStore.updateSelections({ compressionFactor: factor });
      compressionDisplay.value = String(factor);
      this.updateCompressionLabel();
      this.updateCalculatedParticles();
    });

    compressionDisplay.addEventListener('input', () => {
      const factor = Math.max(1, parseInt(compressionDisplay.value, 10) || 1);
      sessionStore.updateSelections({ compressionFactor: factor });
      compressionSlider.value = String(factor);
      this.updateCompressionLabel();
      this.updateCalculatedParticles();
    });

    reducedMotion.addEventListener('change', () => {
      sessionStore.updateSelections({ reducedMotion: reducedMotion.checked });
      this.updateCalculatedParticles();
    });

    gpsMode.addEventListener('change', () => {
      sessionStore.updateSelections({ gpsMode: gpsMode.value as any });
      this.updateInferencesAndReview();
    });

    sitesPerDay.addEventListener('input', () => {
      updateSitesLabel();
      sessionStore.updateSelections({ sitesPerDay: Math.max(0, parseInt(sitesPerDay.value, 10) || 0) });
      this.updateInferencesAndReview();
    });

    blockingLevel.addEventListener('change', () => {
      sessionStore.updateSelections({ blockingLevel: blockingLevel.value as any });
      this.updateInferencesAndReview();
    });

    appsOpenedPerDay.addEventListener('input', () => {
      updateAppsLabel();
      sessionStore.updateSelections({ appsOpenedPerDay: Math.max(0, parseInt(appsOpenedPerDay.value, 10) || 0) });
      this.updateInferencesAndReview();
    });

    backgroundRefresh.addEventListener('change', () => {
      sessionStore.updateSelections({ backgroundRefresh: backgroundRefresh.value as any });
      this.updateInferencesAndReview();
    });

    wearableUse.addEventListener('change', () => {
      sessionStore.updateSelections({ wearableUse: wearableUse.value as any });
      this.updateInferencesAndReview();
    });

    stepsInput.addEventListener('input', () => {
      const v = stepsInput.value.trim();
      const parsed = v === '' ? null : Math.max(0, parseInt(v, 10) || 0);
      sessionStore.updateSelections({ stepsInput: parsed });
      this.updateInferencesAndReview();
    });

    // Manual overrides via review inputs
    gpsPerDay.addEventListener('input', () => {
      this.manualEdited.gps = true;
      const val = Math.max(0, parseInt(gpsPerDay.value, 10) || 0);
      sessionStore.updateInferred({ gpsPerDay: val });
      this.updateCalculatedParticles();
    });
    trackersPerDay.addEventListener('input', () => {
      this.manualEdited.trackers = true;
      const val = Math.max(0, parseInt(trackersPerDay.value, 10) || 0);
      sessionStore.updateInferred({ trackersPerDay: val });
      this.updateCalculatedParticles();
    });
    telemetryPerDay.addEventListener('input', () => {
      this.manualEdited.telemetry = true;
      const val = Math.max(0, parseInt(telemetryPerDay.value, 10) || 0);
      sessionStore.updateInferred({ telemetryPerDay: val });
      this.updateCalculatedParticles();
    });
    stepsPerDay.addEventListener('input', () => {
      this.manualEdited.steps = true;
      const val = Math.max(0, parseInt(stepsPerDay.value, 10) || 0);
      sessionStore.updateInferred({ stepsPerDay: val });
      this.updateCalculatedParticles();
    });
  }

  private updateCompressionLabel(): void {
    const s = sessionStore.get().selections;
    const minutes = Math.max(1, Math.round(1440 / Math.max(1, s.compressionFactor)));
    const label = document.getElementById('compressionLabel');
    if (label) label.textContent = `×${s.compressionFactor} (24h → ${minutes}m)`;
  }

  private updateInferencesAndReview(): void {
    const sel = sessionStore.get().selections;
    let inf = inferDaily(sel);

    const getNum = (id: string) => {
      const el = document.getElementById(id) as HTMLInputElement | null;
      if (!el) return null;
      const v = parseInt(el.value, 10);
      return isNaN(v) ? null : Math.max(0, v);
    };

    if (this.manualEdited.gps) {
      const v = getNum('gpsPerDay'); if (v != null) inf.gpsPerDay = v;
    }
    if (this.manualEdited.trackers) {
      const v = getNum('trackersPerDay'); if (v != null) inf.trackersPerDay = v;
    }
    if (this.manualEdited.telemetry) {
      const v = getNum('telemetryPerDay'); if (v != null) inf.telemetryPerDay = v;
    }
    if (this.manualEdited.steps) {
      const v = getNum('stepsPerDay'); if (v != null) inf.stepsPerDay = v;
    }

    sessionStore.updateInferred(inf);

    // Write back to review inputs
    const gpsEl = document.getElementById('gpsPerDay') as HTMLInputElement | null;
    const trkEl = document.getElementById('trackersPerDay') as HTMLInputElement | null;
    const telEl = document.getElementById('telemetryPerDay') as HTMLInputElement | null;
    const stpEl = document.getElementById('stepsPerDay') as HTMLInputElement | null;
    const compEl = document.getElementById('compressionDisplay') as HTMLInputElement | null;

    if (gpsEl) gpsEl.value = String(inf.gpsPerDay);
    if (trkEl) trkEl.value = String(inf.trackersPerDay);
    if (telEl) telEl.value = String(inf.telemetryPerDay);
    if (stpEl) stpEl.value = String(inf.stepsPerDay);
    if (compEl) compEl.value = String(sel.compressionFactor);

    // Update dynamic labels
    const spdLbl = document.getElementById('sitesPerDayLabel');
    if (spdLbl) spdLbl.textContent = String(sel.sitesPerDay);
    const appsLbl = document.getElementById('appsOpenedPerDayLabel');
    if (appsLbl) appsLbl.textContent = String(sel.appsOpenedPerDay);
    this.updateCompressionLabel();

    // Update calculated particle values
    this.updateCalculatedParticles();
  }

  private updateCalculatedParticles(): void {
    const st = sessionStore.get();
    const sel = st.selections;
    const inf = st.inferred;

    // Compute intervals from current inferred + compression locally (do not mutate store here)
    const iv = computeIntervals(inf, sel.compressionFactor);

    const scale = sel.reducedMotion ? 1.8 : 1.0;
    const lifetimeMs = sel.reducedMotion ? 6000 : 8000;
    const scaled = (ms: number | null) => (ms == null ? null : Math.round(ms * scale));

    const gpsI = scaled(iv.gpsIntervalMs);
    const trkI = scaled(iv.trackersIntervalMs);
    const telI = scaled(iv.telemetryIntervalMs);
    const stpI = scaled(iv.stepsIntervalMs);

    const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));
    const maxFor = (ms: number | null) => (ms == null ? 0 : clamp(Math.ceil(lifetimeMs / Math.max(1, ms)), 0, 10000));

    const maxGPS = maxFor(gpsI);
    const maxTrackers = maxFor(trkI);
    const maxTelemetry = maxFor(telI);
    const maxSteps = maxFor(stpI);

    const nonNull = [gpsI, trkI, telI, stpI].filter((v): v is number => v != null && isFinite(v));
    const spawnRate = nonNull.length > 0 ? Math.max(1, Math.min(...nonNull)) : null;

    const sum = maxGPS + maxTrackers + maxTelemetry + maxSteps;
    const maxParticles = clamp(sum + 500, 0, 10000);

    const setText = (id: string, v: number | string | null) => {
      const el = document.getElementById(id);
      if (el) el.textContent = v == null ? '-' : String(v);
    };

    setText('calc_gpsInterval', gpsI);
    setText('calc_trackersInterval', trkI);
    setText('calc_telemetryInterval', telI);
    setText('calc_stepsInterval', stpI);

    setText('calc_maxGPS', maxGPS);
    setText('calc_maxTrackers', maxTrackers);
    setText('calc_maxTelemetry', maxTelemetry);
    setText('calc_maxSteps', maxSteps);

    setText('calc_spawnRate', spawnRate);
    setText('calc_maxParticles', maxParticles);
    setText('calc_compressedDay', iv.compressedDayMs);
    setText('calc_motionScale', sel.reducedMotion ? '1.8 (reduced)' : '1.0 (normal)');
  }

  private handleContinue(): void {
    // Compute intervals and store everything
    const st = sessionStore.get();
    const intervals = computeIntervals(st.inferred, st.selections.compressionFactor);
    sessionStore.updateIntervals(intervals);
    sessionStore.set({ ready: true });

    // Fade out form then proceed
    if (this.formContainer) {
      this.formContainer.classList.add('fade-out');
      setTimeout(() => {
        if (this.formContainer) this.formContainer.style.display = 'none';
        this.nextStep();
      }, 300);
    } else {
      this.nextStep();
    }
  }
}
