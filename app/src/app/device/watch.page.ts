import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { IonContent } from '@ionic/angular';
import { WatchStageComponent } from '../shared/watch-stage.component';
import { IconComponent } from '../shared/icon.component';
import { DeviceService } from './device.service';

@Component({
  selector: 'app-watch',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [IonContent, WatchStageComponent, IconComponent],
  templateUrl: './watch.page.html',
  styleUrl: './watch.page.scss',
})
export class WatchPage {
  readonly device = inject(DeviceService);
  readonly now = signal(new Date());
  readonly slots = [1, 2, 3, 4, 5, 6, 7];
  /** The simulated watch's screen; null for a real watch, whose screen we cannot see. */
  readonly simFrame = computed(() => (this.device.mode() === 'simulator' ? this.device.simulatorFrame(this.now()) : null));
  readonly ownFace = computed(() => (this.device.info()?.storeFaceId ?? 0) >= 9_000_000);

  constructor() {
    const tick = setInterval(() => this.now.set(new Date()), 1000);
    inject(DestroyRef).onDestroy(() => clearInterval(tick));
  }

  /** Signal strength as one to three bars. */
  level = (rssi: number) => (rssi > -62 ? 3 : rssi > -78 ? 2 : 1);
  slotName(n: number): string {
    return n === 1 ? 'Photo' : n === 7 ? 'Yours' : `Built-in ${n - 1}`;
  }
}
