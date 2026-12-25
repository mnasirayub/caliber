import { Injectable, signal } from '@angular/core';
import { FaceDesign } from './design.model';

const KEY = 'luna-studio.designs.v1';

/** Designs saved in this browser. */
@Injectable({ providedIn: 'root' })
export class LibraryService {
  readonly designs = signal<FaceDesign[]>(this.load());
  /** A face picked elsewhere in the app that the Studio should open next. */
  readonly opening = signal<FaceDesign | null>(null);

  private load(): FaceDesign[] {
    try {
      const saved = JSON.parse(localStorage.getItem(KEY) ?? 'null');
      if (Array.isArray(saved) && saved.length) return saved;
    } catch {
      // unreadable storage: start with nothing saved
    }
    return [];
  }

  save(design: FaceDesign): void {
    const copy: FaceDesign = { ...structuredClone(design), updatedAt: Date.now() };
    const rest = this.designs().filter((d) => d.id !== copy.id);
    this.designs.set([copy, ...rest]);
    this.persist();
  }

  remove(id: string): void {
    this.designs.set(this.designs().filter((d) => d.id !== id));
    this.persist();
  }

  get(id: string): FaceDesign | undefined {
    const found = this.designs().find((d) => d.id === id);
    return found ? structuredClone(found) : undefined;
  }

  private persist(): void {
    try {
      localStorage.setItem(KEY, JSON.stringify(this.designs()));
    } catch {
      // storage full (large background pictures); the design stays in memory for this session
    }
  }
}
