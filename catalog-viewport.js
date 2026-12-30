(() => {
  // Embedded catalogs inherit their height from the outer page's iframe.
  if (window !== window.top || !window.visualViewport) return;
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
