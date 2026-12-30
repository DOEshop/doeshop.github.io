export function setupInquirySound(userId) {
  const toggle = document.getElementById('soundToggle');
  const status = document.getElementById('soundStatus');
  let context;
  const preference = 'doeshop.staff.sound.' + userId;
  const slider = document.getElementById('soundVolume');
  const volumeValue = document.getElementById('soundVolumeValue');
  const volumePreference = preference + '.volume';
  let enabled = false;

  function showVolume(value) {
    slider.value = value !== null && value.trim() !== '' && Number.isFinite(Number(value)) ? value : '50';
    volumeValue.textContent = slider.value + '%';
    slider.setAttribute('aria-valuetext',volumeValue.textContent);
  }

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
    const level = slider.valueAsNumber / 50;
    if (!level) return;
    const at = context.currentTime;
    const tone = context.createOscillator();
    const volume = context.createGain();
    tone.frequency.value = 780;
    volume.gain.setValueAtTime(0.001 * level, at);
    volume.gain.exponentialRampToValueAtTime(0.17 * level, at + 0.015);
    volume.gain.exponentialRampToValueAtTime(0.001 * level, at + 0.32);
    tone.connect(volume).connect(context.destination);
    tone.onended = () => { tone.disconnect(); volume.disconnect(); };
    tone.start(at);
    tone.stop(at + 0.33);
  }

  function notify() {
    if (!enabled) return;
    if (context.state !== 'running') { playbackStatus(); return; }
    beep();
    status.textContent = '최근 고객 메시지 알림 · ' + new Date().toLocaleTimeString('ko-KR');
  }

  function setEnabled(value, preview = false) {
    enabled = value;
    toggle.textContent = value ? '알림음 끄기' : '알림음 켜기';
    toggle.setAttribute('aria-pressed',String(value));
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
      if (preview && context.state === 'running') beep();
    } catch {
      enabled = false;
      toggle.textContent = '알림음 켜기';
      toggle.setAttribute('aria-pressed','false');
      status.textContent = '알림음 연결에 실패했습니다. 다시 시도해 주세요.';
    }
  }

  toggle.onclick = () => {
    const next = !enabled;
    try { localStorage.setItem(preference, next ? 'on' : 'off'); } catch {}
    setEnabled(next, next);
  };
  slider.oninput = () => showVolume(slider.value);
  slider.onchange = () => {
    showVolume(slider.value);
    try { localStorage.setItem(volumePreference,slider.value); } catch {}
    if (enabled && slider.valueAsNumber > 0) {
      if (context.state === 'running') beep();
      else context.resume().then(() => { if (enabled) beep(); }).catch(() => {});
    }
  };
  slider.disabled = false;
  toggle.disabled = false;
  document.addEventListener('click', resumeAudio);
  document.addEventListener('keydown', resumeAudio);
  window.addEventListener('storage', event => {
    if (event.key === volumePreference) showVolume(event.newValue);
    if (event.key === preference && enabled !== (event.newValue === 'on')) {
      setEnabled(event.newValue === 'on');
    }
  });
  try {
    showVolume(localStorage.getItem(volumePreference));
    if (localStorage.getItem(preference) === 'on') setEnabled(true);
  } catch {}
  return notify;
}
