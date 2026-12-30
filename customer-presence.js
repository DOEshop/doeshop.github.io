import {projectUrl,publishableKey} from './inquiry-config.js';

export function trackCustomerPresence() {
  const pageId = crypto.randomUUID();
  const legacyKey = 'sb-'+new URL(projectUrl).hostname.split('.')[0]+'-auth-token';
  let tick = 0;
  let last = '';
  let sentAt = 0;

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

  async function report(away = false) {
    try {
      let session = JSON.parse(localStorage.getItem('doeshop-customer-session') || localStorage.getItem(legacyKey));
      if (!session?.user?.is_anonymous) return;
      const state = away || document.hidden ? 'away' : currentView();
      const signature = session.user.id+'/'+state;
      if (signature === last && (state === 'away' || Date.now()-sentAt < 20000)) return;
      last = signature;
      sentAt = Date.now();
      const sequence = ++tick;
      if (session.expires_at*1000 <= Date.now()+5000) {
        if (state === 'away') return;
        const {connectCustomer} = await import('./customer-chat.js?v=2');
        const {db} = await connectCustomer();
        session = (await db.auth.getSession()).data.session;
        if (!session || sequence !== tick) return;
      }
      const response = await fetch(projectUrl+'/rest/v1/rpc/report_inquiry_presence',{
        method:'POST',keepalive:true,referrerPolicy:'no-referrer',
        headers:{apikey:publishableKey,Authorization:'Bearer '+session.access_token,'Content-Type':'application/json'},
        body:JSON.stringify({page_id:pageId,tick:sequence,view_name:state})
      });
      if (!response.ok && sequence === tick) last = '';
    } catch { /* A later heartbeat retries if the page or network is unavailable. */ }
  }
  const update = () => report();
  window.addEventListener('doeshop-chat-view',update);
  window.addEventListener('hashchange',update);
  window.addEventListener('storage',event => {
    if (event.key === 'doeshop-customer-session' || event.key === legacyKey) update();
  });
  window.addEventListener('pagehide',() => report(true));
  window.addEventListener('pageshow',update);
  document.addEventListener('visibilitychange',update);
  window.setInterval(() => { if (!document.hidden) update(); },25000);
  update();
}
