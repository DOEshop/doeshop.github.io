export function readAccount(db) {
  return db.from('order_payment_account').select('bank,number,holder').eq('id',1).single();
}

export function setupAccountEditor(db) {
  const form = document.getElementById('payment-form');
  const fields = form.querySelector('fieldset');
  const status = document.getElementById('payment-status');
  const keys = ['bank','number','holder'];
  const editor = document.getElementById('macro-editor');
  const editorFields = editor.querySelector('fieldset');
  const inputs = [...editor.querySelectorAll('input')];
  const panel = document.getElementById('macro-phrases');
  const buttons = [...panel.querySelectorAll('button')];
  const defaults = buttons.map(button => button.textContent);
  const feedback = document.getElementById('macro-editor-status');
  let original;
  let dirty = false;
  let saving = false;
  let request = 0;
  let loadingMacros = false;
  let lastMacroRead = -Infinity;
  const macroCacheMs = 5 * 60 * 1000;

  // Plain text in this setting belongs to the retired single guidance button.
  function phrasesFrom(raw) {
    if (!raw?.startsWith('{"macroVersion":')) return defaults;
    const config = JSON.parse(raw);
    if (![1,2].includes(config.macroVersion) || !Array.isArray(config.phrases) ||
        config.phrases.length !== inputs.length ||
        !config.phrases.every(value => typeof value === 'string' && value.trim())) {
      throw new Error('Invalid macro settings');
    }
    if (config.macroVersion === 1) {
      const thanks = config.phrases.indexOf('감사합니다.');
      const friend = config.phrases.indexOf('친구추가 드렸습니다.');
      if (thanks >= 0 && friend > thanks) {
        [config.phrases[thanks],config.phrases[friend]] = [config.phrases[friend],config.phrases[thanks]];
      }
    }
    return config.phrases;
  }
  function displayMacros(raw) {
    const phrases = phrasesFrom(raw);
    phrases.forEach((text,index) => {
      buttons[index].textContent = buttons[index].title = text;
      if (!dirty) inputs[index].value = text;
    });
    if (!dirty) original = raw;
    lastMacroRead = performance.now();
    panel.disabled = false;
    editorFields.disabled = false;
  }
  async function loadMacros() {
    if (saving || loadingMacros || performance.now() - lastMacroRead < macroCacheMs) return;
    loadingMacros = true;
    const current = ++request;
    try {
      const result = await db.from('order_payment_account').select('guidance').eq('id',1).single();
      if (current !== request) return;
      if (result.error) throw result.error;
      displayMacros(result.data.guidance);
    } catch {
      if (current === request) feedback.textContent = '매크로를 불러오지 못했습니다. 메뉴를 다시 열어 주세요.';
    } finally {
      loadingMacros = false;
    }
  }
  editor.oninput = () => { dirty = true; feedback.textContent = ''; };
  editor.onsubmit = async event => {
    event.preventDefault();
    if (editorFields.disabled || saving) return;
    const phrases = inputs.map(input => input.value.trim());
    const empty = phrases.indexOf('');
    if (empty >= 0) {
      inputs[empty].focus();
      feedback.textContent = '빈 문구를 입력해 주세요.';
      return;
    }
    ++request;
    saving = editorFields.disabled = true;
    try {
      const guidance = JSON.stringify({macroVersion:2,phrases});
      let update = db.from('order_payment_account').update({guidance}).eq('id',1);
      update = original === null ? update.is('guidance',null) : update.eq('guidance',original);
      const {data,error} = await update.select('guidance').maybeSingle();
      if (error) throw error;
      if (!data) {
        // Keep the edits, but require another explicit save against the latest version.
        const latest = await db.from('order_payment_account').select('guidance').eq('id',1).single();
        if (latest.error) throw latest.error;
        displayMacros(latest.data.guidance);
        original = latest.data.guidance;
        feedback.textContent = '다른 관리자가 먼저 저장했습니다. 현재 입력한 문구로 적용하려면 다시 저장해 주세요.';
        return;
      }
      dirty = false;
      displayMacros(data.guidance);
      feedback.textContent = '저장했습니다. 상담창에 적용되었습니다.';
    } catch {
      feedback.textContent = '매크로를 저장하지 못했습니다. 다시 시도해 주세요.';
    } finally { saving = editorFields.disabled = false; }
  };
  let loaded = false;
  form.onsubmit = async event => {
    event.preventDefault();
    if (fields.disabled || !loaded) return;
    const account = Object.fromEntries(keys.map(key => [key,form.elements[key].value.trim()]));
    if (!account.bank || !account.holder) {
      status.textContent = '은행명과 예금주를 입력해 주세요.';
      return;
    }
    fields.disabled = true;
    try {
      const saved = await db.from('order_payment_account').update(account).eq('id',1).select('bank,number,holder').single();
      if (saved.error) throw saved.error;
      for (const key of keys) form.elements[key].value = saved.data[key];
      status.textContent = '저장했습니다. 다음 계좌 전송부터 적용됩니다.';
    } catch {
      status.textContent = '저장하지 못했습니다. 입력 내용을 확인하고 다시 시도해 주세요.';
    } finally { fields.disabled = false; }
  };
  async function loadAccount() {
    if (loaded) return;
    fields.disabled = true;
    status.textContent = '계좌를 불러오는 중입니다.';
    const {data,error} = await readAccount(db);
    if (error) {
      status.textContent = '계좌를 불러오지 못했습니다. 페이지를 새로고침해 주세요.';
      return;
    }
    for (const key of keys) form.elements[key].value = data[key];
    loaded = true;
    fields.disabled = false;
    status.textContent = '';
  }
  return {loadAccount,loadMacros};
}
