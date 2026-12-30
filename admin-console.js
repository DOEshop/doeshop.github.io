import {setupStatistics} from './admin-statistics.js?v=1';
import {setupBoardAdmin} from './board-admin.js';

import {setupAccountEditor} from './payment-account.js?v=3';

const titles = new Map([
  ['stats','통계'], ['payment','입금 계좌 · 안내 문구'], ['home','운영 현황'], ['board','게시판 관리'], ['inbox','상담 관리'], ['diablo','디아블로4 시세표'], ['poe','POE2 시세표']
]);

export function setupAdminConsole(db) {
  const loadAccount = setupAccountEditor(db);
  const loadStatistics = setupStatistics(db);
  const loadBoard = setupBoardAdmin(db);
  const nav = document.getElementById('admin-nav');
  const panels = document.querySelectorAll('[data-view]');
  function render() {
    const fragment = location.hash.slice(1);
    const view = titles.has(fragment) ? fragment : 'home';
    const title = titles.get(view);
    document.getElementById('heading').textContent = title;
    if (view === 'stats') loadStatistics();
    if (view === 'payment') loadAccount();
    if (view === 'board') loadBoard();
    document.title = title + ' · DOEshop 관리자';
    for (const panel of panels) panel.hidden = panel.dataset.view !== view;
    for (const link of nav.querySelectorAll('a')) {
      if (link.hash === '#' + view) link.setAttribute('aria-current','page');
      else link.removeAttribute('aria-current');
    }
  }
  nav.hidden = false;
  document.getElementById('status').textContent = '';
  window.addEventListener('hashchange',render);
  render();
  return {
    setCounts(total,pending) {
      document.getElementById('total-count').textContent = total;
      document.getElementById('pending-count').textContent = pending;
    }
  };
}
