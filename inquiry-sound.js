const sounds = [
  // Each pulse specifies its start time, duration, and starting/ending frequency.
  {id:'basic', name:'기본 알림음', wave:'sine', pulses:[[0,.32,780,780]]},
  {id:'bell', name:'레이더 스캔', wave:'sine',
    pulses:[[0,.16,460,1660,.86],[.23,.09,1470,1470,.76],[.40,.17,1470,1470,.42]]},
  {id:'double', name:'무전기 호출', wave:'square',
    pulses:[[0,.065,690,670,.54],[.095,.065,690,670,.54],[.26,.23,1060,960,.54]]},
  {id:'tap', name:'카메라 셔터', wave:'triangle',
    pulses:[[0,.045,1900,390,.95],[.045,.065,670,175,.92],[.20,.045,1250,280,.85],[.245,.055,420,160,.66]]},
  {id:'drop', name:'공간 워프', wave:'sawtooth',
    pulses:[[0,.24,300,1480,.65],[.235,.28,1480,340,.56]]},
  {id:'wood', name:'핀볼 범퍼', wave:'triangle',
    pulses:[[0,.19,1090,430,.92],[.15,.15,720,300,.86],[.30,.11,1170,560,.82],[.40,.18,630,250,.74]]},
  {id:'glass', name:'금속 공명', wave:'sine',
    pulses:[[0,.65,1060,1054,.79],[0,.30,1727,1719,.44],[0,.12,2430,2400,.24]]},
  {id:'soft', name:'엔진 점화', wave:'sawtooth',
    pulses:[[0,.10,290,415,.68],[.14,.11,330,490,.69],[.30,.40,410,1050,.72]]},
  {id:'pulse', name:'디지털 전신', wave:'square',
    pulses:[[0,.19,910,910,.50],[.25,.07,910,910,.60],[.36,.07,910,910,.60],[.52,.16,1320,1320,.50]]},
  {id:'echo', name:'잠수함 소나', wave:'sine',
    pulses:[[0,.48,730,700,1],[0,.12,1510,1370,.32],[.50,.31,730,700,.50]]}
];

export function setupInquirySound(userId) {
  const el = id => document.getElementById(id);
  const panel = el('sound-settings');
  const toggle = el('soundToggle');
  const slider = el('soundVolume');
  const status = el('soundStatus');
  const prefix = 'doeshop.staff.sound.' + userId;
  let context;
  let enabled = false;
  let selected = sounds[0];
  const playing = new Set();

  function save(key,value) {
    try { localStorage.setItem(prefix+key,value); } catch {}
  }
  function restore(key) {
    try { return localStorage.getItem(prefix+key); } catch { return null; }
  }
  function audioContext() {
    if (!context) {
      context = new AudioContext();
      context.onstatechange = updateStatus;
    }
    return context;
  }
  function updateStatus() {
    status.textContent = enabled ? (context?.state === 'running' ? '알림음 켜짐' : '알림음 대기 중') : '알림음 꺼짐';
  }
  function unlock() {
    if (!enabled) return;
    try {
      const ctx = audioContext();
      if (ctx.state !== 'running') ctx.resume().catch(updateStatus);
    } catch { status.textContent = '이 브라우저에서 소리를 재생할 수 없습니다.'; }
  }
  function stop() {
    for (const tone of playing) tone.stop();
    playing.clear();
  }
  function play() {
    stop();
    const level = slider.valueAsNumber / 50;
    if (!level) return;
    const now = context.currentTime;
    for (const [offset,duration,start,end,weight=1] of selected.pulses) {
      const at = now+offset;
      const tone = context.createOscillator();
      const volume = context.createGain();
      tone.type = selected.wave;
      tone.frequency.setValueAtTime(start,at);
      tone.frequency.exponentialRampToValueAtTime(end,at+duration);
      volume.gain.setValueAtTime(.001*level,at);
      volume.gain.exponentialRampToValueAtTime(.17*level*weight,at+.012);
      volume.gain.exponentialRampToValueAtTime(.001*level,at+duration);
      tone.connect(volume).connect(context.destination);
      playing.add(tone);
      tone.onended = () => { playing.delete(tone); tone.disconnect(); volume.disconnect(); };
      tone.start(at);
      tone.stop(at+duration);
    }
  }
  function setVolume(value) {
    slider.value = value?.trim() && Number.isFinite(Number(value)) ? value : '50';
    el('soundVolumeValue').textContent = slider.value+'%';
    slider.setAttribute('aria-valuetext',slider.value+'%');
  }
  function select(id) {
    selected = sounds.find(sound => sound.id === id) || sounds[0];
    el('sound-options').querySelector('input[value="'+selected.id+'"]').checked = true;
  }
  function setEnabled(value) {
    enabled = value;
    toggle.checked = value;
    if (enabled) unlock();
    else stop();
    updateStatus();
  }
  for (const sound of sounds) {
    const label = document.createElement('label');
    const radio = document.createElement('input');
    radio.type = 'radio';
    radio.name = 'notification-sound';
    radio.value = sound.id;
    radio.onchange = () => { select(sound.id); save('.tone',sound.id); };
    label.append(radio,sound.name);
    el('sound-options').append(label);
  }
  select(restore('.tone'));
  setVolume(restore('.volume'));
  setEnabled(restore('') === 'on');
  toggle.onchange = () => { setEnabled(toggle.checked); save('',enabled?'on':'off'); };
  slider.oninput = () => { setVolume(slider.value); save('.volume',slider.value); };
  el('sound-preview').onclick = async () => {
    try {
      const ctx = audioContext();
      if (ctx.state !== 'running') await ctx.resume();
      play();
    } catch { status.textContent = '미리 듣기를 재생하지 못했습니다.'; }
  };
  function close() { panel.open = false; panel.querySelector('summary').focus(); }
  el('sound-close').onclick = close;
  document.addEventListener('pointerdown',e => { if (panel.open && !panel.contains(e.target)) panel.open = false; });
  document.addEventListener('keydown',e => { if (panel.open && e.key === 'Escape') close(); });
  document.addEventListener('click',unlock);
  document.addEventListener('keydown',unlock);
  window.addEventListener('storage',e => {
    if (e.key === prefix+'.volume') setVolume(e.newValue);
    if (e.key === prefix+'.tone') select(e.newValue);
    if (e.key === prefix) setEnabled(e.newValue==='on');
  });
  return () => {
    if (enabled && context?.state === 'running') play();
  };
}
