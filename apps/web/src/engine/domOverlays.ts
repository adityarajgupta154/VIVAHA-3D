export function formatFpsText(fps: number, quality: string, pixelRatio: number): string {
  return `${fps} FPS (${quality}, ${pixelRatio.toFixed(1)}x)`;
}

export function mountCanvasElement(container: HTMLElement): HTMLCanvasElement {
  const canvas = container.ownerDocument.createElement('canvas');
  canvas.style.display = 'block';
  canvas.style.width = '100%';
  canvas.style.height = '100%';
  canvas.style.touchAction = 'none';
  canvas.tabIndex = 0;
  canvas.setAttribute('aria-label', '3D wedding banquet hall canvas');
  container.appendChild(canvas);
  return canvas;
}

export function createFpsBadgeElement(doc: Document): HTMLDivElement {
  const el = doc.createElement('div');
  el.setAttribute('aria-live', 'off');
  Object.assign(el.style, {
    position: 'absolute',
    right: '16px',
    bottom: '16px',
    padding: '6px 10px',
    borderRadius: 'var(--r-xs)',
    background: 'var(--surface)',
    color: 'var(--brown)',
    border: '1px solid var(--line)',
    boxShadow: 'var(--shadow-1)',
    fontFamily: 'var(--font-ui)',
    fontSize: '13px',
    fontWeight: '500',
    fontVariantNumeric: 'tabular-nums',
    pointerEvents: 'none',
  });
  return el;
}

export function createStatusMessageElement(doc: Document): HTMLDivElement {
  const el = doc.createElement('div');
  el.setAttribute('role', 'status');
  Object.assign(el.style, {
    position: 'absolute',
    inset: '16px',
    margin: 'auto',
    maxWidth: '420px',
    height: 'fit-content',
    padding: '20px',
    borderRadius: 'var(--r-md)',
    background: 'var(--surface)',
    color: 'var(--brown)',
    border: '1px solid var(--line)',
    boxShadow: 'var(--shadow-2)',
    fontFamily: 'var(--font-ui)',
    fontSize: '16px',
    lineHeight: '26px',
  });
  return el;
}

/** Observe tab visibility and viewport intersection so off-screen/hidden engines pause rendering (P2 D.5). */
export function bindEngineVisibility(
  container: HTMLElement,
  onVisibleChange: (visible: boolean) => void,
): () => void {
  let tabVisible = typeof document === 'undefined' ? true : !document.hidden;
  let inViewport = true;
  const emit = (): void => onVisibleChange(tabVisible && inViewport);

  const onVis = (): void => {
    tabVisible = typeof document === 'undefined' ? true : !document.hidden;
    emit();
  };
  let io: IntersectionObserver | null = null;
  if (typeof IntersectionObserver !== 'undefined') {
    io = new IntersectionObserver((entries) => {
      inViewport = entries.some((e) => e.isIntersecting);
      emit();
    });
    io.observe(container);
  }
  if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
    document.addEventListener('visibilitychange', onVis);
  }
  emit();

  return () => {
    io?.disconnect();
    if (typeof document !== 'undefined' && typeof document.removeEventListener === 'function') {
      document.removeEventListener('visibilitychange', onVis);
    }
  };
}
