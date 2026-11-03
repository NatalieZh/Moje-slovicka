let running = false;

export function paintActivity(): Promise<void> {
  return new Promise(resolve => {
    // Two frames place work after a rendering opportunity, including after a
    // native file picker closes. Hidden tabs still need a bounded fallback.
    const fallback = setTimeout(resolve, 150);
    requestAnimationFrame(() => requestAnimationFrame(() => {
      clearTimeout(fallback);
      resolve();
    }));
  });
}

/** Show real activity and allow one operation at a time, including direct calls. */
export async function runWithActivity<T>(
  message: string,
  action: (report: (message: string) => Promise<void>) => T | Promise<T>,
  source: HTMLElement | null = null
): Promise<T | undefined> {
  if (running) return undefined;
  running = true;

  const controls = new Map<HTMLButtonElement | HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement, boolean>();
  const links = new Map<HTMLElement, string | null>();
  const disableControls = () => {
    document.querySelectorAll<HTMLButtonElement | HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>(
      'button,input,select,textarea'
    ).forEach(element => {
      if (!controls.has(element)) controls.set(element, element.disabled);
      element.disabled = true;
    });
    document.querySelectorAll<HTMLElement>('a,[role="button"],label.file').forEach(element => {
      if (!links.has(element)) links.set(element, element.getAttribute('aria-disabled'));
      element.setAttribute('aria-disabled', 'true');
    });
  };
  const nodes = source ? [...source.childNodes].map(node => ({
    node,
    text: node instanceof Text ? node.data : null,
    hidden: node instanceof Element ? node.getAttribute('hidden') : null
  })) : [];
  let sourceSpinner: HTMLElement | null = null;
  let caption: HTMLElement | null = null;
  const originalBusy = source?.getAttribute('aria-busy');
  const originalLabel = source?.getAttribute('aria-label');
  let focusAfter = document.activeElement;
  const shownAt = performance.now();
  const spinner = () => {
    const element = document.createElement('span');
    element.className = 'activity-spinner';
    element.setAttribute('aria-hidden', 'true');
    return element;
  };
  const status = document.createElement('div');
  status.className = 'operation-status';
  status.setAttribute('role', 'status');
  status.setAttribute('aria-live', 'polite');
  status.setAttribute('aria-atomic', 'true');
  const text = document.createElement('span');
  text.textContent = message;
  status.append(spinner(), text);
  // Native dialogs are in the top layer, so their status must live inside them.
  (document.querySelector('dialog[open]') || document.body).append(status);
  if (source) {
    caption = document.createElement('span');
    caption.textContent = message;
    sourceSpinner = spinner();
    // Keep file inputs connected and retain their selected File. Replacing a
    // label's children while the native picker closes can disrupt file reading.
    nodes.forEach(({ node }) => {
      if (node instanceof Text) node.data = '';
      else if (node instanceof Element && !(node instanceof HTMLInputElement)) node.setAttribute('hidden', '');
    });
    source.append(sourceSpinner, caption);
    source.setAttribute('aria-busy', 'true');
    source.setAttribute('aria-label', message);
  }
  disableControls();
  // A render can introduce new controls before activity cleanup. Keep those
  // genuinely disabled too, rather than displaying buttons whose clicks vanish.
  const observer = new MutationObserver(disableControls);
  observer.observe(document.body, { childList: true, subtree: true });
  const rememberFocus = (event: FocusEvent) => {
    if (event.target instanceof HTMLElement && event.target !== document.body) focusAfter = event.target;
  };
  document.addEventListener('focusin', rememberFocus);

  const block = (event: Event) => {
    if (!event.isTrusted) return; // Allow the operation's own download link.
    if (event instanceof KeyboardEvent && event.key !== 'Enter' && event.key !== ' ') return;
    event.preventDefault();
    event.stopImmediatePropagation();
  };
  document.addEventListener('click', block, true);
  document.addEventListener('keydown', block, true);

  try {
    await paintActivity();
    return await action(async message => {
      text.textContent = message;
      if (caption) caption.textContent = message;
      source?.setAttribute('aria-label', message);
      await paintActivity();
    });
  } finally {
    // Keep quick operations perceptible rather than flashing for a few frames.
    // Work starts immediately; only releasing the visual state waits here.
    const remaining = 500 - (performance.now() - shownAt);
    if (remaining > 0) await new Promise(resolve => setTimeout(resolve, remaining));
    observer.disconnect();
    document.removeEventListener('focusin', rememberFocus);
    document.removeEventListener('click', block, true);
    document.removeEventListener('keydown', block, true);
    controls.forEach((disabled, element) => { element.disabled = disabled; });
    links.forEach((disabled, element) => {
      if (disabled === null) element.removeAttribute('aria-disabled');
      else element.setAttribute('aria-disabled', disabled);
    });
    if (source) {
      nodes.forEach(({ node, text, hidden }) => {
        // Rendering may already have replaced a control's content.
        if (node.parentNode !== source) return;
        if (node instanceof Text && text !== null) node.data = text;
        else if (node instanceof Element && !(node instanceof HTMLInputElement)) {
          if (hidden === null) node.removeAttribute('hidden');
          else node.setAttribute('hidden', hidden);
        }
      });
      sourceSpinner?.remove();
      caption?.remove();
      if (originalBusy == null) source.removeAttribute('aria-busy');
      else source.setAttribute('aria-busy', originalBusy);
      if (originalLabel == null) source.removeAttribute('aria-label');
      else source.setAttribute('aria-label', originalLabel);
    }
    status.remove();
    running = false;
    if (focusAfter instanceof HTMLElement && focusAfter.isConnected && focusAfter.checkVisibility()) {
      focusAfter.focus();
    }
  }
}
