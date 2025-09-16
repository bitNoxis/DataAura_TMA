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
  // Wizard state for multi-step questionnaire
  private formStep: number = 0;
  private readonly formStepTitles: string[] = [
    'Time Compression',
    'GPS Location Data',
    'Trackers',
    'App telemetry',
    'Health Data'
  ];

  constructor() {
    this.initializeStepUI();
  }

  private initializeStepUI(): void {
    // Create step navigation container
    const stepNavigation = document.createElement('div');
    stepNavigation.id = 'step-navigation';
    stepNavigation.innerHTML = `
      <div class="step-header">
        <h2 id="step-title" class="brand-title">Data Aura · Setup</h2>
        <div style="display:flex;flex-direction:column;align-items:flex-end;gap:8px;">
          <div class="step-indicator" aria-label="Steps">
            <span class="step-dot active" data-step="1" aria-label="Configure">1</span>
            <span class="step-dot" data-step="2" aria-label="Visualize">2</span>
          </div>
          <div class="step-progress" style="width:140px;height:4px;background:rgba(255,255,255,0.08);border-radius:999px;overflow:hidden;">
            <div id="stepProgressBar" style="width:50%;height:100%;background:linear-gradient(90deg, var(--gps), var(--accent));box-shadow:0 0 12px rgba(89,227,255,0.5);"></div>
          </div>
        </div>
      </div>
      <div class="step-buttons">
        <button id="prevBtn" class="btn btn-ghost" style="display: none;">Previous</button>
        <button id="resetBtn" class="btn btn-danger">Complete Reset</button>
        <button id="nextBtn" class="btn btn-primary">Start Visualization</button>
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

    // Additional theme overrides using design system variables
    const stepStyles2 = document.createElement('style');
    stepStyles2.textContent = `
      #step-navigation { display: none !important; }
      body.step-1 { overflow: hidden; }
    `;
    document.head.appendChild(stepStyles2);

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
        overflow: visible;
        opacity: 1;
        transition: opacity 300ms ease;
      }
      #customization-form.fade-out { opacity: 0; }
      #customization-form h3 { margin: 0 0 10px 0; }
      .form-section { margin-bottom: 14px; padding: 10px; background: rgba(255,255,255,0.03); border-radius: 8px; }
      .row { display: grid; grid-template-columns: 1fr; gap: 12px; }
      .row-3 { display: grid; grid-template-columns: repeat(3, 1fr); gap: 12px; }
      .field { display: flex; flex-direction: column; gap: 6px; }
      .field label { font-size: 13px; color: #ccc; }
      .inline { display: flex; gap: 10px; align-items: center; flex-wrap: wrap; }
      .review { display: grid; grid-template-columns: repeat(5, 1fr); gap: 12px; }
      .review input { width: 100%; padding: 6px 8px; border-radius: 6px; border: 1px solid #333; background: #111; color: #fff; }
      select, input[type="number"], input[type="range"] { background: #111; color: #fff; border: 1px solid #333; border-radius: 6px; padding: 6px 8px; }
      .hint { font-size: 12px; color: #9aa; }
      .pill { padding: 6px 10px; border: 1px solid #333; border-radius: 999px; cursor: pointer; }
      .btn-primary { background: linear-gradient(135deg, var(--accent), #2b8fff); border: none; color: #001018; padding: 10px 16px; border-radius: 10px; cursor: pointer; box-shadow: 0 10px 30px rgba(89,227,255,0.35); }
    `;
    document.head.appendChild(styles);

    // Override to center as frosted glass card
    const styles2 = document.createElement('style');
    styles2.textContent = `
      #customization-form {
        position: fixed;
        /* Clear any previous inset values that could push the card down */
        inset: auto;
        bottom: auto; right: auto;
        top: 50%; left: 50%;
        transform: translate(-50%, -50%) scale(var(--form-scale, 1));
        transform-origin: center;
        width: min(900px, calc(100vw - 48px));
        overflow: hidden;
        background: var(--glass);
        backdrop-filter: blur(18px) saturate(1.35);
        -webkit-backdrop-filter: blur(18px) saturate(1.35);
        color: var(--text-0);
        border: 1px solid var(--stroke);
        border-radius: 16px;
        padding: 16px 16px 12px 16px;
        box-shadow: 0 26px 80px rgba(0,0,0,0.55);
      }
      #customization-form h3 { margin: 0 0 8px 0; font-weight: 700; }
      .form-section { margin-bottom: 24px; padding: 20px; background: rgba(255,255,255,0.03); border-radius: 14px; border: 1px solid rgba(255,255,255,0.06); box-shadow: 0 4px 16px rgba(0,0,0,0.1); }
      .row { display: grid; grid-template-columns: 1fr; gap: 12px; }
      .row-3 { display: grid; grid-template-columns: repeat(3, 1fr); gap: 12px; }
      .field { display: flex; flex-direction: column; gap: 8px; }
      .field label { font-size: 14px; color: var(--text-0); font-weight: 600; letter-spacing: 0.2px; }
      .review input, select, input[type="number"] { width: 100%; padding: 8px 10px; border-radius: 10px; border: 1px solid #1f2530; background: #0e1116; color: var(--text-0); }
      .hint { font-size: 12px; color: var(--muted); line-height: 1.4; }
      .hint.description { font-size: 13px; color: var(--text-1); opacity: 0.9; }
      .hint.mapping { font-weight: 500; color: var(--accent); opacity: 0.95; }

      /* Ensure no scrollbars in configuration step */
      body.step-1 { overflow: hidden; }

      /* Scale fallback for shorter viewports to avoid any scrolling */
      @media (max-height: 900px) { #customization-form { --form-scale: 0.98; } }
      @media (max-height: 820px) { #customization-form { --form-scale: 0.95; } }
      @media (max-height: 760px) { #customization-form { --form-scale: 0.92; } }
      @media (max-height: 700px) { #customization-form { --form-scale: 0.88; } }
      @media (max-height: 640px) { #customization-form { --form-scale: 0.85; } }
      @media (max-height: 580px) { #customization-form { --form-scale: 0.82; } }
      @media (max-height: 540px) { #customization-form { --form-scale: 0.80; } }
    `;
    document.head.appendChild(styles2);

    // Wizard-specific styles (dots, step visibility, subtle transitions)
    const stylesWizard = document.createElement('style');
    stylesWizard.textContent = `
      .w-dot { width: 10px; height: 10px; border-radius: 999px; display:inline-block; background:#1b1f25; box-shadow: inset 0 0 0 1px #243140; }
      .w-dot.active { background: radial-gradient(120% 120% at 50% 30%, rgba(89,227,255,0.6), rgba(27,31,37,1)); box-shadow: 0 0 10px rgba(89,227,255,0.5), inset 0 0 0 1px rgba(89,227,255,0.7); }
      #customization-form .step { opacity: 1; transform: translateY(0); transition: opacity .3s ease, transform .3s ease; }
      #customization-form .step[aria-hidden="true"] { opacity: 0; transform: translateY(8px); pointer-events: none; }
      #customization-form .row > * { min-width: 0; }
      #customization-form input, #customization-form select { max-width: 100%; box-sizing: border-box; }
      /* Remove number input spinners to avoid size jumps */
      #customization-form input[type=number] { -moz-appearance: textfield; }
      #customization-form input[type=number]::-webkit-outer-spin-button,
      #customization-form input[type=number]::-webkit-inner-spin-button { -webkit-appearance: none; margin: 0; }
      @media (prefers-reduced-motion: reduce) { #customization-form .step { transition: none; } }
    `;
    document.head.appendChild(stylesWizard);

    // Range slider styling override to remove rectangular borders and provide custom track/thumb
    const stylesRange = document.createElement('style');
    stylesRange.textContent = `
      /* Align slider fields with adjacent selects in the same row */
      #customization-form .row { align-items: center; }
      #customization-form .field .hint { padding-left: 12px; line-height: 1.4; }

      #customization-form input[type="range"] {
        -webkit-appearance: none;
        appearance: none;
        width: 100%;
        height: 8px;
        background: #1b1f25;
        border-radius: 999px;
        border: none;
        padding: 0;
        outline: none;
        margin-top: 6px; /* breathing room so thumb never overlaps labels */
      }
      #customization-form input[type="range"]::-webkit-slider-runnable-track {
        height: 8px;
        background: linear-gradient(90deg, rgba(89,227,255,0.25), rgba(179,135,255,0.25));
        border-radius: 999px;
      }
      #customization-form input[type="range"]::-webkit-slider-thumb {
        -webkit-appearance: none;
        appearance: none;
        width: 18px;
        height: 18px;
        margin-top: -5px;
        background: var(--accent);
        border-radius: 50%;
        border: none;
        box-shadow: 0 0 0 4px rgba(89,227,255,0.18), 0 0 10px rgba(89,227,255,0.45);
        cursor: pointer;
      }
      #customization-form input[type="range"]::-moz-range-track {
        height: 8px;
        background: #1b1f25;
        border: none;
        border-radius: 999px;
      }
      #customization-form input[type="range"]::-moz-range-thumb {
        width: 18px;
        height: 18px;
        background: var(--accent);
        border-radius: 50%;
        border: none;
        box-shadow: 0 0 0 4px rgba(89,227,255,0.18), 0 0 10px rgba(89,227,255,0.45);
        cursor: pointer;
      }
      #customization-form input[type="range"]:focus {
        outline: none;
      }
    `;
    document.head.appendChild(stylesRange);

    // Actions layout and mobile spacing styles
    const stylesActions = document.createElement('style');
    stylesActions.textContent = `
      /* Wizard action bar layout */
      #customization-form .form-actions { padding-top: 6px; }
      #customization-form .actions-left { display:flex; gap: 8px; align-items:center; }
      #customization-form .actions-right { display:flex; gap: 12px; align-items:center; justify-content:flex-end; }

      /* Make Next more prominent vs Back */
      #customization-form #wizardNext.btn-primary { filter: drop-shadow(0 0 10px rgba(89,227,255,0.35)); }
      #customization-form #wizardBack.btn-ghost:hover { box-shadow: 0 4px 12px rgba(0,0,0,0.25); transform: translateY(-0.5px); }

      /* De-emphasize Reset visually */
      #customization-form #resetFromFormBtn.btn-ghost { opacity: 0.82; }
      #customization-form #resetFromFormBtn.btn-ghost:hover { opacity: 1; }

      /* Increase hit separation on small screens */
      @media (max-width: 640px) { #customization-form .actions-right { gap: 18px; } }
      @media (max-width: 480px) { #customization-form .actions-right { gap: 22px; } }
    `;
    document.head.appendChild(stylesActions);

    // Tiny preview animations and visuals (reduced-motion aware)
    const stylesMini = document.createElement('style');
    stylesMini.textContent = `
      .mini, .mini-preview { position: relative; display:inline-flex; align-items:center; justify-content:center; }
      .mini-preview { width: 72px; height: 48px; border-radius: 10px; border: 1px solid rgba(255,255,255,0.06); background: rgba(255,255,255,0.02); box-shadow: inset 0 0 0 1px rgba(255,255,255,0.02); }
      .mini-gps, .mini-trackers, .mini-telemetry, .mini-steps { position: relative; }
      .mini-gps::before { content:''; width: 10px; height: 10px; border-radius: 50%; background: var(--gps); }
      .mini-trackers::before { content:''; width: 12px; height: 12px; background: var(--trackers); border-radius: 3px; }
      .mini-telemetry::before { content:''; width: 18px; height: 18px; border-radius:50%; background: var(--telemetry); filter: blur(3px); opacity: 0.65; }
      .mini-steps::before { content:''; position:absolute; width: 12px; height: 12px; border-radius:50%; border: 2px solid rgba(255,111,160,0.7); }
    `;
    document.head.appendChild(stylesMini);

    // Container
    const container = document.createElement('div');
    container.id = 'customization-form';

    const s = sessionStore.get().selections;

    container.innerHTML = `
      <div class="wizard-header" style="display:flex;flex-direction:column;gap:10px;margin-bottom:8px;">
        <div class="wizard-top" style="display:flex;align-items:center;justify-content:space-between;gap:12px;">
          <div id="wizardTitle" class="brand-title" style="font-size:16px;opacity:0.9;">Time Compression</div>
          <div class="wizard-dots" style="display:flex;gap:8px;">
            <span class="w-dot" data-i="0"></span>
            <span class="w-dot" data-i="1"></span>
            <span class="w-dot" data-i="2"></span>
            <span class="w-dot" data-i="3"></span>
            <span class="w-dot" data-i="4"></span>
          </div>
        </div>
        <div class="wizard-progress" style="width:100%;height:3px;background:rgba(255,255,255,0.08);border-radius:999px;overflow:hidden;">
          <div id="wizardBar" style="width:0%;height:100%;background:linear-gradient(90deg, var(--gps), var(--accent));box-shadow:0 0 10px rgba(89,227,255,0.45);"></div>
        </div>
      </div>

      <div class="form-section step" data-step="0">
        <h3>Digital Day Duration</h3>
        <div class="row">
          <div class="field">
            <label for="compressionSlider">In what time do you want to see your estimated digital aura of one day?</label>
            <input id="compressionSlider" type="range" min="144" max="2880" step="1" value="${s.compressionFactor}">
            <div class="hint">Compression: <span id="compressionLabel"></span></div>
            <div class="hint description">Your 24-hour digital footprint will be visualized as an accelerated temporal flow, condensing a full day of data transmission into this viewing window.</div>
          </div>
        </div>
      </div>

      <div class="form-section step" data-step="1" style="display:none;">
        <h3>Location Services</h3>
        <div class="row" style="align-items:flex-start;">
          <div class="field">
            <label for="gpsMode">Do you have GPS enabled on your device?</label>
            <select id="gpsMode">
              <option value="always">Continuous tracking</option>
              <option value="navigating">Navigation-only</option>
              <option value="off">Disabled</option>
              <option value="unknown">Uncertain</option>
            </select>
            <div class="hint description">Location services create continuous spatial data streams through coordinate transmissions to mapping services, app analytics, and system logs.</div>
            <div class="hint mapping">Manifests as cyan pulse clusters</div>
          </div>
          <div class="field" style="grid-column: 1 / -1; align-items:flex-start;">
            <div class="mini-preview" aria-hidden="true" style="margin-top:6px;">
              <span class="mini mini-gps" style="width:32px;height:22px;"></span>
            </div>
            <div class="hint">Visual representation in the data field</div>
          </div>
        </div>
      </div>

      <div class="form-section step" data-step="2" style="display:none;">
        <h3>Adtracking</h3>
        <div class="row" style="align-items:flex-start;">
          <div class="field">
            <label for="sitesPerDay">Daily Digital Interactions (How many websites and apps do you open per day?)</label>
            <input id="sitesPerDay" type="range" min="0" max="200" step="1" value="${s.sitesPerDay}">
            <div class="hint"><span id="sitesPerDayLabel"></span> sites/apps per day</div>
            <div class="hint description">Each website and application embeds multiple tracking mechanisms that monitor behavioral patterns, creating invisible data profiles.</div>
          </div>
          <div class="field">
            <label for="blockingLevel">Privacy Protection Level (Ad Blocking)</label>
            <select id="blockingLevel">
              <option value="none">Unprotected (I don't use an ad blocker)</option>
              <option value="some">Basic filtering (Im using a simple ad blocker)</option>
              <option value="strict">Enhanced privacy (I take my privacy seriously)</option>
              <option value="unknown">Uncertain (I'm not sure)</option>
            </select>
            <div class="hint description">Blocking mechanisms reduce but cannot eliminate the pervasive nature of digital surveillance infrastructure.</div>
            <div class="hint mapping">Rendered as magenta geometric forms</div>
          </div>
          <div class="field" style="grid-column: 1 / -1; align-items:flex-start;">
            <div class="mini-preview" aria-hidden="true" style="margin-top:6px;">
              <span class="mini mini-trackers" style="width:10px;height:26px;"></span>
            </div>
            <div class="hint">Tracking signature visualization</div>
          </div>
        </div>
      </div>

      <div class="form-section step" data-step="3" style="display:none;">
        <h3>App Usage Data and Statistics</h3>
        <div class="row" style="align-items:flex-start;">
          <div class="field">
            <label for="appsOpenedPerDay">Application Usage Frequency (How many apps do you use per day?)</label>
            <input id="appsOpenedPerDay" type="range" min="0" max="50" step="1" value="${s.appsOpenedPerDay}">
            <div class="hint"><span id="appsOpenedPerDayLabel"></span> applications per day</div>
            <div class="hint description">Every application interaction generates telemetry packets containing usage metrics, performance data, and behavioral analytics transmitted to remote servers.</div>
          </div>
          <div class="field">
            <label for="backgroundRefresh">Background Data Processing</label>
            <select id="backgroundRefresh">
              <option value="yes">Enabled</option>
              <option value="no">Restricted</option>
              <option value="unknown">Uncertain</option>
            </select>
            <div class="hint description">Background processes continuously harvest device state, location changes, and ambient data even when applications appear inactive.</div>
            <div class="hint mapping">Visualized as violet atmospheric disturbances</div>
          </div>
          <div class="field" style="grid-column: 1 / -1; align-items:flex-start;">
            <div class="mini-preview" aria-hidden="true" style="margin-top:6px;">
              <span class="mini mini-telemetry" style="width:26px;height:26px;"></span>
            </div>
            <div class="hint">Telemetry field representation</div>
          </div>
        </div>
      </div>

      <div class="form-section step" data-step="4" style="display:none;">
        <h3>Biometric Monitoring</h3>
        <div class="row" style="align-items:flex-start;">
          <div class="field">
            <label for="wearableUse">Wearable Device Integration</label>
            <select id="wearableUse">
              <option value="yes">Active monitoring</option>
              <option value="no">No wearables</option>
              <option value="unknown">Uncertain</option>
            </select>
            <div class="hint description">Wearable devices create continuous biometric data streams, tracking movement patterns, heart rate, sleep cycles, and spatial displacement.</div>
          </div>
          <div class="field">
            <label for="stepsInput">Daily Movement Data (optional)</label>
            <input id="stepsInput" type="number" min="0" max="15000" step="100" placeholder="Auto-calculated if empty" ${s.stepsInput == null ? '' : `value="${s.stepsInput}"`}>
            <div class="hint description">Physical movement generates quantified self-data that feeds into health algorithms and behavioral prediction models.</div>
            <div class="hint mapping">Manifests as pink radial emissions (10:1 compression)</div>
          </div>
          <div class="field" style="grid-column: 1 / -1; align-items:flex-start;">
            <div class="mini-preview" aria-hidden="true" style="margin-top:6px;">
              <span class="mini mini-steps" style="width:26px;height:26px;"></span>
            </div>
            <div class="hint">Biometric data visualization</div>
          </div>
        </div>
      </div>

      <div class="form-section" style="display:none;">
        <h3>Review (editable)</h3>
        <div class="review">
          <div class="field"><label>gpsPerDay</label><input id="gpsPerDay" type="number" min="0"></div>
          <div class="field"><label>trackersPerDay</label><input id="trackersPerDay" type="number" min="0"></div>
          <div class="field"><label>telemetryPerDay</label><input id="telemetryPerDay" type="number" min="0"></div>
          <div class="field"><label>stepsPerDay</label><input id="stepsPerDay" type="number" min="0"></div>
          <div class="field"><label>Compression ×</label><input id="compressionDisplay" type="number" min="1"></div>
        </div>
      </div>

      <div class="form-section" style="display:none;">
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
          <div class="field"><label>Total particles (daily events + buffer)</label><span id="calc_maxParticles">-</span></div>
          <div class="field"><label>Reduced motion scale</label><span id="calc_motionScale">-</span></div>
        </div>
        <div class="hint" style="margin-top:8px;">Values mirror DataAuraApp.applySession for comparison with debug logs.</div>
      </div>
      <div class="form-actions" style="display:flex;align-items:center;justify-content:space-between;margin-top:12px;">
        <div class="actions-left" style="display:flex;gap:8px;">
          <button id="resetFromFormBtn" class="btn btn-ghost">Reset to default</button>
        </div>
        <div class="actions-right" style="display:flex;gap:12px;">
          <button id="wizardBack" class="btn btn-ghost">Back</button>
          <button id="wizardNext" class="btn btn-primary">Next</button>
        </div>
      </div>
    `;

    document.body.appendChild(container);
    this.formContainer = container;

    // If intro overlay is visible, hide the form until user clicks Begin
    try {
      const intro = document.getElementById('introOverlay') as HTMLElement | null;
      if (intro && intro.style.display !== 'none') {
        container.style.display = 'none';
      }
    } catch {}

    // Set selects to current values
    (document.getElementById('gpsMode') as HTMLSelectElement).value = s.gpsMode;
    (document.getElementById('blockingLevel') as HTMLSelectElement).value = s.blockingLevel;
    (document.getElementById('backgroundRefresh') as HTMLSelectElement).value = s.backgroundRefresh;
    (document.getElementById('wearableUse') as HTMLSelectElement).value = s.wearableUse;

    // Hook up events and initial render
    this.bindFormEvents();
    this.updateInferencesAndReview();
    // Initialize wizard at first step
    this.setFormStep(0);
  }

  private setupEventListeners(): void {
    const nextBtn = document.getElementById('nextBtn') as HTMLButtonElement;
    const prevBtn = document.getElementById('prevBtn') as HTMLButtonElement;
    const resetBtn = document.getElementById('resetBtn') as HTMLButtonElement;

    // Hidden top-bar buttons (kept for compatibility)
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

    // In-form action buttons (visible)
    const startFromFormBtn = document.getElementById('startFromFormBtn') as HTMLButtonElement | null; // legacy id (kept if present)
    const resetFromFormBtn = document.getElementById('resetFromFormBtn') as HTMLButtonElement | null;
    const wizardNext = document.getElementById('wizardNext') as HTMLButtonElement | null;
    const wizardBack = document.getElementById('wizardBack') as HTMLButtonElement | null;

    // Next/start behavior
    const nextFn = () => {
      const last = this.formStep >= this.formStepTitles.length - 1;
      if (last) {
        this.handleContinue();
      } else {
        this.setFormStep(this.formStep + 1);
      }
    };
    startFromFormBtn?.addEventListener('click', nextFn);
    wizardNext?.addEventListener('click', nextFn);

    // Back behavior
    wizardBack?.addEventListener('click', () => {
      if (this.formStep > 0) this.setFormStep(this.formStep - 1);
    });

    // Reset behavior
    resetFromFormBtn?.addEventListener('click', () => {
      (window as any).resetDataAura?.();
    });

    // Keyboard navigation: Enter advances, arrows navigate
    document.addEventListener('keydown', (e) => {
      if (this.currentStep !== Step.CONFIGURATION) return;
      if (!this.formContainer || this.formContainer.style.display === 'none') return;
      const tag = (e.target as HTMLElement | null)?.tagName?.toLowerCase();
      const isTextInput = tag === 'input' || tag === 'select' || tag === 'textarea';
      if (e.key === 'Enter' && !e.shiftKey) {
        // Allow Enter to advance even inside inputs, but prevent form submission
        e.preventDefault();
        nextFn();
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        this.setFormStep(Math.min(this.formStep + 1, this.formStepTitles.length - 1));
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        this.setFormStep(Math.max(this.formStep - 1, 0));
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

    // Update step progress bar
    const stepProg = document.getElementById('stepProgressBar') as HTMLElement | null;
    if (stepProg) {
      const pct = this.currentStep === Step.CONFIGURATION ? 50 : 100;
      stepProg.style.width = pct + '%';
    }

    // Update content based on current step
    switch (this.currentStep) {
      case Step.CONFIGURATION:
        if (stepTitle) stepTitle.textContent = 'Data Aura · Setup';
        if (nextBtn) {
          nextBtn.textContent = 'Start Visualization';
          nextBtn.style.display = 'block';
        }
        if (prevBtn) prevBtn.style.display = 'none';
        break;

      case Step.VISUALIZATION:
        if (stepTitle) stepTitle.textContent = 'Data Aura · Visualization';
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
    
    // Reset form step to beginning
    this.setFormStep(0);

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

    if (reducedMotion) {
      reducedMotion.addEventListener('change', () => {
        sessionStore.updateSelections({ reducedMotion: reducedMotion.checked });
        this.updateCalculatedParticles();
      });
    }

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

  private setFormStep(step: number): void {
    // Clamp step index
    const max = this.formStepTitles.length - 1;
    this.formStep = Math.max(0, Math.min(step, max));

    const container = this.formContainer || (document.getElementById('customization-form') as HTMLDivElement | null);
    if (!container) return;

    // Toggle sections
    const sections = Array.from(container.querySelectorAll<HTMLElement>('.step'));
    sections.forEach((sec, i) => {
      const active = i === this.formStep;
      sec.style.display = active ? 'block' : 'none';
      sec.setAttribute('aria-hidden', active ? 'false' : 'true');
    });

    // Update dots
    const dots = Array.from(container.querySelectorAll<HTMLElement>('.w-dot'));
    dots.forEach((d, i) => d.classList.toggle('active', i <= this.formStep));

    // Update title
    const titleEl = container.querySelector('#wizardTitle') as HTMLElement | null;
    if (titleEl) titleEl.textContent = this.formStepTitles[this.formStep] || '';

    // Update progress bar (0% at first step, 100% at last)
    const bar = container.querySelector('#wizardBar') as HTMLElement | null;
    if (bar) {
      const pct = max > 0 ? (this.formStep / max) * 100 : 100;
      bar.style.width = pct.toFixed(1) + '%';
    }

    // Update button states
    const backBtn = container.querySelector('#wizardBack') as HTMLButtonElement | null;
    const nextBtn = container.querySelector('#wizardNext') as HTMLButtonElement | null;
    if (backBtn) backBtn.style.visibility = this.formStep === 0 ? 'hidden' : 'visible';
    if (nextBtn) nextBtn.textContent = (this.formStep >= max) ? 'Start Visualization' : 'Next';
  }

  private updateCompressionLabel(): void {
    const s = sessionStore.get().selections;
    const seconds = Math.max(1, Math.round(86400 / Math.max(1, s.compressionFactor)));
    const label = document.getElementById('compressionLabel');
    if (label) {
      if (seconds >= 120) {
        const minutes = Math.round(seconds / 60);
        label.textContent = `24h → ${minutes}m`;
      } else if (seconds >= 60) {
        const minutes = Math.floor(seconds / 60);
        const secs = seconds - minutes * 60;
        label.textContent = `24h → ${minutes}m ${secs}s`;
      } else {
        label.textContent = `24h → ${seconds}s`;
      }
    }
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
    const maxFor = (ms: number | null) => (ms == null ? 0 : clamp(Math.ceil(lifetimeMs / Math.max(1, ms)), 0, 20000));

    const maxGPS = maxFor(gpsI);
    const maxTrackers = maxFor(trkI);
    const maxTelemetry = maxFor(telI);
    const maxSteps = maxFor(stpI);

    const nonNull = [gpsI, trkI, telI, stpI].filter((v): v is number => v != null && isFinite(v));
    const spawnRate = nonNull.length > 0 ? Math.max(1, Math.min(...nonNull)) : null;

    // Calculate maxParticles using the same method as DataAuraApp.applySession()
    // This uses daily events + buffer with proper buffer reservation
    const stepsEventsPerDay = Math.max(0, Math.floor(inf.stepsPerDay / 10));
    const typeMaxCounts = [
      clamp(inf.gpsPerDay, 0, 20000),        // GPS events per day
      clamp(inf.trackersPerDay, 0, 20000),   // Tracker events per day  
      clamp(inf.telemetryPerDay, 0, 20000),  // Telemetry events per day
      clamp(stepsEventsPerDay, 0, 20000),    // Fitness particles: 1 per 10 steps
    ];
    
    const dailyEventsSum = typeMaxCounts.reduce((a, b) => a + b, 0);
    // Calculate maxParticles with monotonic growth - never decrease the displayed value
    // Cap at 20000 for performance but avoid "going back" behavior
    const bufferSize = 500;
    const maxParticles = Math.min(dailyEventsSum + bufferSize, 20000);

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
