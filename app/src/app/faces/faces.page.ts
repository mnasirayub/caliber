import { ChangeDetectionStrategy, Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { Router } from '@angular/router';
import { IonContent } from '@ionic/angular';
import { renderStoreFace } from '../../core/render/render-face';
import { IconComponent } from '../shared/icon.component';
import { IconName } from '../shared/icons.generated';
import { WatchStageComponent } from '../shared/watch-stage.component';
import { brandFaces } from '../studio/brand-faces';
import { builtinFaces } from '../studio/builtin-faces';
import { FaceDesign, uid } from '../studio/design.model';
import { compileFace, paintFace, sharpSize } from '../studio/face-compiler';
import { LibraryService } from '../studio/library.service';
import { premiumFaces } from '../studio/premium-faces';
import { scenicFaces } from '../studio/scenic-faces';

interface Card {
  design: FaceDesign;
  frame: Uint8Array | null;
  bytes: number;
  problem: string | null;
  /** Draws the card's own sharp picture of the face; null until it has been made. */
  paint: ((ctx: CanvasRenderingContext2D, size: number) => void) | null;
}
/** Pixels across for a card's picture (a card is about 130 points wide) and for the large one at the top. */
const CARD = 320, HERO = sharpSize();
/** Waits until the browser has nothing more urgent to do. */
const idle = () => new Promise<void>((done) => ('requestIdleCallback' in window ? requestIdleCallback(() => done(), { timeout: 90 }) : setTimeout(done, 20)));
type Shelf = 'premium' | 'classics' | 'scenes' | 'mine';

/** What every preview shows: ten past ten, the way watches are photographed. */
const SHOWN = { time: new Date(2026, 11, 25, 10, 9, 36), steps: 8432, heartRate: 72, kcal: 318, battery: 80 };
const cards = (designs: FaceDesign[]): Card[] => designs.map((design) => ({ design, frame: null, bytes: 0, problem: null, paint: null }));

@Component({
  selector: 'app-faces',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [IonContent, WatchStageComponent, IconComponent],
  templateUrl: './faces.page.html',
  styleUrl: './faces.page.scss',
})
export class FacesPage {
  private readonly library = inject(LibraryService);
  private readonly router = inject(Router);

  readonly builtin = signal<Card[]>(cards([...brandFaces(), ...builtinFaces()]));
  readonly premium = signal<Card[]>(cards(premiumFaces()));
  readonly scenes = signal<Card[]>(cards(scenicFaces()));
  readonly mine = signal<Card[]>([]);

  /** Which shelf is open, and what is typed in the search box. */
  readonly shelf = signal<Shelf>('premium');
  readonly query = signal('');
  readonly shelves: { id: Shelf; label: string; icon: IconName }[] = [
    { id: 'premium', label: 'Premium', icon: 'premium' },
    { id: 'classics', label: 'Classics', icon: 'classics' },
    { id: 'scenes', label: 'Scenes', icon: 'scenes' },
    { id: 'mine', label: 'Yours', icon: 'mine' },
  ];
  private readonly lists = { premium: this.premium, classics: this.builtin, scenes: this.scenes, mine: this.mine };
  readonly total = computed(() => this.premium().length + this.builtin().length + this.scenes().length + this.mine().length);
  readonly count = (id: Shelf) => this.lists[id]().length;

  /** The faces on show: the open shelf, or every face whose name matches the search. */
  readonly shown = computed<{ card: Card; own: boolean }[]>(() => {
    this.version();
    const q = this.query().trim().toLowerCase();
    if (!q) return this.lists[this.shelf()]().map((card) => ({ card, own: this.shelf() === 'mine' }));
    return (Object.keys(this.lists) as Shelf[]).flatMap((id) =>
      this.lists[id]().filter((c) => c.design.name.toLowerCase().includes(q)).map((card) => ({ card, own: id === 'mine' })));
  });
  /** The first face of the open shelf is shown large; the rest follow in the grid. */
  readonly featured = computed(() => (this.query().trim() ? null : this.shown()[0] ?? null));
  readonly rest = computed(() => (this.featured() ? this.shown().slice(1) : this.shown()));
  readonly cardSize = CARD;
  readonly heroSize = HERO;
  /** The large drawing of the featured face, made when the shelf changes. */
  readonly heroPaint = signal<{ id: string; paint: (ctx: CanvasRenderingContext2D) => void } | null>(null);
  readonly heroPainter = computed(() => {
    const h = this.heroPaint(), f = this.featured();
    return h && f && h.id === f.card.design.id ? h.paint : f?.card.paint ?? null;
  });

  constructor() {
    effect(() => {
      const design = this.featured()?.card.design;
      if (!design || this.heroPaint()?.id === design.id) return;
      void paintFace(design, HERO).then((poster) => {
        if (this.featured()?.card.design.id === design.id) this.heroPaint.set({ id: design.id, paint: (ctx) => poster.draw(ctx, SHOWN) });
      }).catch(() => undefined);
    });
    // only the faces on show are drawn: opening a shelf or typing a search asks for exactly those
    effect(() => {
      const wanted = this.shown().map((s) => s.card);
      untracked(() => this.want(wanted));
    });
  }

  /** Bumped whenever a card gains its picture or its size, so the list is read again. */
  private readonly version = signal(0);
  private queue: Card[] = [];
  private working = false;
  /** False while another tab is open: nothing is drawn for a screen nobody is looking at. */
  private active = true;

  /** Ionic keeps the page alive, so saved faces are read again each time it is shown. */
  ionViewWillEnter(): void {
    this.active = true;
    this.mine.set(cards(this.library.designs()));
    void this.pump();
  }

  ionViewDidLeave(): void {
    this.active = false;
  }

  private want(wanted: Card[]): void {
    this.queue = wanted.filter((c) => !c.paint && !c.problem);
    void this.pump();
  }

  /** Draws the wanted pictures one per idle moment, then, when there is nothing left to draw, works out file sizes. */
  private async pump(): Promise<void> {
    if (this.working) return;
    this.working = true;
    try {
      while (this.active) {
        // the faces on show come first; after them the other shelves are drawn ahead, gently, so opening one is instant
        let card = this.queue.shift();
        if (!card) {
          card = [...this.premium(), ...this.builtin(), ...this.scenes()].find((c) => !c.paint && !c.problem);
          if (card) await new Promise((r) => setTimeout(r, 120));
        }
        if (card) {
          if (card.paint || card.problem) continue;
          await idle();
          try {
            // a sharp picture at the size the card is shown; the large drawing itself is not kept
            const poster = await paintFace(card.design, CARD);
            const picture = document.createElement('canvas');
            picture.width = picture.height = CARD;
            poster.draw(picture.getContext('2d')!, SHOWN);
            card.paint = (ctx) => ctx.drawImage(picture, 0, 0);
          } catch (e) {
            card.problem = e instanceof Error ? e.message : String(e);
          }
          this.version.update((n) => n + 1);
          continue;
        }
        // nothing left to draw: the sizes are a detail, so they come last and one at a time
        const unsized = untracked(() => this.shown()).map((s) => s.card).find((c) => !c.bytes && !c.problem);
        if (!unsized) break;
        await idle();
        try {
          unsized.bytes = (await compileFace(unsized.design)).bytes.length;
        } catch (e) {
          unsized.problem = e instanceof Error ? e.message : String(e);
        }
        this.version.update((n) => n + 1);
      }
    } finally {
      this.working = false;
    }
  }

  /** Built-in faces open as a copy, so the original is always there to go back to. */
  customise(card: Card, copy: boolean): void {
    // a copy in which no two layers share a style, so editing one layer in the Studio never changes another
    const design = JSON.parse(JSON.stringify(card.design)) as FaceDesign;
    if (copy) design.id = uid();
    this.library.opening.set(design);
    void this.router.navigateByUrl('/studio');
  }

  search(event: Event): void {
    this.query.set((event.target as HTMLInputElement).value);
  }

  kb = (n: number) => (n / 1024).toFixed(n < 102400 ? 1 : 0);
}
