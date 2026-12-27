import { projectUrl, publishableKey } from './inquiry-config.js?v=2';

const el = id => document.getElementById(id);
const game = new URLSearchParams(location.search).get('game') === 'poe' ? 'poe' : 'diablo';
el('heading').textContent = (game === 'poe' ? 'POE2' : '디아블로') + ' 구매문의';
const status = message => { el('status').textContent = message; };

async function start() {
  if (!projectUrl || !publishableKey) {
    status('비공개 상담을 준비 중입니다. 아직 문의를 접수하지 않습니다.');
    return;
  }
  const { createClient } = await import('https://esm.sh/@supabase/supabase-js@2.49.4');
  const db = createClient(projectUrl, publishableKey);
  const { data, error } = await db.auth.getUser();
  if (!data.user) {
    el('auth').hidden = false;
    status('관리자와 비공개로 대화할 수 있습니다.');
    el('guest').onclick = async () => {
      el('guest').disabled = true;
      const result = await db.auth.signInAnonymously();
      if (result.error) {
        status('문의를 시작할 수 없습니다. 잠시 후 다시 시도해 주세요.');
        el('guest').disabled = false;
      } else location.reload();
    };
    el('login').onsubmit = async event => {
      event.preventDefault();
      const form = event.currentTarget;
      const email = form.elements.email.value.trim();
      const button = event.submitter;
      button.disabled = true;
      try {
        if (button.name === 'passwordLogin') {
          const result = await db.auth.signInWithPassword({email, password: form.elements.password.value});
          if (result.error) throw result.error;
          location.reload();
        } else {
          const result = await db.auth.signInWithOtp({email, options: {shouldCreateUser: false, emailRedirectTo: location.origin + location.pathname}});
          if (result.error) throw result.error;
          status('관리자 이메일로 보낸 로그인 링크를 열어 주세요.');
        }
      } catch { status('로그인을 진행하지 못했습니다. 계정 정보를 확인하고 잠시 후 다시 시도해 주세요.'); }
      finally { button.disabled = false; }
    };
    return;
  }
  if (error) throw error;
  const user = data.user.id;
  db.auth.onAuthStateChange(event => { if (event === 'SIGNED_OUT') location.reload(); });
  const role = await db.from('inquiry_staff').select('user_id').maybeSingle();
  if (role.error) throw role.error;
  const staff = Boolean(role.data);
  el('workspace').hidden = false;
  el('inbox').hidden = !staff;
  el('logout').hidden = Boolean(data.user.is_anonymous);
  el('logout').onclick = async () => {
    const result = await db.auth.signOut();
    if (result.error) status('로그아웃하지 못했습니다. 다시 시도해 주세요.');
  };
  const rooms = el('rooms');
  const recipient = () => staff ? rooms.value : user;
  let version = 0;
  async function refresh() {
    const current = ++version;
    if (staff) {
      const list = await db.from('inquiry_inbox').select('customer').eq('game',game).order('latest',{ascending:false});
      if (current !== version) return;
      if (list.error) throw list.error;
      const selected = rooms.value;
      rooms.replaceChildren(...list.data.map(row => new Option('고객 ' + row.customer, row.customer)));
      if (list.data.some(row => row.customer === selected)) rooms.value = selected;
    }
    const customer = recipient();
    el('chat').hidden = !customer;
    if (!customer) { status('접수된 구매문의가 없습니다.'); return; }
    const result = await db.from('inquiry_messages').select('sender,body,created_at').eq('game',game)
      .eq('customer',customer).order('id',{ascending:false}).limit(100);
    if (current !== version || customer !== recipient()) return;
    if (result.error) throw result.error;
    el('messages').replaceChildren(...result.data.reverse().map(row => {
      const li = document.createElement('li');
      const by = row.sender === customer ? '고객' : '관리자';
      li.textContent = by + ' · ' + new Date(row.created_at).toLocaleString('ko-KR') + '\n' + row.body;
      return li;
    }));
    status(result.data.length ? '최근 메시지를 표시합니다.' : '첫 문의를 작성해 주세요.');
  }
  const update = () => refresh().catch(() => status('대화를 불러오지 못했습니다. 잠시 후 다시 시도합니다.'));
  rooms.onchange = () => { el('messages').replaceChildren(); el('compose').reset(); update(); };
  el('compose').onsubmit = async event => {
    event.preventDefault();
    const form = event.currentTarget;
    const body = form.elements.body.value.trim();
    if (!body || !recipient()) return;
    const button = form.querySelector('button');
    if (button.disabled) return;
    button.disabled = true;
    try {
      const sent = await db.from('inquiry_messages').insert({ game, customer:recipient(), body });
      if (sent.error) throw sent.error;
      if (form.elements.body.value.trim() === body) form.reset();
      await update();
    } catch { status('메시지를 전송하지 못했습니다. 다시 시도해 주세요.'); }
    finally { button.disabled = false; }
  };
  await update();
  setInterval(() => { if (!document.hidden) update(); }, 5000);
}
start().catch(() => status('상담 서비스에 연결하지 못했습니다. 잠시 후 다시 시도해 주세요.'));
