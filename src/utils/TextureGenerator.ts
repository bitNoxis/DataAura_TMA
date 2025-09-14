// Texture Generator - creates procedural textures for different particle shapes
// Separated from particle system for better modularity and reusability

import * as THREE from "three";

export type ShapeType = 'circle' | 'roundedSquare' | 'triangle' | 'diamond' | 'bar' | 'ring' | 'haze';

export class TextureGenerator {
  private textureCache: Map<string, THREE.Texture> = new Map();
  
  /**
   * Generate or retrieve cached texture for a shape
   */
  generateShapeTexture(shape: ShapeType, size: number = 64): THREE.Texture {
    const cacheKey = `${shape}_${size}`;
    
    if (this.textureCache.has(cacheKey)) {
      return this.textureCache.get(cacheKey)!;
    }
    
    const texture = this.createShapeTexture(shape, size);
    this.textureCache.set(cacheKey, texture);
    return texture;
  }
  
  /**
   * Create texture for a specific shape
   */
  private createShapeTexture(shape: ShapeType, size: number): THREE.Texture {
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d')!;

    // Clear canvas
    ctx.clearRect(0, 0, size, size);
    ctx.fillStyle = 'white';
    ctx.strokeStyle = 'white';
    ctx.lineWidth = Math.max(2, size * 0.06);

    const radius = size * 0.42;
    const centerX = size / 2;
    const centerY = size / 2;

    let fillMode: 'fill' | 'stroke' | 'custom' = 'fill';

    ctx.beginPath();

    switch (shape) {
      case 'circle':
        this.drawCircle(ctx, centerX, centerY, radius);
        break;
      case 'roundedSquare':
        this.drawRoundedSquare(ctx, centerX, centerY, radius, size);
        break;
      case 'triangle':
        this.drawTriangle(ctx, centerX, centerY, radius);
        break;
      case 'diamond':
        this.drawDiamond(ctx, centerX, centerY, radius);
        break;
      case 'bar':
        this.drawVerticalRoundedRect(ctx, centerX, centerY, size);
        break;
      case 'ring':
        // Draw a circle path and stroke it for a crisp ring
        this.drawCircle(ctx, centerX, centerY, radius * 0.9);
        ctx.lineWidth = Math.max(2, size * 0.14);
        fillMode = 'stroke';
        break;
      case 'haze':
        this.drawHaze(ctx, centerX, centerY, radius, size);
        fillMode = 'custom';
        break;
    }

    if (fillMode === 'fill') {
      ctx.fill();
    } else if (fillMode === 'stroke') {
      ctx.stroke();
    }

    const texture = new THREE.CanvasTexture(canvas);
    texture.needsUpdate = true;
    texture.generateMipmaps = true;

    return texture;
  }
  
  private drawCircle(ctx: CanvasRenderingContext2D, centerX: number, centerY: number, radius: number): void {
    ctx.arc(centerX, centerY, radius, 0, Math.PI * 2);
  }
  
  private drawRoundedSquare(ctx: CanvasRenderingContext2D, centerX: number, centerY: number, radius: number, size: number): void {
    const cornerRadius = size * 0.18;
    const x = centerX - radius;
    const y = centerY - radius;
    const width = radius * 2;
    const height = radius * 2;
    
    ctx.moveTo(x + cornerRadius, y);
    ctx.lineTo(x + width - cornerRadius, y);
    ctx.quadraticCurveTo(x + width, y, x + width, y + cornerRadius);
    ctx.lineTo(x + width, y + height - cornerRadius);
    ctx.quadraticCurveTo(x + width, y + height, x + width - cornerRadius, y + height);
    ctx.lineTo(x + cornerRadius, y + height);
    ctx.quadraticCurveTo(x, y + height, x, y + height - cornerRadius);
    ctx.lineTo(x, y + cornerRadius);
    ctx.quadraticCurveTo(x, y, x + cornerRadius, y);
    ctx.closePath();
  }
  
  private drawTriangle(ctx: CanvasRenderingContext2D, centerX: number, centerY: number, radius: number): void {
    const height = radius * Math.sqrt(3);
    ctx.moveTo(centerX, centerY - radius);
    ctx.lineTo(centerX - height / 2, centerY + radius / 2);
    ctx.lineTo(centerX + height / 2, centerY + radius / 2);
    ctx.closePath();
  }
  
  private drawDiamond(ctx: CanvasRenderingContext2D, centerX: number, centerY: number, radius: number): void {
    ctx.moveTo(centerX, centerY - radius);
    ctx.lineTo(centerX + radius, centerY);
    ctx.lineTo(centerX, centerY + radius);
    ctx.lineTo(centerX - radius, centerY);
    ctx.closePath();
  }

  // Draw a vertical rounded rectangle centered at (centerX, centerY)
  private drawVerticalRoundedRect(ctx: CanvasRenderingContext2D, centerX: number, centerY: number, size: number): void {
    const width = size * 0.22; // slender bar
    const height = size * 0.72;
    const x = centerX - width / 2;
    const y = centerY - height / 2;
    const r = Math.min(width, height) * 0.35;
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + width - r, y);
    ctx.quadraticCurveTo(x + width, y, x + width, y + r);
    ctx.lineTo(x + width, y + height - r);
    ctx.quadraticCurveTo(x + width, y + height, x + width - r, y + height);
    ctx.lineTo(x + r, y + height);
    ctx.quadraticCurveTo(x, y + height, x, y + height - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
  }

  // Draw a soft radial haze (uses custom gradient, no path fill)
  private drawHaze(ctx: CanvasRenderingContext2D, centerX: number, centerY: number, radius: number, size: number): void {
    const grad = ctx.createRadialGradient(centerX, centerY, 0, centerX, centerY, radius);
    grad.addColorStop(0, 'rgba(255,255,255,0.85)');
    grad.addColorStop(0.55, 'rgba(255,255,255,0.35)');
    grad.addColorStop(1, 'rgba(255,255,255,0.0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(centerX, centerY, radius, 0, Math.PI * 2);
    ctx.fill();
    // Restore fill style to solid white for subsequent shapes
    ctx.fillStyle = 'white';
  }
  
  /**
   * Get all available shape types
   */
  getAvailableShapes(): ShapeType[] {
    return ['circle', 'roundedSquare', 'triangle', 'diamond', 'bar', 'ring', 'haze'];
  }
  
  /**
   * Clear texture cache
   */
  clearCache(): void {
    // Dispose of cached textures
    this.textureCache.forEach(texture => {
      texture.dispose();
    });
    this.textureCache.clear();
  }
  
  /**
   * Get cache size for debugging
   */
  getCacheSize(): number {
    return this.textureCache.size;
  }
  
  /**
   * Dispose of all resources
   */
  dispose(): void {
    this.clearCache();
  }
}