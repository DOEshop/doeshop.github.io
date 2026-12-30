(() => {
  // Embedded catalogs inherit their height from the outer page's iframe.
  const agent = navigator.userAgent.toLowerCase();
  const inInven = !agent.includes('kakaotalk') && agent.includes('kr.co.invenapp');
  if (window !== window.top) {
    if (!inInven || window.frameElement?.closest('#price-view')) return;
  }
  if (inInven) document.documentElement.classList.add('inven-catalog');
  if (!window.visualViewport) return;
  const viewport = window.visualViewport;
  function fitViewport() {
    if (viewport.scale === 1) {
      document.documentElement.style.setProperty('--catalog-visible-height', viewport.height + 'px');
    }
  }
  viewport.addEventListener('resize', fitViewport);
  window.addEventListener('pageshow', fitViewport);
  fitViewport();
})();
