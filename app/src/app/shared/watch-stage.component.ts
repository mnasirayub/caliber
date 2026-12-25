import { ChangeDetectionStrategy, Component, ElementRef, effect, input, output, viewChild } from '@angular/core';

/**
 * The watch itself: a round case with the screen inside. `pixels` is a 240x240 RGBA frame, exactly what the watch shows.
 * When a `painter` is given it draws the screen instead, at `resolution` pixels across, for a sharp picture on a phone.
 */
@Component({
  selector: 'app-watch-stage',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="case" [class.small]="size() === 'small'">
      <div class="crown"></div>
      <div class="glass">
        <canvas #screen width="240" height="240" (pointerdown)="down($event)" (pointermove)="move($event)" (pointerup)="up($event)" (pointercancel)="up($event)"></canvas>
        <ng-content />
      </div>
    </div>
  `,
  styles: `
    :host { display: block; }
    .case {
      position: relative; width: min(100%, 340px); aspect-ratio: 1; margin: 0 auto; border-radius: 50%;
      background: radial-gradient(circle at 30% 25%, #4a5361, #1b2028 62%, #0c0f14);
      box-shadow: 0 22px 40px -18px rgba(18, 22, 28, .55), 0 2px 0 rgba(255, 255, 255, .5) inset, 0 -3px 6px rgba(0, 0, 0, .6) inset;
      padding: 6.5%;
    }
    .case.small { width: 132px; padding: 7%; box-shadow: 0 10px 18px -10px rgba(18, 22, 28, .5), 0 1px 0 rgba(255,255,255,.45) inset; }
    .crown {
      position: absolute; right: -3.2%; top: 44%; width: 5%; height: 12%; border-radius: 3px;
      background: linear-gradient(90deg, #2a3039, #6b7584 45%, #232830);
    }
    .glass { position: relative; width: 100%; height: 100%; border-radius: 50%; overflow: hidden; background: #000; box-shadow: 0 0 0 2px #05070a; }
    canvas { width: 100%; height: 100%; display: block; touch-action: none; }
  `,
})
export class WatchStageComponent {
  readonly pixels = input<Uint8Array | null>(null);
  readonly size = input<'large' | 'small'>('large');
  readonly painter = input<((ctx: CanvasRenderingContext2D, size: number) => void) | null>(null);
  readonly resolution = input(240);
  /** Pointer position in watch pixels while dragging on the screen. */
  readonly drag = output<{ x: number; y: number; phase: 'start' | 'move' | 'end' }>();

  private readonly screen = viewChild.required<ElementRef<HTMLCanvasElement>>('screen');
  private dragging = false;

  constructor() {
    effect(() => {
      const px = this.pixels();
      const paint = this.painter();
      const el = this.screen().nativeElement;
      const ctx = el.getContext('2d')!;
      if (paint) {
        const size = this.resolution();
        // the size is set only here: a canvas is cleared whenever its size is set, so nothing else may touch it
        if (el.width !== size) el.width = el.height = size;
        paint(ctx, size);
        return;
      }
      if (el.width !== 240) el.width = el.height = 240;
      if (!px) {
        ctx.clearRect(0, 0, 240, 240);
        return;
      }
      ctx.putImageData(new ImageData(new Uint8ClampedArray(px), 240, 240), 0, 0);
    });
  }

  private point(e: PointerEvent) {
    const r = this.screen().nativeElement.getBoundingClientRect();
    return { x: Math.round(((e.clientX - r.left) / r.width) * 240), y: Math.round(((e.clientY - r.top) / r.height) * 240) };
  }
  down(e: PointerEvent) {
    this.dragging = true;
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
    this.drag.emit({ ...this.point(e), phase: 'start' });
  }
  move(e: PointerEvent) {
    if (this.dragging) this.drag.emit({ ...this.point(e), phase: 'move' });
  }
  up(e: PointerEvent) {
    if (!this.dragging) return;
    this.dragging = false;
    this.drag.emit({ ...this.point(e), phase: 'end' });
  }
}
