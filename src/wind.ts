import type { Params } from './params';
import type { WindSample } from './plants';
import { fbm1, noise1 } from './util';

/**
 * Wind at a given (delayed) time. A gentle base breeze plus gusts that rise
 * quickly and decay slowly, with chaotic turbulence on top. Never loops.
 */
export function windAt(t: number, w: Params['wind']): WindSample {
  const g = fbm1(t * w.gustRate, 1, 3); // -1..1, slow
  // Gust envelope: only positive excursions, sharpened so gusts are events, not a constant sway.
  const env = Math.pow(Math.max(0, g + 0.15) / 1.15, 1.6) * 2.4;
  const breeze = 0.35 + 0.25 * noise1(t * 0.05, 5);
  const force = w.direction * w.strength * (breeze + w.gustiness * env);
  return {
    force,
    turb: w.turbulence * w.strength * (0.5 + env),
    flutter: w.flutter,
    time: t,
  };
}
