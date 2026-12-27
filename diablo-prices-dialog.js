(() => {
  const link = document.getElementById('diablo-price-link');
  const dialog = document.getElementById('diablo-price-dialog');
  link.addEventListener('click', event => {
    if (!dialog.showModal || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    if (!dialog.querySelector('iframe')) {
      const frame = document.createElement('iframe');
      frame.title = '디아블로 시세표 내용';
      frame.addEventListener('load', () => {
        frame.contentDocument?.addEventListener('keydown', key => {
          if (key.key === 'Escape') dialog.close();
        });
      });
      frame.src = link.href;
      dialog.append(frame);
    }
    dialog.showModal();
  });
  dialog.querySelector('button').addEventListener('click', () => dialog.close());
})();
