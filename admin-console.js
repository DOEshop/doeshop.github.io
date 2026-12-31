import {setupStatistics} from './admin-statistics.js?v=6';
import {setupBoardAdmin} from './board-admin.js';

import {setupAccountEditor} from './payment-account.js?v=5';

import {setupOrderHistory} from './admin-order-history.js?v=11';

const titles = new Map([
  ['stats','통계'], ['orders','주문 이력'], ['payment','입금 계좌 · 안내 문구'], ['home','운영 현황'], ['board','게시판 관리'], ['inbox','상담 관리'], ['diablo','디아블로4 시세표'], ['poe','POE2 시세표']
]);

export function setupAdminConsole(db) {
  const {loadAccount,loadMacros} = setupAccountEditor(db);
  const loadStatistics = setupStatistics(db);
  const loadOrders = setupOrderHistory(db);
  const loadBoard = setupBoardAdmin(db);
  const nav = document.getElementById('admin-nav');
  const panels = document.querySelectorAll('[data-view]');
  function render() {
    const fragment = location.hash.slice(1);
    const view = titles.has(fragment) ? fragment : 'home';
    const title = titles.get(view);
    document.getElementById('heading').textContent = title;
    const soundSettings = document.getElementById('sound-settings');
    soundSettings.hidden = view !== 'inbox';
    if (soundSettings.hidden) soundSettings.open = false;
    const statsTabs = document.getElementById('stats-tabs');
    statsTabs.hidden = view !== 'orders' && view !== 'stats';
    for (const link of statsTabs.querySelectorAll('a')) {
      if (link.hash === '#'+view) link.setAttribute('aria-current','page');
      else link.removeAttribute('aria-current');
    }
    if (view === 'orders') loadOrders();
    if (view === 'stats') loadStatistics();
    if (view === 'payment') loadAccount();
    if (view === 'payment' || view === 'inbox') void loadMacros();
    if (view === 'board') loadBoard();
    document.title = title + ' · DOEshop 관리자';
    for (const panel of panels) panel.hidden = panel.dataset.view !== view;
    for (const link of nav.querySelectorAll('a')) {
      if (link.hash === '#' + (view === 'orders' ? 'stats' : view)) link.setAttribute('aria-current','page');
      else link.removeAttribute('aria-current');
    }
  }
  nav.hidden = false;
  document.getElementById('status').textContent = '';
  window.addEventListener('hashchange',render);
  document.addEventListener('visibilitychange',() => {
    if (!document.hidden && ['#inbox','#payment'].includes(location.hash)) void loadMacros();
  });
  render();
  return {
    setCounts(total,pending) {
      document.getElementById('total-count').textContent = total;
      document.getElementById('pending-count').textContent = pending;
    }
  };
}
