import { ChangeDetectionStrategy, Component, DestroyRef, computed, effect, inject, signal, untracked } from '@angular/core';
import { DecimalPipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { IonContent, ToastController } from '@ionic/angular';
import { renderStoreFace } from '../../core/render/render-face';
import { DeviceService } from '../device/device.service';
import { IconComponent } from '../shared/icon.component';
import { WatchStageComponent } from '../shared/watch-stage.component';
import {
  DateLayer, FaceDesign, HandsLayer, LAYER_LABEL, LabelsLayer, Layer, LayerType, TextLayer, TimeLayer, ValueLayer, newDesign, newLayer, textStyle, uid,
} from './design.model';
import { builtinFaces } from './builtin-faces';
import { CompiledFace, Poster, compileFace, paintFace, sharpSize } from './face-compiler';
import { LibraryService } from './library.service';
import { placeLayer } from './placement';
import { StyleEditorComponent } from './style-editor.component';
import { applyTheme } from './theme';

/** Pixels across for the Studio's preview: as many as this screen can show. */
const SHARP = sharpSize();
const LIGHT_BYTES = 150_000;
const HEAVY_BYTES = 300_000;

@Component({
  selector: 'app-studio',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, DecimalPipe, IonContent, WatchStageComponent, StyleEditorComponent, IconComponent],
  templateUrl: './studio.page.html',
  styleUrl: './studio.page.scss',
})
export class StudioPage {
  private readonly library = inject(LibraryService);
  private readonly toasts = inject(ToastController);
  readonly device = inject(DeviceService);

  readonly design = signal<FaceDesign>(this.library.designs()[0] ? structuredClone(this.library.designs()[0]) : { ...builtinFaces()[0], id: uid() });
  readonly designs = this.library.designs;
  readonly selectedId = signal<string | null>(this.design().layers[0]?.id ?? null);
  readonly compiled = signal<CompiledFace | null>(null);
  readonly problem = signal<string | null>(null);
  readonly now = signal(new Date());
  readonly tray = signal<'layers' | 'edit' | 'background'>('edit');
  readonly addable: LayerType[] = ['time', 'seconds', 'date', 'weekday', 'monthName', 'steps', 'heartRate', 'kcal', 'battery', 'hands', 'text'];
  readonly labels = LAYER_LABEL;

  readonly selected = computed<Layer | null>(() => this.design().layers.find((l) => l.id === this.selectedId()) ?? null);
  readonly frame = computed(() => {
    const c = this.compiled();
    // while the large drawing is on screen the exact pixels are not needed, so they are not redrawn every second
    if (this.poster() && !this.exact()) return null;
    return c ? renderStoreFace(c.face, { time: this.now(), steps: 8432, heartRate: 72, kcal: 318, battery: 80 }) : null;
  });
  /** The large drawing of the face used on this screen; null while it is being made, and then the exact pixels show. */
  readonly poster = signal<Poster | null>(null);
  /** Show the 240 pixels the watch will get instead of the large drawing. */
  readonly exact = signal(false);
  readonly resolution = SHARP;
  readonly painter = computed(() => {
    const p = this.poster(), now = this.now();
    if (!p || this.exact()) return null;
    return (ctx: CanvasRenderingContext2D) => p.draw(ctx, { time: now, steps: 8432, heartRate: 72, kcal: 318, battery: 80 });
  });
  readonly bytes = computed(() => this.compiled()?.bytes.length ?? 0);
  readonly weight = computed(() => (this.bytes() <= LIGHT_BYTES ? 'light' : this.bytes() <= HEAVY_BYTES ? 'medium' : 'heavy'));
  readonly seconds = computed(() => Math.max(1, Math.round(this.bytes() / 8000)));

  private compileTimer: ReturnType<typeof setTimeout> | undefined;
  private posterTimer: ReturnType<typeof setTimeout> | undefined;
  private compileRun = 0;
  private dragOffset: { dx: number; dy: number } | null = null;

  constructor() {
    const tick = setInterval(() => this.now.set(new Date()), 1000);
    inject(DestroyRef).onDestroy(() => clearInterval(tick));
    this.recompile(0);
    // a face picked on the Faces page
    effect(() => {
      const d = this.library.opening();
      if (!d) return;
      untracked(() => {
        this.library.opening.set(null);
        this.design.set(d);
        this.selectedId.set(d.layers[0]?.id ?? null);
        this.tray.set('layers');
        this.recompile(0);
      });
    });
  }

  /** Call after any edit: redraws the watch. */
  commit(): void {
    this.design.update((d) => ({ ...d }));
    this.recompile(120);
  }

  /** Draws the large preview once editing pauses; until then the screen shows the exact pixels, which are quick to make. */
  private sharpen(run: number): void {
    clearTimeout(this.posterTimer);
    this.posterTimer = setTimeout(async () => {
      try {
        const poster = await paintFace(this.design(), SHARP);
        if (run === this.compileRun) this.poster.set(poster);
      } catch {
        // the exact pixels stay on screen
      }
    }, 260);
  }

  private recompile(delay: number): void {
    clearTimeout(this.compileTimer);
    clearTimeout(this.posterTimer);
    this.poster.set(null);
    this.compileTimer = setTimeout(async () => {
      const run = ++this.compileRun;
      try {
        const result = await compileFace(this.design());
        if (run !== this.compileRun) return;
        this.compiled.set(result);
        this.problem.set(null);
        this.sharpen(run);
      } catch (e) {
        if (run === this.compileRun) this.problem.set(e instanceof Error ? e.message : String(e));
      }
    }, delay);
  }

  select(id: string): void {
    this.selectedId.set(id);
    this.tray.set('edit');
  }

  add(type: LayerType): void {
    const layer = newLayer(type);
    // dress it like the rest of the face first: its size decides where there is room for it
    applyTheme(this.design(), layer);
    Object.assign(layer, placeLayer(this.design().layers, layer));
    this.design().layers.push(layer);
    this.selectedId.set(layer.id);
    this.tray.set('edit');
    this.commit();
  }

  remove(layer: Layer): void {
    const d = this.design();
    d.layers = d.layers.filter((l) => l.id !== layer.id);
    this.selectedId.set(d.layers[0]?.id ?? null);
    this.commit();
  }

  toggle(layer: Layer): void {
    layer.visible = !layer.visible;
    this.commit();
  }

  nudge(layer: Layer, dx: number, dy: number): void {
    layer.x = Math.max(0, Math.min(239, layer.x + dx));
    layer.y = Math.max(0, Math.min(239, layer.y + dy));
    this.commit();
  }

  /** Dragging on the watch moves the selected layer. */
  onDrag(e: { x: number; y: number; phase: 'start' | 'move' | 'end' }): void {
    const layer = this.selected();
    if (!layer) return;
    if (e.phase === 'start') {
      this.dragOffset = { dx: layer.x - e.x, dy: layer.y - e.y };
      return;
    }
    if (!this.dragOffset) return;
    layer.x = Math.max(0, Math.min(239, e.x + this.dragOffset.dx));
    layer.y = Math.max(0, Math.min(239, e.y + this.dragOffset.dy));
    if (e.phase === 'end') this.dragOffset = null;
    this.commit();
  }

  splitMinutes(layer: TimeLayer, on: boolean): void {
    layer.minuteStyle = on ? structuredClone(layer.style) : null;
    this.commit();
  }

  pickBackground(event: Event): void {
    const file = (event.target as HTMLInputElement).files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      this.design().background.image = reader.result as string;
      this.commit();
    };
    reader.readAsDataURL(file);
  }

  clearBackground(): void {
    this.design().background.image = null;
    this.commit();
  }

  open(id: string): void {
    const d = this.library.get(id);
    if (!d) return;
    this.design.set(d);
    this.selectedId.set(d.layers[0]?.id ?? null);
    this.recompile(0);
  }

  startNew(): void {
    const d = newDesign();
    this.design.set(d);
    this.selectedId.set(d.layers[0].id);
    this.recompile(0);
  }

  async save(): Promise<void> {
    this.library.save(this.design());
    await this.toast('Saved');
  }

  async send(): Promise<void> {
    const c = this.compiled();
    if (!c) return;
    if (!this.device.connected()) {
      await this.toast('Connect to a watch on the Watch tab first');
      return;
    }
    this.library.save(this.design());
    const ok = await this.device.sendFace(c.bytes, parseInt(this.design().id, 36));
    await this.toast(ok ? 'Sent to the watch' : (this.device.error() ?? 'Sending failed'));
  }

  private async toast(message: string): Promise<void> {
    const t = await this.toasts.create({ message, duration: 2200, position: 'top' });
    await t.present();
  }

  // typed views of the selected layer for the template
  asTime = (l: Layer) => l as TimeLayer;
  asDate = (l: Layer) => l as DateLayer;
  asLabels = (l: Layer) => l as LabelsLayer;
  asValue = (l: Layer) => l as ValueLayer;
  asHands = (l: Layer) => l as HandsLayer;
  asText = (l: Layer) => l as TextLayer;
  hasStyle = (l: Layer): l is Exclude<Layer, HandsLayer> => l.type !== 'hands';
  newMinuteStyle = () => textStyle();
  isCurrent = (d: FaceDesign) => d.id === this.design().id;
  kb = (n: number) => (n / 1024).toFixed(n < 102400 ? 1 : 0);
}
