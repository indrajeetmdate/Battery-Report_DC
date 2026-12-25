/**
 * Client-side edge-connected background removal using HTML5 Canvas.
 * Flood-fills from the outer border of the image with smooth alpha feathering
 * so interior product details are preserved.
 */
export const removeImageBackground = (
  imageSrc: string,
  tolerance: number = 42
): Promise<string> => {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'Anonymous';
    const resolvedSrc =
      !imageSrc.startsWith('data:') &&
      (imageSrc.startsWith('http://') || imageSrc.startsWith('https://'))
        ? `/api/proxy-image?url=${encodeURIComponent(imageSrc)}`
        : imageSrc;
    img.src = resolvedSrc;

    img.onload = () => {
      const maxDim = 1400;
      const scale = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
      const w = Math.max(1, Math.round(img.width * scale));
      const h = Math.max(1, Math.round(img.height * scale));

      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        reject(new Error('Canvas 2D context unavailable'));
        return;
      }

      ctx.drawImage(img, 0, 0, w, h);
      const imgData = ctx.getImageData(0, 0, w, h);
      const data = imgData.data;

      // Sample 4 corners to get reference background color
      const cornerIndices = [
        0,
        (w - 1) * 4,
        (h - 1) * w * 4,
        ((h - 1) * w + (w - 1)) * 4,
      ];
      let refR = 0;
      let refG = 0;
      let refB = 0;
      let validCorners = 0;
      for (const idx of cornerIndices) {
        if (data[idx + 3] > 10) {
          refR += data[idx];
          refG += data[idx + 1];
          refB += data[idx + 2];
          validCorners++;
        }
      }
      if (validCorners === 0) {
        // Already transparent
        resolve(canvas.toDataURL('image/png'));
        return;
      }
      refR /= validCorners;
      refG /= validCorners;
      refB /= validCorners;

      const colorDist = (idx: number, r: number, g: number, b: number) => {
        const dr = data[idx] - r;
        const dg = data[idx + 1] - g;
        const db = data[idx + 2] - b;
        return Math.sqrt(dr * dr + dg * dg + db * db);
      };

      const visited = new Uint8Array(w * h);
      const queue = new Int32Array(w * h);
      let head = 0;
      let tail = 0;

      const tryEnqueue = (x: number, y: number) => {
        if (x < 0 || x >= w || y < 0 || y >= h) return;
        const pos = y * w + x;
        if (visited[pos]) return;
        const idx = pos * 4;
        if (data[idx + 3] <= 10 || colorDist(idx, refR, refG, refB) <= tolerance) {
          visited[pos] = 1;
          queue[tail++] = pos;
        }
      };

      // Seed BFS from all 4 borders
      for (let x = 0; x < w; x++) {
        tryEnqueue(x, 0);
        tryEnqueue(x, h - 1);
      }
      for (let y = 1; y < h - 1; y++) {
        tryEnqueue(0, y);
        tryEnqueue(w - 1, y);
      }

      while (head < tail) {
        const pos = queue[head++];
        const x = pos % w;
        const y = (pos - x) / w;
        const idx = pos * 4;
        data[idx + 3] = 0;

        tryEnqueue(x + 1, y);
        tryEnqueue(x - 1, y);
        tryEnqueue(x, y + 1);
        tryEnqueue(x, y - 1);
      }

      // Soft anti-aliased feathering on 1px boundary adjacent to removed pixels
      const featherMax = tolerance + 22;
      for (let y = 1; y < h - 1; y++) {
        for (let x = 1; x < w - 1; x++) {
          const pos = y * w + x;
          if (visited[pos]) continue;
          const hasRemovedNeighbor =
            visited[pos - 1] ||
            visited[pos + 1] ||
            visited[pos - w] ||
            visited[pos + w];
          if (hasRemovedNeighbor) {
            const idx = pos * 4;
            const d = colorDist(idx, refR, refG, refB);
            if (d < featherMax) {
              const alphaFactor = Math.max(0, Math.min(1, (d - tolerance) / 22));
              data[idx + 3] = Math.round(data[idx + 3] * alphaFactor);
            }
          }
        }
      }

      ctx.putImageData(imgData, 0, 0);
      resolve(canvas.toDataURL('image/png'));
    };

    img.onerror = () => {
      reject(new Error('Could not load image for background removal'));
    };
  });
};
