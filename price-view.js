import {projectUrl, publishableKey} from './inquiry-config.js';
import {loadPublicPrices} from './poe-price-data.js?v=6';

(() => {
  const home = document.getElementById('home-view');
  const prices = document.getElementById('price-view');
  const homeTitle = document.title;
  const titles = new Map([['#diablo-prices','디아블로4 시세표'], ['#poe-prices','POE2 시세표']]);
  const prefetched = new Map();
  function preloadCatalogs() {
    for (const hash of titles.keys()) {
      const previous = prefetched.get(hash);
      if (previous && (!previous.time || Date.now() - previous.time < 30000)) continue;
      const table = hash === '#poe-prices' ? 'poe_prices' : 'diablo_prices';
      const entry = {time:0, rows:null};
      entry.pending = loadPublicPrices(projectUrl,publishableKey,table).then(rows => {
        entry.time = Date.now();
        entry.rows = rows;
        return rows;
      }).catch(() => {
        prefetched.delete(hash);
        return null;
      });
      prefetched.set(hash,entry);
    }
  }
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
    document.title = open ? title + ' · DOEshop' : boardOnly ? '자유게시판 · DOEshop' : homeTitle;
    if (!open && !boardOnly) preloadCatalogs();
    if (open && prices.firstElementChild?.title !== title) {
      const frame = document.createElement('iframe');
      frame.title = title;
      frame.catalogPrefetch = prefetched.get(location.hash);
      frame.src = '/' + location.hash.slice(1) + '.html?v=prices-23';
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
