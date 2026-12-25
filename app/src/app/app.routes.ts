import type { Routes } from '@angular/router';

export const routes: Routes = [
  { path: 'faces', loadComponent: () => import('./faces/faces.page').then((m) => m.FacesPage) },
  { path: 'studio', loadComponent: () => import('./studio/studio.page').then((m) => m.StudioPage) },
  { path: 'watch', loadComponent: () => import('./device/watch.page').then((m) => m.WatchPage) },
  { path: '', redirectTo: 'faces', pathMatch: 'full' },
  { path: '**', redirectTo: 'faces' },
];
