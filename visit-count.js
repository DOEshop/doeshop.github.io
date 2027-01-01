import {projectUrl,publishableKey} from './inquiry-config.js';

import {trackCustomerPresence} from './customer-presence.js?v=2';
import {shopDevice} from './shop-device.js';

if (window === window.top) {
  const reportActivity = trackCustomerPresence();
  const device = shopDevice();
  const headers = {apikey:publishableKey,'Content-Type':'application/json','x-shop-device':device};
  let lastScreen;
  let memory;
  let heartbeat;
  let lastActivity;
  const heartbeatMs = 30000;

  function pause() {
    clearTimeout(heartbeat);
    lastActivity = undefined;
  }

  function record(force = false) {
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
    const activity = visitor.id + '/' + signature;
    if (!force && activity === lastActivity) return;
    lastActivity = activity;
    clearTimeout(heartbeat);
    heartbeat = setTimeout(() => record(true),heartbeatMs);
    if (!reportActivity({id:visitor.id,screen,device})) {
      fetch(projectUrl+'/rest/v1/rpc/touch_shop_visit',{method:'POST',headers,
        body:JSON.stringify({visitor_key:visitor.id,screen_name:screen}),referrerPolicy:'no-referrer'}).catch(()=>{});
    }
    if (signature === lastScreen) return;
    lastScreen = signature;
    fetch(projectUrl+'/rest/v1/rpc/record_shop_view',{method:'POST',headers,
      body:JSON.stringify({visitor_key:visitor.id,screen}),keepalive:true,referrerPolicy:'no-referrer'}).catch(()=>{});
  }
  window.addEventListener('hashchange',() => record());
  window.addEventListener('pageshow',event => { if (event.persisted) record(); });
  window.addEventListener('pagehide',pause);
  document.addEventListener('visibilitychange',() => {
    if (document.hidden) pause();
    else record();
  });
  record();
}
