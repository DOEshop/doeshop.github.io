export function bindPriceDrag(list, move, enabled) {
  let drag;
  function mark() {
    const rect = list.getBoundingClientRect();
    const y = Math.max(rect.top + 1, Math.min(rect.bottom - 1, drag.y));
    const target = document.elementFromPoint(rect.left + rect.width / 2, y)?.closest('li');
    drag.target?.classList.remove('drop-before','drop-after');
    drag.target = target && list.contains(target) ? target : null;
    if (!drag.target) return;
    const bounds = target.getBoundingClientRect();
    drag.after = y >= bounds.top + bounds.height / 2;
    target.classList.add(drag.after ? 'drop-after' : 'drop-before');
  }
  function scroll() {
    if (!drag) return;
    const bounds = list.getBoundingClientRect();
    if (drag.y < bounds.top + 28) list.scrollTop -= 7;
    else if (drag.y > bounds.bottom - 28) list.scrollTop += 7;
    mark();
    drag.frame = requestAnimationFrame(scroll);
  }
  function finish(event, commit) {
    if (!drag || event.pointerId !== drag.pointer) return;
    if (commit) { drag.y = event.clientY; mark(); }
    const state = drag;
    drag = null;
    cancelAnimationFrame(state.frame);
    state.row.classList.remove('dragging');
    state.target?.classList.remove('drop-before','drop-after');
    if (list.hasPointerCapture(state.pointer)) list.releasePointerCapture(state.pointer);
    if (commit && state.target) move(state.row.dataset.id,state.target.dataset.id,state.after);
  }
  list.addEventListener('pointerdown', event => {
    const handle = event.target.closest('.price-grip');
    if (!handle || drag || event.button !== 0 || !enabled()) return;
    event.preventDefault();
    const row = handle.closest('li');
    drag = {row, pointer:event.pointerId, y:event.clientY};
    row.classList.add('dragging');
    list.setPointerCapture(event.pointerId);
    scroll();
  });
  list.addEventListener('pointermove', event => {
    if (drag && event.pointerId === drag.pointer) drag.y = event.clientY;
  });
  list.addEventListener('pointerup',event => finish(event,true));
  list.addEventListener('pointercancel',event => finish(event,false));
  list.addEventListener('lostpointercapture',event => finish(event,false));
}
