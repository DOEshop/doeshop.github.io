(() => {
  const home = document.getElementById('home-view');
  const prices = document.getElementById('price-view');
  const homeTitle = document.title;
  function render() {
    const open = location.hash === '#diablo-prices';
    home.hidden = open;
    prices.hidden = !open;
    document.body.classList.toggle('viewing-prices', open);
    document.title = open ? '디아블로 시세표 · DOEshop' : homeTitle;
    if (open && !prices.firstElementChild) {
      const frame = document.createElement('iframe');
      frame.title = '디아블로 시세표';
      frame.src = '/diablo-prices.html';
      prices.append(frame);
    } else if (!open) {
      prices.replaceChildren();
      if (location.hash === '#board') document.getElementById('board').scrollIntoView();
    }
  }
  for (const link of document.querySelectorAll('a[href="/diablo-prices.html"]')) {
    link.href = '#diablo-prices';
  }
  window.addEventListener('hashchange', render);
  render();
})();
