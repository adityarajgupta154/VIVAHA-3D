/**
 * Idempotent motion readiness store (H1 Rule 2).
 * Late subscribers immediately receive the resolved state — zero missed one-shot events.
 */
export interface MotionReadyState {
  heroEngineReady: boolean;
  introDone: boolean;
}

type Listener = (state: MotionReadyState) => void;

const state: MotionReadyState = {
  heroEngineReady: false,
  introDone: false,
};

let heroResolve: (() => void) | null = null;
let introResolve: (() => void) | null = null;
let heroPromise = new Promise<void>((res) => { heroResolve = res; });
let introPromise = new Promise<void>((res) => { introResolve = res; });

const listeners = new Set<Listener>();

function emit(): void {
  const snapshot: MotionReadyState = { ...state };
  for (const fn of listeners) fn(snapshot);
}

export function getMotionReadyState(): MotionReadyState {
  return { ...state };
}

export function subscribeMotionReady(fn: Listener): () => void {
  listeners.add(fn);
  fn({ ...state });
  return () => {
    listeners.delete(fn);
  };
}

export function markHeroEngineReady(): void {
  if (state.heroEngineReady) return;
  state.heroEngineReady = true;
  heroResolve?.();
  heroResolve = null;
  emit();
}

export function markIntroDone(): void {
  if (state.introDone) return;
  state.introDone = true;
  if (typeof document !== 'undefined') {
    document.documentElement.classList.remove('vivaha-intro-active');
    const el = document.getElementById('vivaha-initial-intro');
    if (el && el.parentNode) el.parentNode.removeChild(el);
  }
  introResolve?.();
  introResolve = null;
  emit();
}

export function whenHeroEngineReady(): Promise<void> {
  return state.heroEngineReady ? Promise.resolve() : heroPromise;
}

export function whenIntroDone(): Promise<void> {
  return state.introDone ? Promise.resolve() : introPromise;
}

export function resetMotionReadyForTests(): void {
  state.heroEngineReady = false;
  state.introDone = false;
  heroPromise = new Promise<void>((res) => { heroResolve = res; });
  introPromise = new Promise<void>((res) => { introResolve = res; });
  listeners.clear();
}
