import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { DomSanitizer } from '@angular/platform-browser';
import { ICONS, IconName } from './icons.generated';

/**
 * One Solar icon, drawn inline from the small generated set: no icon font, no network, no runtime library.
 * Takes its colour from the text colour and its size from `size`.
 */
@Component({
  selector: 'app-icon',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<svg viewBox="0 0 24 24" [attr.width]="size()" [attr.height]="size()" aria-hidden="true" [innerHTML]="body()"></svg>`,
  styles: `:host { display: inline-flex; flex: none; line-height: 0; } svg { display: block; }`,
})
export class IconComponent {
  private readonly sanitizer = inject(DomSanitizer);
  readonly name = input.required<IconName>();
  readonly size = input(22);
  /** The markup comes from the build-time icon file, never from user input. */
  protected readonly body = computed(() => this.sanitizer.bypassSecurityTrustHtml(ICONS[this.name()]));
}
