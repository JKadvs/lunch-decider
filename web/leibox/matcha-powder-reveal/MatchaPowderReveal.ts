import { mountMatchaPowderReveal, type MatchaPowderRevealOptions } from "./MatchaPowderRevealEngine.js";
import type { MotionController } from "./motion-runtime";

/** Mount into any DOM node. Call update() for options and destroy() on removal. */
export function mount(target: HTMLElement, options: MatchaPowderRevealOptions = {}): ReturnType<typeof mountMatchaPowderReveal> {
  return mountMatchaPowderReveal(target, options);
}
export type { MatchaPowderRevealOptions };
