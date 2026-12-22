import { AfterViewInit, Component, ElementRef, viewChild } from '@angular/core';

@Component({
  selector: 'app-skyline-canvas',
  template: `<canvas #canvas width="360" height="68" aria-hidden="true"></canvas>`,
  styles: `
    :host {
      display: block;
      width: 100%;
      height: 100%;
    }
    canvas {
      display: block;
      width: 100%;
      height: 100%;
      image-rendering: pixelated;
    }
  `,
})
export class SkylineCanvas implements AfterViewInit {
  private canvasRef = viewChild.required<ElementRef<HTMLCanvasElement>>('canvas');

  ngAfterViewInit(): void {
    const brush = this.canvasRef().nativeElement.getContext('2d');
    if (!brush) return;

    let seed = 132;
    const random = () => {
      seed = (seed * 16807) % 2147483647;
      return seed / 2147483647;
    };

    const pixel = (x: number, y: number, color: string | CanvasGradient, w = 1, h = 1) => {
      brush.fillStyle = color;
      brush.fillRect(Math.floor(x), Math.floor(y), w, h);
    };

    const glow = brush.createRadialGradient(220, 47, 4, 220, 47, 110);
    glow.addColorStop(0, '#fa8668');
    glow.addColorStop(0.32, '#6d3857');
    glow.addColorStop(0.62, '#372644');
    glow.addColorStop(1, '#0e0f15');

    brush.save();
    brush.translate(220, 47);
    brush.scale(1.45, 0.47);
    brush.translate(-220, -47);
    pixel(0, -70, glow, 360, 200);
    brush.restore();

    for (let i = 0; i < 110; i++) {
      const x = random() * 360;
      const y = random() * 46;
      pixel(x, y, random() > 0.7 ? '#e6b392' : '#635370');
      if (i % 16 === 0) {
        pixel(x - 1, y, '#ca99a5', 3);
        pixel(x, y - 1, '#ca99a5', 1, 3);
        pixel(x, y, '#fff1cb');
      }
    }

    for (let y = -16; y <= 16; y++) {
      if ([5, 9, 13, 14].includes(y)) continue;
      const r = Math.round(Math.sqrt(256 - y * y));
      pixel(221 - r, 35 + y, y < 0 ? '#ffd894' : y < 7 ? '#ffac76' : '#fa7d67', r * 2 + 1);
    }

    for (let i = 0; i < 36; i++) {
      pixel(105 + random() * 220, 35 + random() * 20, '#f69c824d', Math.ceil(random() * 23));
    }

    const ridge = (points: [number, number][], color: string, light: string, trees = 0) => {
      for (let i = 1; i < points.length; i++) {
        const [x0, y0] = points[i - 1];
        const [x1, y1] = points[i];
        for (let x = x0; x < x1; x++) {
          const y = Math.round(y0 + ((y1 - y0) * (x - x0)) / (x1 - x0) + random() * 1.7);
          pixel(x, y, color, 1, 68 - y);
          if (y1 < y0) pixel(x, y, light, 1, Math.ceil(random() * 3));
          if (trees && random() < 0.22) {
            const h = Math.round(3 + random() * trees * (0.25 + Math.abs(x - 215) / 135));
            pixel(x, y - h, color, 1, h + 1);
            for (let j = 2; j < h; j++) {
              const radius = Math.floor(j * 0.22 * (j % 4 === 0 ? 0.5 : 1));
              pixel(x - radius, y - h + j, color, 2 * radius + 1);
            }
          }
        }
      }
    };

    ridge(
      [
        [0, 56],
        [84, 44],
        [111, 51],
        [146, 29],
        [165, 41],
        [179, 34],
        [210, 50],
        [231, 45],
        [249, 33],
        [258, 37],
        [279, 23],
        [311, 43],
        [360, 34],
      ],
      '#573654',
      '#9a5265',
    );
    ridge(
      [
        [0, 58],
        [98, 51],
        [123, 35],
        [147, 49],
        [160, 43],
        [195, 55],
        [211, 53],
        [226, 56],
        [263, 40],
        [275, 46],
        [310, 28],
        [360, 43],
      ],
      '#342941',
      '#71435c',
    );
    ridge(
      [
        [0, 56],
        [86, 55],
        [113, 47],
        [140, 55],
        [167, 51],
        [212, 63],
        [248, 55],
        [288, 46],
        [312, 50],
        [360, 29],
      ],
      '#211f34',
      '#40304b',
      8,
    );
    ridge(
      [
        [0, 64],
        [89, 60],
        [120, 55],
        [180, 65],
        [230, 68],
        [275, 58],
        [321, 51],
        [360, 48],
      ],
      '#11121b',
      '#11121b',
      17,
    );
  }
}
