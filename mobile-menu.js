(() => {
  const button = document.querySelector('.external-toggle');
  const links = document.getElementById('external-menu');
  const mobile = matchMedia('(max-width:1000px)');
  function setOpen(open) {
    links.hidden = mobile.matches && !open;
    button.setAttribute('aria-expanded',String(open));
  }
  function resize() {
    button.hidden = !mobile.matches;
    setOpen(false);
  }
  button.onclick = () => setOpen(links.hidden);
  document.addEventListener('click',event => {
    if (!button.contains(event.target)) setOpen(false);
  });
  document.addEventListener('keydown',event => {
    if (event.key === 'Escape' && mobile.matches && !links.hidden) {
      setOpen(false);
      button.focus();
    }
  });
  window.addEventListener('hashchange',() => setOpen(false));
  mobile.addEventListener('change',resize);
  resize();
})();
