import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { IconComponent } from '../shared/icon.component';
import { FONT_FAMILIES, TextStyle } from './design.model';

/** Font, size, spacing, colour, shading for one text style. Mutates the style it is given and reports each change. */
@Component({
  selector: 'app-style-editor',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, IconComponent],
  styles: `:host { display: grid; gap: 14px; }`,
  template: `
    @let s = style();
    <div class="group">
    <h3><app-icon name="type" [size]="18" />Type</h3>
    <div class="row">
      <label class="field grow">
        <span>Font</span>
        <select [(ngModel)]="s.family" (ngModelChange)="changed.emit()">
          @for (f of families; track f) {
            <option [value]="f">{{ f.replace(' Variable', '') }}</option>
          }
        </select>
      </label>
      <label class="field toggle">
        <span>Italic</span>
        <input type="checkbox" [(ngModel)]="s.italic" (ngModelChange)="changed.emit()" />
      </label>
    </div>
    <label class="field">
      <span>Size <output>{{ s.size }} px</output></span>
      <input type="range" min="8" max="140" step="1" [(ngModel)]="s.size" (ngModelChange)="changed.emit()" />
    </label>
    <label class="field">
      <span>Weight <output>{{ s.weight }}</output></span>
      <input type="range" min="100" max="900" step="100" [(ngModel)]="s.weight" (ngModelChange)="changed.emit()" />
    </label>
    <label class="field">
      <span>Spacing <output>{{ s.spacing }} px</output></span>
      <input type="range" min="-10" max="30" step="1" [(ngModel)]="s.spacing" (ngModelChange)="changed.emit()" />
    </label>
    </div>
    <div class="group">
    <h3><app-icon name="colour" [size]="18" />Colour</h3>
    <div class="row">
      <label class="field">
        <span>Colour</span>
        <input type="color" [(ngModel)]="s.fill.color" (ngModelChange)="changed.emit()" />
      </label>
      <label class="field toggle">
        <span>Gradient</span>
        <input type="checkbox" [ngModel]="!!s.fill.color2" (ngModelChange)="s.fill.color2 = $event ? '#7f8ea3' : null; changed.emit()" />
      </label>
      @if (s.fill.color2) {
        <label class="field">
          <span>To</span>
          <input type="color" [(ngModel)]="s.fill.color2" (ngModelChange)="changed.emit()" />
        </label>
        <label class="field grow">
          <span>Angle <output>{{ s.fill.angle }}°</output></span>
          <input type="range" min="0" max="360" step="15" [(ngModel)]="s.fill.angle" (ngModelChange)="changed.emit()" />
        </label>
      }
    </div>
    </div>
    <div class="group">
    <h3><app-icon name="effects" [size]="18" />Effects</h3>
    <div class="row">
      <label class="field toggle">
        <span>Shadow</span>
        <input type="checkbox" [ngModel]="!!s.shadow" (ngModelChange)="s.shadow = $event ? { color: '#000000', blur: 4, x: 0, y: 2 } : null; changed.emit()" />
      </label>
      @if (s.shadow; as sh) {
        <label class="field"><span>Colour</span><input type="color" [(ngModel)]="sh.color" (ngModelChange)="changed.emit()" /></label>
        <label class="field grow">
          <span>Blur <output>{{ sh.blur }}</output></span>
          <input type="range" min="0" max="12" [(ngModel)]="sh.blur" (ngModelChange)="changed.emit()" />
        </label>
        <label class="field grow">
          <span>Drop <output>{{ sh.y }}</output></span>
          <input type="range" min="-8" max="8" [(ngModel)]="sh.y" (ngModelChange)="changed.emit()" />
        </label>
      }
    </div>
    <div class="row">
      <label class="field toggle">
        <span>Outline</span>
        <input type="checkbox" [ngModel]="!!s.outline" (ngModelChange)="s.outline = $event ? { color: '#000000', width: 1 } : null; changed.emit()" />
      </label>
      @if (s.outline; as o) {
        <label class="field"><span>Colour</span><input type="color" [(ngModel)]="o.color" (ngModelChange)="changed.emit()" /></label>
        <label class="field grow">
          <span>Width <output>{{ o.width }} px</output></span>
          <input type="range" min="1" max="6" [(ngModel)]="o.width" (ngModelChange)="changed.emit()" />
        </label>
      }
    </div>
    </div>
  `,
})
export class StyleEditorComponent {
  readonly style = input.required<TextStyle>();
  readonly changed = output<void>();
  readonly families = FONT_FAMILIES;
}
