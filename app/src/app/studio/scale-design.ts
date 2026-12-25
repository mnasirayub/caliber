import { FaceDesign, Hand, TextStyle } from './design.model';

/**
 * A copy of a design with every length multiplied by `k`. The compiler lays a design out in its own units, so a
 * scaled copy gives the same face drawn large: this is how the app's sharp previews are made.
 */
export function scaleDesign(design: FaceDesign, k: number): FaceDesign {
  // through JSON, not structuredClone: layers of a built-in face often share one style object, and a shared
  // style would otherwise be multiplied once for every layer that uses it
  const d = JSON.parse(JSON.stringify(design)) as FaceDesign;
  const style = (s: TextStyle) => {
    s.size *= k;
    s.spacing *= k;
    if (s.shadow) Object.assign(s.shadow, { blur: s.shadow.blur * k, x: s.shadow.x * k, y: s.shadow.y * k });
    if (s.outline) s.outline.width *= k;
    if (s.plate) Object.assign(s.plate, { radius: s.plate.radius * k, pad: s.plate.pad * k });
  };
  const hand = (h: Hand) => Object.assign(h, { length: h.length * k, tail: h.tail * k, width: h.width * k });
  d.background.imageX *= k;
  d.background.imageY *= k;
  for (const l of d.layers) {
    l.x *= k;
    l.y *= k;
    if (l.type === 'hands') {
      hand(l.hour);
      hand(l.minute);
      if (l.second) hand(l.second);
      continue;
    }
    style(l.style);
    if (l.type === 'time') {
      l.gap *= k;
      if (l.stagger) l.stagger *= k;
      if (l.minuteStyle) style(l.minuteStyle);
    }
  }
  return d;
}
