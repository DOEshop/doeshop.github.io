const sounds = [
  // Each pulse specifies its start time, duration, and starting/ending frequency.
  {id:'basic', name:'기본 알림음', wave:'sine', pulses:[[0,.32,780,780]]},
  {id:'bell', name:'철탑 타종', wave:'sine', hold:.12,
    pulses:[0,1.15,2.3].flatMap(at => [[at,1.65,520,514,.78],[at,1.05,1133,1124,.42],[at,.47,1870,1840,.22]])},
  {id:'double', name:'항구 안개나팔', wave:'sawtooth', hold:.76,
    pulses:[[0,1.30,239,229,.9],[0,1.25,354,346,.38],[1.68,2.15,224,213,.9],[1.68,2.1,335,325,.38]]},
  {id:'tap', name:'격납고 철문', wave:'triangle', hold:.19,
    pulses:[0,.32,1.32,1.64,2.68].flatMap(at => [[at,.68,780,195,.94],[at,.46,1430,680,.45]])},
  {id:'drop', name:'회전 사이렌', wave:'sawtooth', hold:.86,
    pulses:[0,1.45,2.90].flatMap(at => [[at,.74,470,1210,.83],[at+.72,.70,1210,470,.79]])},
  {id:'wood', name:'터빈 시동', wave:'triangle', hold:.72,
    pulses:[[0,.40,310,470,1.08],[.52,.56,375,690,1.08],[1.19,.80,440,1030,1.08],[2.12,1.46,490,1400,1.08],[3.56,.54,1380,740,.75]]},
  {id:'glass', name:'수정 공명', wave:'sine', hold:.34,
    pulses:[0,1.72].flatMap(at => [[at,2.18,894,892,.70],[at,2.08,901,899,.52],[at,.92,2025,2019,.22]])},
  {id:'soft', name:'심해 탐지음', wave:'sine', hold:.45,
    pulses:[0,1.55,3.1].flatMap(at => [[at,.40,1490,1010,1.04],[at+.40,.75,510,475,.76],[at+.85,.50,1000,960,.32]])},
  {id:'pulse', name:'관제탑 호출', wave:'square', hold:.69,
    pulses:[0,1.74].flatMap(at => [[at,.17,730,730,.82],[at+.26,.17,730,730,.82],[at+.54,.26,1110,1110,.78],[at+.94,.65,820,765,.83]])},
  {id:'echo', name:'궤도 진입 경보', wave:'square', hold:.62,
    pulses:[[0,1.15,1340,370,.80],[1.33,.96,960,340,.81],[2.65,1.25,520,1090,.85]]}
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
      const peak = (selected.hold ? .32 : .17)*level*weight;
      volume.gain.exponentialRampToValueAtTime(peak,at+.012);
      if (selected.hold) {
        volume.gain.exponentialRampToValueAtTime(peak*.85,at+duration*selected.hold);
      }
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
