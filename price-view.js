import {loadPublicSnapshot} from './poe-price-data.js?v=8';
import {projectUrl,publishableKey} from './inquiry-config.js';

(() => {
  const home = document.getElementById('home-view');
  const prices = document.getElementById('price-view');
  const homeTitle = document.title;
  const titles = new Map([['#diablo-prices','디아블로4 시세표'], ['#poe-prices','POE2 시세표']]);
  function render() {
    const title = titles.get(location.hash);
    const open = Boolean(title);
    const currentHash = open || location.hash === '#board' ? location.hash : '';
    for (const link of document.querySelectorAll('header nav a')) {
      if (link.origin === location.origin && link.hash === currentHash) {
        link.setAttribute('aria-current', currentHash ? 'location' : 'page');
      } else {
        link.removeAttribute('aria-current');
      }
    }
    home.hidden = open;
    prices.hidden = !open;
    document.body.classList.toggle('viewing-prices', open);
    const boardOnly = location.hash === '#board';
    home.querySelector('.games').style.display = boardOnly ? 'none' : '';
    document.title = open ? title + ' · 디오이샵(DOEshop)' : boardOnly ? '자유게시판 · 디오이샵(DOEshop)' : homeTitle;
    if (!open) {
      import('./board.js?v=7');
    }
    if (open && prices.firstElementChild?.title !== title) {
      const frame = document.createElement('iframe');
      frame.title = title;
      const table = location.hash === '#poe-prices' ? 'poe_prices' : 'diablo_prices';
      frame.initialPrices = loadPublicSnapshot(projectUrl,publishableKey,table).catch(() => null);
      frame.src = '/' + location.hash.slice(1) + '.html?v=prices-52';
      prices.replaceChildren(frame);
    } else if (!open) {
      prices.replaceChildren();
      if (location.hash === '#board') document.getElementById('board').scrollIntoView();
    }
  }
  for (const link of document.querySelectorAll('a[href="/diablo-prices.html"], a[href="/poe-prices.html"]')) {
    link.href = '#' + link.pathname.slice(1, -5);
  }
  for (const card of home.querySelectorAll('.game')) {
    card.addEventListener('pointerdown', event => {
      if (event.isPrimary && event.pointerType === 'touch') card.classList.add('is-pressed');
    });
    const release = () => card.classList.remove('is-pressed');
    card.addEventListener('pointerup', release);
    card.addEventListener('pointercancel', release);
    card.addEventListener('lostpointercapture', release);
  }
  window.addEventListener('hashchange', render);
  render();
})();
