export interface CutoutOptions {
  view?: "front" | "back" | "side";
  removeBackground?: boolean;
  tolerance?: number;
  feather?: boolean;
  enhanceClarity?: boolean;
  skipIfAlreadyTransparent?: boolean;
}

export interface BoundingBox {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
  pixelCount: number;
}

export interface ProcessedGarmentPhoto {
  blob: Blob;
  dataUrl: string;
  width: number;
  height: number;
  hasTransparency: boolean;
  backgroundRemoved: boolean;
  warnings: string[];
}

const TARGET_W = 1000;
const TARGET_H = 1550; // Exact 200:310 portrait aspect at 5x crisp HD density

function colorDist(
  r1: number,
  g1: number,
  b1: number,
  r2: number,
  g2: number,
  b2: number,
): number {
  // Perceptual weighted Euclidean RGB distance (keeps sensitivity high on subtle shading)
  const rMean = (r1 + r2) * 0.5;
  const dr = r1 - r2;
  const dg = g1 - g2;
  const db = b1 - b2;
  const weightR = 2 + rMean / 256;
  const weightG = 4;
  const weightB = 2 + (255 - rMean) / 256;
  return Math.sqrt((weightR * dr * dr + weightG * dg * dg + weightB * db * db) / 3);
}

function learnBorderClusters(
  data: Uint8ClampedArray,
  width: number,
  height: number,
): [number, number, number][] {
  const buckets = new Map<string, { r: number; g: number; b: number; count: number }>();
  const samplePixel = (x: number, y: number) => {
    const idx = (y * width + x) * 4;
    if ((data[idx + 3] ?? 255) < 200) return;
    const r = data[idx] ?? 0;
    const g = data[idx + 1] ?? 0;
    const b = data[idx + 2] ?? 0;
    const key = `${r >> 4},${g >> 4},${b >> 4}`;
    const entry = buckets.get(key);
    if (entry) {
      entry.r += r;
      entry.g += g;
      entry.b += b;
      entry.count += 1;
    } else {
      buckets.set(key, { r, g, b, count: 1 });
    }
  };

  const rim = Math.min(3, Math.floor(Math.min(width, height) / 4));
  for (let y = 0; y < height; y++) {
    for (let x = 0; x <= rim; x++) samplePixel(x, y);
    for (let x = Math.max(0, width - 1 - rim); x < width; x++) samplePixel(x, y);
  }
  for (let x = 0; x < width; x++) {
    for (let y = 0; y <= rim; y++) samplePixel(x, y);
    for (let y = Math.max(0, height - 1 - rim); y < height; y++) samplePixel(x, y);
  }

  return [...buckets.values()]
    .sort((a, b) => b.count - a.count)
    .slice(0, 4)
    .map((b) => [Math.round(b.r / b.count), Math.round(b.g / b.count), Math.round(b.b / b.count)]);
}

function computeSobelEdges(
  data: Uint8ClampedArray,
  width: number,
  height: number,
): Float32Array {
  const luma = new Float32Array(width * height);
  for (let i = 0; i < width * height; i++) {
    const o = i * 4;
    luma[i] = 0.299 * (data[o] ?? 0) + 0.587 * (data[o + 1] ?? 0) + 0.114 * (data[o + 2] ?? 0);
  }
  const edges = new Float32Array(width * height);
  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const idx = y * width + x;
      const gx =
        -(luma[idx - width - 1] ?? 0) +
        (luma[idx - width + 1] ?? 0) -
        2 * (luma[idx - 1] ?? 0) +
        2 * (luma[idx + 1] ?? 0) -
        (luma[idx + width - 1] ?? 0) +
        (luma[idx + width + 1] ?? 0);
      const gy =
        -(luma[idx - width - 1] ?? 0) -
        2 * (luma[idx - width] ?? 0) -
        (luma[idx - width + 1] ?? 0) +
        (luma[idx + width - 1] ?? 0) +
        2 * (luma[idx + width] ?? 0) +
        (luma[idx + width + 1] ?? 0);
      edges[idx] = Math.sqrt(gx * gx + gy * gy) * 0.25;
    }
  }
  return edges;
}

/**
 * Pure RGBA ImageData studio background remover.
 * Uses edge-seeded flood fill + Sobel edge barriers + border clustering + edge decontamination
 * so ANY wall/studio/white background becomes transparent while inner prints & white garments stay opaque.
 */
export function removeBackgroundFromImageData(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  options: CutoutOptions = {},
): { removedCount: number; alreadyTransparent: boolean } {
  const total = width * height;
  if (width < 4 || height < 4 || data.length < total * 4) {
    return { removedCount: 0, alreadyTransparent: false };
  }

  // Check if border pixels already have transparency
  let borderTotal = 0;
  let borderTransparent = 0;
  for (let x = 0; x < width; x++) {
    borderTotal += 2;
    if ((data[x * 4 + 3] ?? 255) < 240) borderTransparent++;
    if ((data[((height - 1) * width + x) * 4 + 3] ?? 255) < 240) borderTransparent++;
  }
  if (options.skipIfAlreadyTransparent !== false && borderTransparent / Math.max(1, borderTotal) >= 0.25) {
    return { removedCount: 0, alreadyTransparent: true };
  }

  const tolerance = Math.max(8, Math.min(70, options.tolerance ?? 26));
  const rawClusters = learnBorderClusters(data, width, height);
  if (rawClusters.length === 0) {
    return { removedCount: 0, alreadyTransparent: false };
  }

  const primary = rawClusters[0]!;
  const primaryLuma = 0.299 * primary[0] + 0.587 * primary[1] + 0.114 * primary[2];
  const isBrightStudioWhite =
    primaryLuma >= 242 &&
    colorDist(primary[0], primary[1], primary[2], 255, 255, 255) <= 22;

  const clusters = isBrightStudioWhite ? [primary] : rawClusters;
  const effectiveTol = isBrightStudioWhite ? Math.min(tolerance, 9) : tolerance;
  const edgeBarrier = isBrightStudioWhite ? 5.5 : Math.max(12, tolerance * 0.85);

  const edges = computeSobelEdges(data, width, height);
  const isBg = new Uint8Array(total);
  const visited = new Uint8Array(total);
  const queue = new Int32Array(total);
  let head = 0;
  let tail = 0;

  const distToNearestCluster = (r: number, g: number, b: number): number => {
    let best = Infinity;
    for (const [cr, cg, cb] of clusters) {
      const d = colorDist(r, g, b, cr, cg, cb);
      if (d < best) best = d;
    }
    return best;
  };

  const trySeed = (pos: number) => {
    if (visited[pos]) return;
    visited[pos] = 1;
    const o = pos * 4;
    if ((data[o + 3] ?? 255) < 30) {
      isBg[pos] = 1;
      queue[tail++] = pos;
      return;
    }
    const d = distToNearestCluster(data[o] ?? 0, data[o + 1] ?? 0, data[o + 2] ?? 0);
    if (d <= effectiveTol * 1.25) {
      isBg[pos] = 1;
      queue[tail++] = pos;
    }
  };

  for (let x = 0; x < width; x++) {
    trySeed(x);
    trySeed((height - 1) * width + x);
  }
  for (let y = 1; y < height - 1; y++) {
    trySeed(y * width);
    trySeed(y * width + (width - 1));
  }

  const dx = [1, -1, 0, 0];
  const dy = [0, 0, 1, -1];

  while (head < tail) {
    const pos = queue[head++]!;
    const px = pos % width;
    const py = (pos - px) / width;
    const po = pos * 4;
    const pr = data[po] ?? 0;
    const pg = data[po + 1] ?? 0;
    const pb = data[po + 2] ?? 0;

    for (let dir = 0; dir < 4; dir++) {
      const nx = px + dx[dir]!;
      const ny = py + dy[dir]!;
      if (nx < 0 || nx >= width || ny < 0 || ny >= height) continue;
      const nPos = ny * width + nx;
      if (visited[nPos]) continue;

      const no = nPos * 4;
      const na = data[no + 3] ?? 255;
      if (na < 30) {
        visited[nPos] = 1;
        isBg[nPos] = 1;
        queue[tail++] = nPos;
        continue;
      }

      const nr = data[no] ?? 0;
      const ng = data[no + 1] ?? 0;
      const nb = data[no + 2] ?? 0;
      const edgeMag = edges[nPos] ?? 0;
      const clusterDist = distToNearestCluster(nr, ng, nb);
      const stepDist = colorDist(pr, pg, pb, nr, ng, nb);

      // Stop flood fill cleanly at true garment edges (protects white garments on white backdrops too)
      const matchesCluster =
        clusterDist <= 3.5 ||
        (clusterDist <= effectiveTol && edgeMag < edgeBarrier);
      const smoothBgGradient = isBrightStudioWhite
        ? stepDist <= 2.2 && clusterDist <= 8.5 && edgeMag < 4.5
        : stepDist <= tolerance * 0.42 && clusterDist <= tolerance * 2.1 && edgeMag < 16;

      if (matchesCluster || smoothBgGradient) {
        visited[nPos] = 1;
        isBg[nPos] = 1;
        queue[tail++] = nPos;
      }
    }
  }

  let removedCount = 0;
  for (let i = 0; i < total; i++) {
    if (isBg[i]) {
      data[i * 4 + 3] = 0;
      removedCount++;
    }
  }

  // Delete tiny detached specks/watermarks (<3% of largest foreground component)
  if (removedCount > 0 && width >= 16 && height >= 16) {
    const compVisited = new Uint8Array(total);
    const compQueue = new Int32Array(total);
    const components: { pixels: number[]; count: number }[] = [];
    let largest = 0;

    for (let i = 0; i < total; i++) {
      if (compVisited[i] || isBg[i] || (data[i * 4 + 3] ?? 255) <= 20) continue;
      let cHead = 0;
      let cTail = 0;
      const pixels: number[] = [];
      compVisited[i] = 1;
      compQueue[cTail++] = i;
      while (cHead < cTail) {
        const cur = compQueue[cHead++]!;
        pixels.push(cur);
        const cx = cur % width;
        const cy = (cur - cx) / width;
        for (let dir = 0; dir < 4; dir++) {
          const nx = cx + dx[dir]!;
          const ny = cy + dy[dir]!;
          if (nx < 0 || nx >= width || ny < 0 || ny >= height) continue;
          const nPos = ny * width + nx;
          if (!compVisited[nPos] && !isBg[nPos] && (data[nPos * 4 + 3] ?? 255) > 20) {
            compVisited[nPos] = 1;
            compQueue[cTail++] = nPos;
          }
        }
      }
      if (pixels.length > largest) largest = pixels.length;
      components.push({ pixels, count: pixels.length });
    }

    if (largest > 40) {
      const minKeep = Math.max(12, Math.floor(largest * 0.03));
      for (const comp of components) {
        if (comp.count < minKeep) {
          for (const p of comp.pixels) {
            isBg[p] = 1;
            data[p * 4 + 3] = 0;
            removedCount++;
          }
        }
      }
    }
  }

  if (options.feather !== false && removedCount > 0) {
    // 1.5px edge feathering + color decontamination against light/colored background fringes
    const boundaryAlpha = new Uint8ClampedArray(total);
    boundaryAlpha.fill(255);
    for (let y = 1; y < height - 1; y++) {
      for (let x = 1; x < width - 1; x++) {
        const i = y * width + x;
        if (isBg[i]) continue;
        let bgNeighbors = 0;
        let fgR = 0;
        let fgG = 0;
        let fgB = 0;
        let fgCount = 0;

        for (let oy = -1; oy <= 1; oy++) {
          for (let ox = -1; ox <= 1; ox++) {
            if (ox === 0 && oy === 0) continue;
            const ni = (y + oy) * width + (x + ox);
            if (isBg[ni]) {
              bgNeighbors++;
            } else {
              const no = ni * 4;
              if ((data[no + 3] ?? 255) > 200) {
                fgR += data[no] ?? 0;
                fgG += data[no + 1] ?? 0;
                fgB += data[no + 2] ?? 0;
                fgCount++;
              }
            }
          }
        }

        if (bgNeighbors > 0) {
          const o = i * 4;
          const dCluster = distToNearestCluster(data[o] ?? 0, data[o + 1] ?? 0, data[o + 2] ?? 0);
          const closeness = Math.max(0, 1 - dCluster / (tolerance * 2));
          const targetAlpha = Math.round(
            Math.max(40, Math.min(230, 255 - bgNeighbors * 24 - closeness * 60)),
          );
          boundaryAlpha[i] = targetAlpha;
          // Decontaminate edge pixel RGB using inner garment color so white halo disappears on dark hero
          if (fgCount > 0) {
            data[o] = Math.round((data[o]! * 0.45) + (fgR / fgCount) * 0.55);
            data[o + 1] = Math.round((data[o + 1]! * 0.45) + (fgG / fgCount) * 0.55);
            data[o + 2] = Math.round((data[o + 2]! * 0.45) + (fgB / fgCount) * 0.55);
          }
        }
      }
    }
    for (let i = 0; i < total; i++) {
      if (!isBg[i] && boundaryAlpha[i]! < 255) {
        data[i * 4 + 3] = Math.min(data[i * 4 + 3] ?? 255, boundaryAlpha[i]!);
      }
    }
  }

  return { removedCount, alreadyTransparent: false };
}

export function findGarmentBoundingBox(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  alphaThreshold = 20,
): BoundingBox | null {
  let minX = width;
  let minY = height;
  let maxX = -1;
  let maxY = -1;
  let pixelCount = 0;

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const a = data[(y * width + x) * 4 + 3] ?? 0;
      if (a > alphaThreshold) {
        pixelCount++;
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  if (maxX < minX || maxY < minY || pixelCount === 0) {
    return null;
  }
  return { minX, minY, maxX, maxY, pixelCount };
}

/**
 * Applies crisp 3x3 unsharp-mask clarity inside foreground garment pixels only.
 */
export function applyStudioClarity(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  amount = 0.28,
): void {
  if (width < 4 || height < 4 || amount <= 0) return;
  const copy = new Uint8ClampedArray(data);
  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const o = (y * width + x) * 4;
      if ((copy[o + 3] ?? 0) < 40) continue;
      for (let c = 0; c < 3; c++) {
        const center = copy[o + c] ?? 0;
        const blur =
          ((copy[((y - 1) * width + x) * 4 + c] ?? center) +
            (copy[((y + 1) * width + x) * 4 + c] ?? center) +
            (copy[(y * width + x - 1) * 4 + c] ?? center) +
            (copy[(y * width + x + 1) * 4 + c] ?? center)) *
          0.25;
        const sharpened = center + (center - blur) * amount;
        data[o + c] = Math.max(0, Math.min(255, Math.round(sharpened)));
      }
    }
  }
}

async function loadDrawable(
  source: Blob | string,
): Promise<{ width: number; height: number; draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void }> {
  let blobInput: Blob | null = typeof source === "string" ? null : source;
  if (!blobInput && typeof source === "string" && source.startsWith("http")) {
    try {
      const res = await fetch(source, { mode: "cors" });
      if (res.ok) blobInput = await res.blob();
    } catch {
      // Fallback to <img> element below
    }
  }

  if (blobInput && typeof createImageBitmap === "function") {
    try {
      const bmp = await createImageBitmap(blobInput, { imageOrientation: "from-image" });
      return {
        width: bmp.width,
        height: bmp.height,
        draw: (ctx, w, h) => {
          ctx.drawImage(bmp, 0, 0, w, h);
          bmp.close();
        },
      };
    } catch {
      // Fall back to Image element below
    }
  }

  const url = blobInput ? URL.createObjectURL(blobInput) : (source as string);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.crossOrigin = "anonymous";
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("Could not decode image."));
      el.src = url;
    });
    return {
      width: img.naturalWidth || img.width,
      height: img.naturalHeight || img.height,
      draw: (ctx, w, h) => ctx.drawImage(img, 0, 0, w, h),
    };
  } finally {
    if (blobInput) URL.revokeObjectURL(url);
  }
}

/**
 * Full browser studio pipeline:
 * 1. Fixes orientation & strips EXIF
 * 2. Removes any background (white/wall/room) unless opted out or already transparent
 * 3. Crops to garment edges & centers at HD 1000x1550 (200:310) right below hanger hook
 * 4. Enhances crispness & exports transparent PNG Blob + dataUrl
 */
export async function processGarmentPhoto(
  source: Blob | string,
  options: CutoutOptions = {},
): Promise<ProcessedGarmentPhoto> {
  const drawable = await loadDrawable(source);
  const warnings: string[] = [];

  if (drawable.width < 400 || drawable.height < 500) {
    warnings.push(
      `Source photo is low resolution (${drawable.width}×${drawable.height}px). Upload 800px+ photos for maximum sharpness.`,
    );
  }

  // Working canvas up to 1200px longest side for crisp edges
  const maxWork = 1200;
  const workScale = Math.min(1, maxWork / Math.max(drawable.width, drawable.height, 1));
  const workW = Math.max(1, Math.round(drawable.width * workScale));
  const workH = Math.max(1, Math.round(drawable.height * workScale));

  const workCanvas = document.createElement("canvas");
  workCanvas.width = workW;
  workCanvas.height = workH;
  const workCtx = workCanvas.getContext("2d", { willReadFrequently: true });
  if (!workCtx) {
    throw new Error("Canvas 2D context is unavailable.");
  }

  workCtx.clearRect(0, 0, workW, workH);
  workCtx.imageSmoothingEnabled = true;
  workCtx.imageSmoothingQuality = "high";
  drawable.draw(workCtx, workW, workH);

  const imgData = workCtx.getImageData(0, 0, workW, workH);
  let backgroundRemoved = false;

  if (options.removeBackground !== false && workW >= 8 && workH >= 8) {
    const res = removeBackgroundFromImageData(imgData.data, workW, workH, {
      tolerance: options.tolerance ?? 26,
      feather: true,
      skipIfAlreadyTransparent: options.skipIfAlreadyTransparent ?? true,
    });
    backgroundRemoved = res.removedCount > 0;
  }

  if (options.enhanceClarity !== false && workW >= 8 && workH >= 8) {
    applyStudioClarity(imgData.data, workW, workH, 0.4);
  }
  workCtx.putImageData(imgData, 0, 0);

  const box = findGarmentBoundingBox(imgData.data, workW, workH, 20);
  const cornerAlpha = imgData.data[3] ?? 255;
  const hasTransparency = cornerAlpha < 250 || backgroundRemoved;

  // Final crisp 1000x1550 (exact 200:310 aspect) hanger-ready canvas
  const outCanvas = document.createElement("canvas");
  outCanvas.width = TARGET_W;
  outCanvas.height = TARGET_H;
  const outCtx = outCanvas.getContext("2d");
  if (!outCtx) {
    throw new Error("Canvas 2D output context is unavailable.");
  }

  outCtx.clearRect(0, 0, TARGET_W, TARGET_H);
  outCtx.imageSmoothingEnabled = true;
  outCtx.imageSmoothingQuality = "high";

  if (box) {
    const cropW = box.maxX - box.minX + 1;
    const cropH = box.maxY - box.minY + 1;
    const isSideView = options.view === "side";
    const isLongGarment = !isSideView && cropH / Math.max(1, cropW) > 1.72;

    // Match exact ClothingRailHero hanger geometry & slot footprint:
    // - Front/Back tops hang below the wood bar (top 6%) to hem ~76% (long coats/jeans ~85%).
    // - Side profiles hang slim inside the 0.30 rail slot (34% canvas width) right under the wood block (top 9.5%).
    const maxDrawW = isSideView ? TARGET_W * 0.34 : TARGET_W * 0.88;
    const topPin = isSideView ? TARGET_H * 0.095 : TARGET_H * 0.06;
    const maxDrawH = isSideView
      ? TARGET_H * 0.66
      : isLongGarment
        ? TARGET_H * 0.85
        : TARGET_H * 0.74;

    const fitScale = isSideView
      ? maxDrawH / cropH
      : Math.min(maxDrawW / cropW, maxDrawH / cropH);
    const drawH = Math.round(cropH * fitScale);
    const drawW = isSideView
      ? Math.min(Math.round(cropW * fitScale), Math.round(maxDrawW))
      : Math.round(cropW * fitScale);
    const destX = Math.round((TARGET_W - drawW) / 2);
    const destY = Math.round(topPin);

    outCtx.drawImage(workCanvas, box.minX, box.minY, cropW, cropH, destX, destY, drawW, drawH);

    // Subtle 3D studio drape shading on narrow side profiles so they blend naturally with the rail
    if (isSideView && drawW >= 24 && drawH >= 24) {
      outCtx.save();
      outCtx.globalCompositeOperation = "source-atop";
      const grad = outCtx.createLinearGradient(destX, 0, destX + drawW, 0);
      grad.addColorStop(0, "rgba(0,0,0,0.08)");
      grad.addColorStop(0.28, "rgba(255,255,255,0.02)");
      grad.addColorStop(0.75, "rgba(0,0,0,0.03)");
      grad.addColorStop(1, "rgba(0,0,0,0.14)");
      outCtx.fillStyle = grad;
      outCtx.fillRect(destX, destY, drawW, drawH);
      outCtx.restore();
    }
  } else {
    // 1x1 test transparent pixel or blank canvas fallback
    const fitScale = Math.min(TARGET_W / workW, TARGET_H / workH);
    const drawW = Math.max(1, Math.round(workW * fitScale));
    const drawH = Math.max(1, Math.round(workH * fitScale));
    outCtx.drawImage(workCanvas, 0, 0, workW, workH, (TARGET_W - drawW) / 2, 0, drawW, drawH);
  }

  if (!hasTransparency && options.removeBackground !== false) {
    warnings.push("Background could not be cleanly separated. Try adjusting sensitivity slider.");
  }

  const blob = await new Promise<Blob>((resolve, reject) => {
    outCanvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error("Could not encode PNG cut-out."))),
      "image/png",
    );
  });
  const dataUrl = outCanvas.toDataURL("image/png");

  return {
    blob,
    dataUrl,
    width: TARGET_W,
    height: TARGET_H,
    hasTransparency,
    backgroundRemoved,
    warnings,
  };
}

