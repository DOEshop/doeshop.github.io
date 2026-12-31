(() => {
  const agent = navigator.userAgent.toLowerCase();
  const inInven = !agent.includes('kakaotalk') && agent.includes('kr.co.invenapp');
  const appleMobile = /iphone|ipad|ipod/.test(agent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const safari = appleMobile && /version\/[\d.]+.*safari\//.test(agent) &&
    !/kr\.co\.invenapp|kakaotalk|crios|fxios|edgios/.test(agent);
  const embeddedCatalog = window.frameElement?.closest('#price-view');
  const root = document.documentElement;

  if ((inInven || safari) && document.getElementById('order-info')) {
    // Focus events inside the catalog do not bubble to the outer document.
    const host = embeddedCatalog ? window.parent : window;
    const notify = () => requestAnimationFrame(() => host.dispatchEvent(new Event('catalog-order-focus')));
    const dialog = document.getElementById('order-info');
    for (const event of ['focusin','focusout','close']) dialog.addEventListener(event,notify);
  }
  if (window !== window.top && (!inInven || embeddedCatalog)) return;
  if (inInven) root.classList.add('inven-catalog');

  if (inInven && /Android/i.test(agent)) {
    const meta = document.querySelector('meta[name="viewport"]');
    if (meta) meta.content += ', interactive-widget=resizes-content';
  }
  const viewport = window.visualViewport;
  let restingLayout = document.documentElement.clientHeight;
  let restingHeight = viewport?.height ?? window.innerHeight;
  let width = window.innerWidth;
  let keyboardOpen = false;
  function fitViewport() {
    if (viewport && viewport.scale !== 1) return;
    const height = viewport?.height ?? window.innerHeight;
    if (safari) {
      const frame = document.querySelector('#price-view iframe');
      const catalog = frame?.contentDocument ?? document;
      const ordering = Boolean(catalog.querySelector('#order-info[open]'));
      // Safari pans the visible viewport to the focused field. Size the page
      // to its bottom in document coordinates, not just its visible height.
      const top = ordering ? (viewport?.pageTop ?? window.scrollY) : 0;
      root.style.setProperty('--catalog-visible-height',(height + Math.max(0,top)) + 'px');
      catalog.documentElement.style.setProperty('--order-visible-height',height + 'px');
      root.classList.toggle('safari-order-open',ordering);
      catalog.documentElement.classList.toggle('safari-order-open',ordering);
      return;
    }
    if (!inInven) {
      root.style.setProperty('--catalog-visible-height',height + 'px');
      return;
    }
    const layout = document.documentElement.clientHeight;

    const frame = document.querySelector('#price-view iframe');
    const active = (frame?.contentDocument ?? document).activeElement;
    const editing = active?.matches('#order-info[open] input, #order-info[open] textarea');
    if (!editing || width !== window.innerWidth) {
      restingHeight = height;
      restingLayout = layout;
      width = window.innerWidth;
      keyboardOpen = false;
    } else {
      // Ignore minor toolbar changes and keep the state stable during keyboard animation.
      restingHeight = Math.max(restingHeight,height);
      restingLayout = Math.max(restingLayout,layout);
      const loss = Math.max(restingHeight - height,restingLayout - layout);
      keyboardOpen = loss >= (keyboardOpen ? 64 : 100);
    }
    // A resizing WebView already excludes the IME from its layout. Otherwise
    // use the visible bottom in layout coordinates, including any keyboard pan.
    let bottom = height;
    if (keyboardOpen) bottom = restingLayout - layout >= 100
      ? layout : Math.min(layout,height + (viewport?.offsetTop ?? 0));
    root.style.setProperty('--catalog-visible-height',bottom + 'px');
    root.classList.toggle('order-keyboard-open',keyboardOpen);
    frame?.contentDocument?.documentElement.classList.toggle('order-keyboard-open',keyboardOpen);
  }
  viewport?.addEventListener('resize',fitViewport);
  window.addEventListener('resize',fitViewport);
  window.addEventListener('pageshow',fitViewport);
  if (safari) window.addEventListener('scroll',fitViewport,{passive:true});
  if (inInven || safari) {
    viewport?.addEventListener('scroll',fitViewport);
    window.addEventListener('catalog-order-focus',fitViewport);
    window.addEventListener('hashchange',() => requestAnimationFrame(fitViewport));
  }
  fitViewport();
})();
