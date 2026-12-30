(() => {
  const agent = navigator.userAgent.toLowerCase();
  const inInven = !agent.includes('kakaotalk') && agent.includes('kr.co.invenapp');
  const embeddedCatalog = window.frameElement?.closest('#price-view');
  const root = document.documentElement;

  if (inInven && document.getElementById('order-info')) {
    // Focus events inside the catalog do not bubble to the outer document.
    const host = embeddedCatalog ? window.parent : window;
    const notify = () => requestAnimationFrame(() => host.dispatchEvent(new Event('catalog-order-focus')));
    const dialog = document.getElementById('order-info');
    for (const event of ['focusin','focusout','close']) dialog.addEventListener(event,notify);
  }
  if (window !== window.top && (!inInven || embeddedCatalog)) return;
  if (inInven) root.classList.add('inven-catalog');

  const viewport = window.visualViewport;
  let restingHeight = viewport?.height ?? window.innerHeight;
  let width = window.innerWidth;
  let keyboardOpen = false;
  function fitViewport() {
    if (viewport && viewport.scale !== 1) return;
    const height = viewport?.height ?? window.innerHeight;
    root.style.setProperty('--catalog-visible-height',height + 'px');
    if (!inInven) return;

    const frame = document.querySelector('#price-view iframe');
    const active = (frame?.contentDocument ?? document).activeElement;
    const editing = active?.matches('#order-info[open] input, #order-info[open] textarea');
    if (!editing || width !== window.innerWidth) {
      restingHeight = height;
      width = window.innerWidth;
      keyboardOpen = false;
    } else {
      // Ignore minor toolbar changes and keep the state stable during keyboard animation.
      restingHeight = Math.max(restingHeight,height);
      const loss = restingHeight - height;
      keyboardOpen = loss >= (keyboardOpen ? 64 : 100);
    }
    root.classList.toggle('order-keyboard-open',keyboardOpen);
  }
  viewport?.addEventListener('resize',fitViewport);
  window.addEventListener('resize',fitViewport);
  window.addEventListener('pageshow',fitViewport);
  if (inInven) {
    window.addEventListener('catalog-order-focus',fitViewport);
    window.addEventListener('hashchange',() => requestAnimationFrame(fitViewport));
  }
  fitViewport();
})();
