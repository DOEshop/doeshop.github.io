export function setupInquirySound(db, userId, onMessage) {
  const toggle = document.getElementById('soundToggle');
  const status = document.getElementById('soundStatus');
  let context;
  let active;
  const preference = 'doeshop.staff.sound.' + userId;
  let enabled = false;
  let generation = 0;

  function resumeAudio() {
    if (enabled && context && context.state !== 'running') {
      // A resume request can stay pending until a trusted gesture.
      context.resume().catch(() => {});
    }
  }

  function playbackStatus() {
    if (!enabled) return;
    status.textContent = context.state === 'running'
      ? '알림음 켜짐'
      : '알림음 켜짐 · 소리를 재생하려면 페이지를 한 번 클릭해 주세요.';
  }

  function beep() {
    const at = context.currentTime;
    const tone = context.createOscillator();
    const volume = context.createGain();
    tone.frequency.value = 780;
    volume.gain.setValueAtTime(0.001, at);
    volume.gain.exponentialRampToValueAtTime(0.17, at + 0.015);
    volume.gain.exponentialRampToValueAtTime(0.001, at + 0.32);
    tone.connect(volume).connect(context.destination);
    tone.onended = () => { tone.disconnect(); volume.disconnect(); };
    tone.start(at);
    tone.stop(at + 0.33);
  }

  function stop() {
    const old = active;
    active = null;
    if (old) {
      clearInterval(old.timer);
      if (old.channel) db.removeChannel(old.channel);
    }
    toggle.textContent = '알림음 켜기';
    toggle.setAttribute('aria-pressed', 'false');
  }

  function notify(state, rows) {
    if (active !== state) return;
    let changed = false;
    for (const row of rows) {
      if (row.id <= state.cursor || row.sender !== row.customer || state.seen.has(row.id)) continue;
      state.seen.add(row.id);
      changed = true;
    }
    if (!changed) return;
    if (context.state !== 'running') {
      playbackStatus();
      onMessage();
      return;
    }
    beep();
    status.textContent = '최근 고객 메시지 알림 · ' + new Date().toLocaleTimeString('ko-KR');
    onMessage();
  }

  // Recover inserts missed while the socket was connecting or reconnecting.
  async function catchUp(state) {
    if (active !== state || state.checking) return;
    state.checking = true;
    try {
      while (active === state) {
        const result = await db.from('inquiry_messages').select('id,sender,customer')
          .gt('id',state.cursor).order('id').limit(200);
        if (active !== state || result.error || !result.data.length) return;
        notify(state,result.data);
        state.cursor = result.data.at(-1).id;
        for (const id of state.seen) if (id <= state.cursor) state.seen.delete(id);
        if (result.data.length < 200) return;
      }
    } finally { state.checking = false; }
  }

  async function setEnabled(value, preview = false) {
    const attempt = ++generation;
    enabled = value;
    stop();
    if (!enabled) {
      status.textContent = '알림음 꺼짐';
      return;
    }
    try {
      if (!context) {
        context = new AudioContext();
        context.onstatechange = playbackStatus;
      }
      resumeAudio();
      toggle.textContent = '알림음 끄기';
      toggle.setAttribute('aria-pressed','true');
      playbackStatus();
      const result = await db.from('inquiry_messages').select('id').order('id',{ascending:false}).limit(1);
      if (attempt !== generation) return;
      if (result.error) throw result.error;
      const state = {cursor: result.data[0]?.id ?? 0, seen: new Set()};
      active = state;
      state.channel = db.channel('staff-inquiry-sound')
        .on('postgres_changes', {event:'INSERT',schema:'public',table:'inquiry_messages'},
          event => notify(state,[event.new]))
        .subscribe(connection => { if (connection === 'SUBSCRIBED') catchUp(state); });
      state.timer = setInterval(() => catchUp(state), 20000);
      if (preview && context.state === 'running') beep();
    } catch {
      if (attempt !== generation) return;
      enabled = false;
      stop();
      status.textContent = '알림음 연결에 실패했습니다. 다시 시도해 주세요.';
    }
  }

  toggle.onclick = () => {
    const next = !enabled;
    try { localStorage.setItem(preference, next ? 'on' : 'off'); } catch {}
    setEnabled(next, next);
  };
  toggle.disabled = false;
  document.addEventListener('click', resumeAudio);
  document.addEventListener('keydown', resumeAudio);
  window.addEventListener('storage', event => {
    if (event.key === preference && enabled !== (event.newValue === 'on')) {
      setEnabled(event.newValue === 'on');
    }
  });
  try {
    if (localStorage.getItem(preference) === 'on') setEnabled(true);
  } catch {}
}
