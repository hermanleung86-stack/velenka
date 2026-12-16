const choices = document.querySelectorAll('.spell-choice');

for (const choice of choices) {
  choice.addEventListener('click', () => {
    for (const option of choices) {
      const active = option === choice;
      option.setAttribute('aria-pressed', String(active));
      document.getElementById(option.getAttribute('aria-controls')).hidden = !active;
    }
  });
}
