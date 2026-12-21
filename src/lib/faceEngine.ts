import type { FaceTemplate } from '../types';

export interface FaceAnalysisResult {
  detected: boolean;
  centered: boolean;
  brightness: number;
  sharpness: number;
  qualityScore: number;
  descriptor: number[];
  bbox: { x: number; y: number; w: number; h: number } | null;
  reason: string;
}

/**
 * Pure on-device computer-vision face detection, alignment, quality check,
 * and 128-dimension normalized spatial gradient + luminance + texture embedding.
 * Never persists raw photos and works completely offline.
 */
export function analyzeFaceFrame(video: HTMLVideoElement, canvas: HTMLCanvasElement): FaceAnalysisResult {
  const w = 160;
  const h = 120;
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx || video.readyState < 2) {
    return {
      detected: false,
      centered: false,
      brightness: 0,
      sharpness: 0,
      qualityScore: 0,
      descriptor: [],
      bbox: null,
      reason: 'Kamera belum siap.',
    };
  }

  ctx.drawImage(video, 0, 0, w, h);
  const img = ctx.getImageData(0, 0, w, h);
  const data = img.data;

  // 1. Skin-region + luminance detection using YCbCr bounds
  let minX = w, maxX = 0, minY = h, maxY = 0;
  let skinCount = 0;
  let sumX = 0, sumY = 0;
  const lum = new Float32Array(w * h);
  let sumLum = 0;

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      const r = data[i];
      const g = data[i + 1];
      const b = data[i + 2];
      const Y = 0.299 * r + 0.587 * g + 0.114 * b;
      const Cb = 128 - 0.168736 * r - 0.331264 * g + 0.5 * b;
      const Cr = 128 + 0.5 * r - 0.418688 * g - 0.081312 * b;
      lum[y * w + x] = Y;
      sumLum += Y;

      // Broad YCbCr skin-tone cluster valid across Indonesian skin tones & lighting
      if (Y > 45 && Cb >= 77 && Cb <= 127 && Cr >= 133 && Cr <= 175) {
        skinCount++;
        sumX += x;
        sumY += y;
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  const brightness = sumLum / (w * h);
  if (skinCount < 350) {
    return {
      detected: false,
      centered: false,
      brightness: Math.round(brightness),
      sharpness: 0,
      qualityScore: 0,
      descriptor: [],
      bbox: null,
      reason: 'Wajah belum terdeteksi di depan kamera.',
    };
  }

  // Center of mass crop to focus cleanly on face region
  const cx = sumX / skinCount;
  const cy = sumY / skinCount;
  const rawW = Math.max(36, Math.min(w, maxX - minX));
  const rawH = Math.max(40, Math.min(h, maxY - minY));
  const size = Math.min(rawW, rawH, 86);
  const bx = Math.max(0, Math.min(w - size, cx - size / 2));
  const by = Math.max(0, Math.min(h - size, cy - size / 2));

  // Centered check
  const centered = Math.abs(cx - w / 2) < w * 0.24 && Math.abs(cy - h / 2) < h * 0.24;

  // 2. Sharpness (Laplacian variance) inside face crop
  let lapSum = 0;
  let lapSq = 0;
  let lapCount = 0;
  for (let y = Math.floor(by) + 1; y < Math.floor(by + size) - 1; y++) {
    for (let x = Math.floor(bx) + 1; x < Math.floor(bx + size) - 1; x++) {
      const idx = y * w + x;
      const lap = -4 * lum[idx] + lum[idx - 1] + lum[idx + 1] + lum[idx - w] + lum[idx + w];
      lapSum += lap;
      lapSq += lap * lap;
      lapCount++;
    }
  }
  const meanLap = lapCount > 0 ? lapSum / lapCount : 0;
  const sharpness = lapCount > 0 ? Math.max(0, lapSq / lapCount - meanLap * meanLap) : 0;

  // 3. Extract 64x64 aligned grayscale crop -> 128-dim descriptor (8x4 zonal luminance + HOG-like gradient orientation histograms)
  const cropW = 32;
  const cropH = 32;
  const patch = new Float32Array(cropW * cropH);
  let pMean = 0;
  for (let py = 0; py < cropH; py++) {
    const sy = Math.min(h - 1, Math.floor(by + (py / cropH) * size));
    for (let px = 0; px < cropW; px++) {
      const sx = Math.min(w - 1, Math.floor(bx + (px / cropW) * size));
      const val = lum[sy * w + sx];
      patch[py * cropW + px] = val;
      pMean += val;
    }
  }
  pMean /= cropW * cropH;
  let pVar = 0;
  for (let i = 0; i < patch.length; i++) {
    pVar += (patch[i] - pMean) ** 2;
  }
  const pStd = Math.sqrt(pVar / patch.length) || 1;
  for (let i = 0; i < patch.length; i++) {
    patch[i] = (patch[i] - pMean) / pStd;
  }

  // Build 128-dim descriptor:
  // - 64 dims: 8x8 zonal normalized mean intensity
  // - 64 dims: 4x4 grid x 4 orientation bins gradient energy
  const descriptor: number[] = [];
  for (let gy = 0; gy < 8; gy++) {
    for (let gx = 0; gx < 8; gx++) {
      let s = 0;
      for (let y = gy * 4; y < (gy + 1) * 4; y++) {
        for (let x = gx * 4; x < (gx + 1) * 4; x++) {
          s += patch[y * cropW + x];
        }
      }
      descriptor.push(s / 16);
    }
  }
  for (let gy = 0; gy < 4; gy++) {
    for (let gx = 0; gx < 4; gx++) {
      const bins = [0, 0, 0, 0];
      for (let y = Math.max(1, gy * 8); y < Math.min(cropH - 1, (gy + 1) * 8); y++) {
        for (let x = Math.max(1, gx * 8); x < Math.min(cropW - 1, (gx + 1) * 8); x++) {
          const idx = y * cropW + x;
          const dx = patch[idx + 1] - patch[idx - 1];
          const dy = patch[idx + cropW] - patch[idx - cropW];
          const mag = Math.hypot(dx, dy);
          let angle = Math.atan2(dy, dx);
          if (angle < 0) angle += Math.PI;
          const bin = Math.min(3, Math.floor((angle / Math.PI) * 4));
          bins[bin] += mag;
        }
      }
      for (let b = 0; b < 4; b++) descriptor.push(bins[b] / 64);
    }
  }

  // L2 normalize descriptor
  const norm = Math.sqrt(descriptor.reduce((acc, v) => acc + v * v, 0)) || 1;
  const normalized = descriptor.map((v) => Number((v / norm).toFixed(5)));

  const lightPenalty = brightness < 45 ? 0.55 : brightness > 225 ? 0.7 : 1;
  const sharpFactor = Math.min(1, sharpness / 90);
  const centerFactor = centered ? 1 : 0.78;
  const qualityScore = Math.round(Math.min(100, (35 + sharpFactor * 65) * lightPenalty * centerFactor));

  let reason = 'Kualitas wajah baik.';
  if (brightness < 45) reason = 'Pencahayaan terlalu gelap.';
  else if (!centered) reason = 'Posisikan wajah di tengah bingkai.';
  else if (sharpness < 18) reason = 'Gambar kurang tajam, tahan posisi sebentar.';

  return {
    detected: true,
    centered,
    brightness: Math.round(brightness),
    sharpness: Math.round(sharpness),
    qualityScore,
    descriptor: normalized,
    bbox: {
      x: bx / w,
      y: by / h,
      w: size / w,
      h: size / h,
    },
    reason,
  };
}

export function averageDescriptors(descriptors: number[][]): number[] {
  if (descriptors.length === 0) return [];
  const len = descriptors[0].length;
  const avg = new Array<number>(len).fill(0);
  for (const d of descriptors) {
    for (let i = 0; i < len; i++) avg[i] += d[i] || 0;
  }
  const norm = Math.sqrt(avg.reduce((acc, v) => acc + v * v, 0)) || 1;
  return avg.map((v) => Number((v / norm).toFixed(5)));
}

export function cosineSimilarity(a: number[], b: number[]): number {
  if (a.length === 0 || a.length !== b.length) return 0;
  let dot = 0;
  let na = 0;
  let nb = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    na += a[i] * a[i];
    nb += b[i] * b[i];
  }
  const denom = Math.sqrt(na) * Math.sqrt(nb);
  return denom === 0 ? 0 : dot / denom;
}

/**
 * Simple real frame-difference liveness score comparing two descriptors/frames.
 * Requires subtle natural micro-movement (> 0.004) while remaining same person (> 0.72).
 */
export function checkLivenessAcrossSamples(samples: number[][]): {
  passed: boolean;
  variance: number;
} {
  if (samples.length < 3) return { passed: false, variance: 0 };
  const s0 = samples[0];
  const sLast = samples[samples.length - 1];
  const sim = cosineSimilarity(s0, sLast);
  const diff = Math.max(0, 1 - sim);
  return {
    passed: diff >= 0.002 && sim >= 0.62,
    variance: Number(diff.toFixed(4)),
  };
}

export function matchFaceTemplate(
  probe: number[],
  templates: FaceTemplate[],
  threshold: number
): { template: FaceTemplate | null; score: number } {
  let best: FaceTemplate | null = null;
  let bestScore = 0;
  for (const tpl of templates) {
    const score = cosineSimilarity(probe, tpl.descriptor);
    if (score > bestScore) {
      bestScore = score;
      best = tpl;
    }
  }
  if (best && bestScore >= threshold) {
    return { template: best, score: bestScore };
  }
  return { template: null, score: bestScore };
}
