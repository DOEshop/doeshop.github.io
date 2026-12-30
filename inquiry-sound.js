const sounds = [
  // Each pulse specifies its start time, duration, and starting/ending frequency.
  {id:'basic', name:'기본 알림음', wave:'sine', pulses:[[0,.32,780,780]]},
  {id:'bell', name:'부드러운 종소리', wave:'sine', pulses:[[0,.62,990,980],[0,.14,1970,1960,.22]]},
  {id:'double', name:'또렷한 두 번 울림', wave:'sine', pulses:[[0,.12,850,850],[.19,.15,850,850]]},
  {id:'tap', name:'가벼운 톡', wave:'triangle', pulses:[[0,.10,680,270]]},
  {id:'drop', name:'물방울', wave:'sine', pulses:[[0,.19,390,1200]]},
  {id:'wood', name:'나무 두드림', wave:'triangle', pulses:[[0,.09,410,160],[.14,.08,330,140]]},
  {id:'glass', name:'유리 울림', wave:'sine', pulses:[[0,.45,1430,1420],[0,.21,2210,2190,.18]]},
  {id:'soft', name:'낮은 울림', wave:'sine', pulses:[[0,.45,380,300]]},
  {id:'pulse', name:'짧은 세 번 울림', wave:'triangle', pulses:[[0,.08,670,670],[.13,.08,670,670],[.26,.10,670,670]]},
  {id:'echo', name:'잔잔한 메아리', wave:'sine', pulses:[[0,.19,930,810],[.23,.21,930,810,.45],[.47,.23,930,810,.2]]}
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
