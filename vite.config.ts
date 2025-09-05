import { defineConfig } from 'vite'

export default defineConfig({
  root: '.',
  publicDir: 'src/assets',
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    sourcemap: true
  },
  server: {
    port: 9000,
    open: true
  },
  optimizeDeps: {
    include: [
      'three',
      'three/examples/jsm/controls/OrbitControls',
      'three/examples/jsm/postprocessing/EffectComposer',
      'three/examples/jsm/postprocessing/RenderPass',
      'three/examples/jsm/postprocessing/Pass',
      'three/examples/jsm/shaders/CopyShader',
      'three/examples/jsm/shaders/LuminosityHighPassShader'
    ]
  }
})