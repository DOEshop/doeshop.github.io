import {projectUrl,publishableKey} from './inquiry-config.js';

if (window === window.top) {
  import('./customer-presence.js?v=1').then(({trackCustomerPresence}) => trackCustomerPresence());
  const ua = navigator.userAgent;
  const mobile = navigator.userAgentData?.mobile || /Android|iPhone|iPad|iPod|Mobile/i.test(ua) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const device = mobile ? 'mobile' : /Windows NT|Macintosh|CrOS|X11|Linux x86_64/i.test(ua) ? 'pc' : 'unknown';
  const headers = {apikey:publishableKey,'Content-Type':'application/json','x-shop-device':device};
  let lastScreen;
  let memory;
  function record() {
    if (document.visibilityState !== 'visible') return;
    const route = location.pathname.replace(/\.html$/,'').split('/').pop();
    const section = route && route !== 'index' ? route : location.hash.slice(1);
    const screen = {'diablo-prices':'diablo','poe-prices':'poe',thread:'board',board:'board',inquiry:'inquiry'}[section] || 'home';
    const day = new Date(Date.now()+9*3600000).toISOString().slice(0,10);
    const signature = day + '/' + screen;
    let visitor = memory;
    try { visitor = JSON.parse(localStorage.getItem('doeshop.visit.day')) || memory; } catch {}
    if (visitor?.day !== day || !visitor.id) {
      visitor = {day,id:crypto.randomUUID()};
      try { localStorage.setItem('doeshop.visit.day',JSON.stringify(visitor)); } catch {}
    }
    memory = visitor;
    fetch(projectUrl+'/rest/v1/rpc/touch_shop_visit',{method:'POST',headers,
      body:JSON.stringify({visitor_key:visitor.id,screen_name:screen}),referrerPolicy:'no-referrer'}).catch(()=>{});
    if (signature === lastScreen) return;
    lastScreen = signature;
    fetch(projectUrl+'/rest/v1/rpc/record_shop_view',{method:'POST',headers,
      body:JSON.stringify({visitor_key:visitor.id,screen}),keepalive:true,referrerPolicy:'no-referrer'}).catch(()=>{});
  }
  window.addEventListener('hashchange',record);
  document.addEventListener('visibilitychange',record);
  window.setInterval(record,30000);
  record();
}
