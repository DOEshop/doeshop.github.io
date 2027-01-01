import {projectUrl,publishableKey} from './inquiry-config.js';

export function trackCustomerPresence() {
  const pageId = crypto.randomUUID();
  const legacyKey = 'sb-'+new URL(projectUrl).hostname.split('.')[0]+'-auth-token';
  let tick = 0;
  let last = '';

  function currentView() {
    const priceFrame = document.querySelector('#price-view:not([hidden]) iframe');
    const catalog = priceFrame?.contentDocument || document;
    const panel = catalog.querySelector('#purchase-panel[open]:not(.folded)');
    const chat = panel?.querySelector('#chat-frame')?.contentDocument;
    const doc = chat || document;
    if (!catalog.querySelector('#order-info[open]') && /^\/inquiry(?:\.html)?$/.test(doc.location.pathname) &&
        doc.querySelector('#workspace:not([hidden])')) {
      return new URLSearchParams(doc.location.search).get('game') === 'poe' ? 'poe' : 'diablo';
    }
    return 'site';
  }

  function report(visit, away = false) {
    let session;
    try {
      session = JSON.parse(localStorage.getItem('doeshop-customer-session') || localStorage.getItem(legacyKey));
    } catch { /* Visitor statistics also work without a customer session. */ }
    if (!session?.user?.is_anonymous) return false;
    const state = away || document.hidden ? 'away' : currentView();
    const signature = session.user.id+'/'+state;
    if (!visit && signature === last) return true;
    last = signature;
    const sequence = ++tick;
    async function send() {
      if (session.expires_at*1000 <= Date.now()+5000 && state !== 'away') {
        const {connectCustomer} = await import('./customer-chat.js?v=2');
        const {db} = await connectCustomer();
        const renewed = (await db.auth.getSession()).data.session;
        if (renewed?.user.id !== session.user.id) throw new Error('Customer session changed');
        session = renewed;
      }
      const body = {page_id:pageId,tick:sequence,view_name:state};
      const headers = {apikey:publishableKey,Authorization:'Bearer '+session.access_token,'Content-Type':'application/json'};
      if (visit) {
        Object.assign(body,{visitor_key:visit.id,screen_name:visit.screen});
        headers['x-shop-device'] = visit.device;
      }
      const method = visit ? 'report_shop_activity' : 'report_inquiry_presence';
      const response = await fetch(projectUrl+'/rest/v1/rpc/'+method,{
        method:'POST',keepalive:true,referrerPolicy:'no-referrer',headers,body:JSON.stringify(body)
      });
      if (!response.ok) throw new Error('Activity request failed');
    }
    send().catch(() => {
      if (sequence === tick) last = '';
    });
    return true;
  }
  const update = () => report(null);
  window.addEventListener('doeshop-chat-view',update);
  window.addEventListener('storage',event => {
    if (event.key === 'doeshop-customer-session' || event.key === legacyKey) update();
  });
  window.addEventListener('pagehide',() => report(null,true));
  document.addEventListener('visibilitychange',() => { if (document.hidden) report(null,true); });
  return report;
}
