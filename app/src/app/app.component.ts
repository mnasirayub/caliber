import { ChangeDetectionStrategy, Component, afterNextRender, inject } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { IonApp, IonRouterOutlet } from '@ionic/angular';
import { DeviceService } from './device/device.service';
import { IconComponent } from './shared/icon.component';

@Component({
  selector: 'app-root',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [IonApp, IonRouterOutlet, RouterLink, RouterLinkActive, IconComponent],
  templateUrl: 'app.component.html',
  styleUrl: 'app.component.scss',
})
export class AppComponent {
  readonly device = inject(DeviceService);

  constructor() {
    // The opening screen in index.html stays until the app has drawn, and long enough for its animation to finish.
    afterNextRender(() => {
      const boot = document.getElementById('boot');
      if (!boot) return;
      setTimeout(() => {
        boot.classList.add('done');
        setTimeout(() => boot.remove(), 500);
      }, Math.max(0, 1900 - performance.now()));
    });
  }
}
