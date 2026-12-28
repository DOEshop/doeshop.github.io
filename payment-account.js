export function readAccount(db) {
  return db.from('order_payment_account').select('bank,number,holder,guidance').eq('id',1).single();
}

export function setupAccountEditor(db) {
  const form = document.getElementById('payment-form');
  const fields = form.querySelector('fieldset');
  const status = document.getElementById('payment-status');
  const keys = ['bank','number','holder'];
  const guidanceForm = document.getElementById('guidance-form');
  const guidanceField = guidanceForm.elements.guidance;
  const saveGuidance = guidanceForm.querySelector('button');
  const guidanceStatus = document.getElementById('guidance-status');
  guidanceForm.onsubmit = async event => {
    event.preventDefault();
    const guidance = guidanceField.value.trim();
    if (saveGuidance.disabled) return;
    if (!guidance) {
      guidanceStatus.textContent = '안내 문구를 입력해 주세요.';
      guidanceField.focus();
      return;
    }
    guidanceField.disabled = saveGuidance.disabled = true;
    try {
      const {data,error} = await db.from('order_payment_account').update({guidance}).eq('id',1).select('guidance').single();
      if (error) throw error;
      guidanceField.value = data.guidance;
      guidanceStatus.textContent = '안내 문구를 저장했습니다.';
    } catch {
      guidanceStatus.textContent = '저장하지 못했습니다. 다시 시도해 주세요.';
    } finally { guidanceField.disabled = saveGuidance.disabled = false; }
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
  return async () => {
    if (loaded) return;
    fields.disabled = true;
    status.textContent = '계좌를 불러오는 중입니다.';
    const {data,error} = await readAccount(db);
    if (error) {
      status.textContent = '계좌를 불러오지 못했습니다. 페이지를 새로고침해 주세요.';
      return;
    }
    for (const key of keys) form.elements[key].value = data[key];
    guidanceField.value = data.guidance;
    guidanceField.disabled = saveGuidance.disabled = false;
    loaded = true;
    fields.disabled = false;
    status.textContent = '';
  };
}
