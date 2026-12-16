const controls = document.querySelectorAll('.world-controls button');

for (const control of controls) {
  control.addEventListener('click', () => {
    for (const item of controls) {
      const active = item === control;
      item.setAttribute('aria-pressed', String(active));
      document.getElementById(item.getAttribute('aria-controls')).hidden = !active;
    }
  });
}
