const panel = document.getElementById('purchase-panel');
const closeChat = () => panel.close();
const drafts = new Map();
let frame;
let draftKey;

for (const link of document.querySelectorAll('a[href^="inquiry.html?game="][aria-haspopup="dialog"]')) {
  link.addEventListener('click', event => {
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey || !panel.showModal) return;
    event.preventDefault();
    const url = new URL(link.href);
    const game = url.searchParams.get('game');
    draftKey = url.href;
    const action = url.searchParams.get('mode') === 'order' ? '주문' : '구매문의';
    const title = (game === 'poe' ? 'POE2' : '디아블로4') + ' ' + action;
    document.getElementById('purchase-title').textContent = title;
    frame = document.createElement('iframe');
    frame.title = title + ' 대화';
    frame.addEventListener('load', () => {
      const doc = frame?.contentDocument;
      if (!doc) return;
      const input = doc.querySelector('#compose textarea');
      if (input && drafts.has(draftKey)) input.value = drafts.get(draftKey);
      doc.addEventListener('keydown', e => {
        if (e.key === 'Escape' && !e.isComposing) { e.preventDefault(); closeChat(); }
      });
    });
    url.searchParams.set('panel','1');
    frame.src = url.href;
    panel.append(frame);
    panel.classList.toggle('cart-aligned',link.classList.contains('chat-launcher'));
    panel.showModal();
  });
}
panel.querySelector('button').addEventListener('click', closeChat);
panel.addEventListener('close', () => {
  const input = frame?.contentDocument?.querySelector('#compose textarea');
  if (input?.value) drafts.set(draftKey,input.value);
  else drafts.delete(draftKey);
  frame?.remove();
  frame = null;
});
