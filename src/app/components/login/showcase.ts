import {
  afterNextRender,
  Component,
  DestroyRef,
  ElementRef,
  inject,
  viewChild,
} from '@angular/core';

@Component({
  selector: 'app-showcase',
  templateUrl: './showcase.html',
  styleUrl: './showcase.scss',
})
export class Showcase {
  private canvas = viewChild.required<ElementRef<HTMLCanvasElement>>('landscape');
  constructor() {
    const destroy = inject(DestroyRef);
    afterNextRender(() => {
      const canvas = this.canvas().nativeElement;
      const observer = new ResizeObserver(() => paintLandscape(canvas));
      observer.observe(canvas);
      destroy.onDestroy(() => observer.disconnect());
    });
  }
}

// Draw at a lower resolution so stars, ridges and reflections share one pixel grid.
function paintLandscape(canvas: HTMLCanvasElement) {
  const ctx = canvas.getContext('2d');
  if (!ctx || !canvas.clientWidth || !canvas.clientHeight) return;
  const scale = Math.max(2, canvas.clientWidth / 760, canvas.clientHeight / 500);
  const w = (canvas.width = Math.round(canvas.clientWidth / scale));
  const h = (canvas.height = Math.round(canvas.clientHeight / scale));
  let seed = 1805;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const pixel = (x: number, y: number, color: string, width = 1, height = 1) => {
    ctx.fillStyle = color;
    ctx.fillRect(Math.round(x), Math.round(y), Math.ceil(width), Math.ceil(height));
  };
  const mobile = canvas.clientWidth <= 800;
  const sunX = Math.floor(w * (mobile ? 0.52 : 0.34));
  const horizon = Math.round(h * 0.878);
  const radius = Math.round(Math.min(w * (mobile ? 0.093 : 0.064), h * 0.069));
  const sunY = horizon - radius - Math.round(h * (mobile ? 0.052 : 0.024));
  const sky = ctx.createLinearGradient(0, 0, 0, horizon);
  ['#090b17', '#111327', '#1c1933', '#352346', '#a15165'].forEach((c, i) =>
    sky.addColorStop([0, 0.36, 0.71, 0.86, 1][i], c),
  );
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);
  const halo = ctx.createRadialGradient(sunX, sunY, 0, sunX, sunY, h * 0.46);
  halo.addColorStop(0, '#ff9966');
  halo.addColorStop(0.27, '#f464635e');
  halo.addColorStop(1, '#81287800');
  ctx.fillStyle = halo;
  ctx.fillRect(0, 0, w, horizon);
  for (let i = 0; i < (w * h) / 540; i++) {
    const x = random() * w,
      y = random() * h * 0.76;
    const behindCopy = !mobile && x > w * 0.05 && x < w * 0.49 && y > h * 0.12 && y < h * 0.65;
    pixel(x, y, behindCopy ? '#9895cd20' : random() > 0.85 ? '#ffdfa9a8' : '#aaa7eb55');
    if (!behindCopy && i % 37 === 0) {
      pixel(x - 1, y, '#ffdbaf99', 3);
      pixel(x, y - 1, '#ffdbaf99', 1, 3);
      pixel(x, y, '#fff4de');
    }
  }
  for (const [x, y] of [
    [0.56, 0.18],
    [0.9, 0.08],
    [0.08, 0.11],
  ]) {
    for (let i = 0; i < 22; i++)
      pixel(w * x + i, h * y - i * 0.48, 'rgba(250,193,174,' + (0.8 - i * 0.036) + ')');
  }
  for (let y = -radius; y <= radius; y++) {
    const r = Math.sqrt(radius ** 2 - y ** 2);
    if (y > 2 && y % 4 === 0) continue;
    pixel(
      sunX - r,
      sunY + y,
      y < 0 ? '#ffe1a2' : y < radius * 0.5 ? '#ffb46c' : '#ff865f',
      r * 2 + 1,
    );
  }
  for (let i = 0; i < 85; i++) {
    const x = random() * w,
      y = h * (0.69 + 0.16 * random());
    pixel(x, y, '#f794862b', random() * w * 0.09);
  }
  const ridge = (profile: number[], color: string, edge: string, trees: number) => {
    let noise = 0;
    for (let x = 0; x < w; x++) {
      // Keep the valley beneath the sun as it shifts to the center on phones.
      const t = x / w;
      const u = !mobile ? t : t < 0.52 ? (t * 0.34) / 0.52 : 0.34 + ((t - 0.52) * 0.66) / 0.48;
      const pos = u * (profile.length - 1),
        i = Math.floor(pos);
      noise = noise * 0.88 + (random() - 0.5) * 2;
      const y = Math.floor(h * (profile[i] + (profile[i + 1] - profile[i]) * (pos - i)) + noise);
      pixel(x, y, color, 1, h - y);
      pixel(x, y, edge);
      if (trees && random() < 0.31) {
        const size = Math.round(trees * (0.13 + random() ** 3));
        for (let j = 0; j < size; j++) {
          const r = Math.floor(j * 0.14 * (0.5 + random() * 0.65));
          pixel(x - r, y - size + j, color, r * 2 + 1);
        }
      }
    }
  };
  ridge(
    [0.71, 0.76, 0.73, 0.8, 0.835, 0.84, 0.79, 0.73, 0.755, 0.69, 0.74, 0.68, 0.73],
    '#583254',
    '#ab596c',
    0,
  );
  ridge(
    [0.72, 0.8, 0.785, 0.83, 0.863, 0.854, 0.82, 0.79, 0.81, 0.74, 0.765, 0.7, 0.66],
    '#352348',
    '#733d5c',
    0,
  );
  ridge(
    [0.76, 0.805, 0.83, 0.856, 0.875, 0.872, 0.848, 0.817, 0.83, 0.79, 0.76, 0.72, 0.69],
    '#201932',
    '#38203f',
    h * 0.026,
  );
  // Mirror the mountain silhouettes across the lake with horizontal ripples.
  for (let y = horizon; y < h; y++) {
    ctx.drawImage(canvas, 0, 2 * horizon - y - 1, w, 1, Math.round(random() * 4 - 2), y, w, 1);
    pixel(0, y, '#211d4599', w);
    for (let j = 0; j < 4; j++)
      pixel(sunX + (random() - 0.5) * radius * 2, y, '#ff9d7277', 1 + random() * radius * 0.45);
    pixel(random() * w, y, '#df98ab4d', random() * w * 0.09);
  }
  ridge(
    [0.81, 0.89, 0.94, 0.98, 1.03, 1.02, 0.966, 0.94, 0.88, 0.82, 0.8],
    '#100f21',
    '#18132a',
    h * 0.079,
  );
  ridge([0.86, 0.96, 1.04, 1.1, 1.1, 1.06, 1.02, 0.96, 0.89], '#090a14', '#090a14', h * 0.155);
}
