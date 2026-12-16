const disclosure = document.querySelector('.tier-disclosure');
const trigger = disclosure.querySelector('button');
const chart = disclosure.querySelector('#tier-chart');
let pinned = false;

function show(visible) {
  chart.hidden = !visible;
  trigger.setAttribute('aria-expanded', String(visible));
}

disclosure.addEventListener('pointerenter', event => {
  if (event.pointerType === 'mouse') show(true);
});
disclosure.addEventListener('pointerleave', event => {
  if (event.pointerType === 'mouse' && !pinned && !trigger.matches(':focus-visible')) show(false);
});
trigger.addEventListener('focus', () => {
  if (trigger.matches(':focus-visible')) show(true);
});
trigger.addEventListener('blur', () => {
  if (!pinned && !disclosure.matches(':hover')) show(false);
});
trigger.addEventListener('click', () => {
  pinned = !pinned;
  show(pinned);
});
document.addEventListener('pointerdown', event => {
  if (!disclosure.contains(event.target)) {
    pinned = false;
    show(false);
  }
});
document.addEventListener('keydown', event => {
  if (event.key === 'Escape') {
    pinned = false;
    show(false);
  }
});

const pickKey = 'velenka-stratum-picks';
let picks = {};
try { picks = JSON.parse(localStorage.getItem(pickKey)) || {}; } catch { /* none */ }
for (const group of document.querySelectorAll('.origin-picks')) {
  const slot = group.dataset.slot;
  const paint = () => {
    for (const button of group.querySelectorAll('button')) {
      button.setAttribute('aria-pressed', String(picks[slot] === button.dataset.skill));
    }
  };
  paint();
  group.addEventListener('click', (event) => {
    const button = event.target.closest('button');
    if (!button) return;
    picks[slot] = picks[slot] === button.dataset.skill ? '' : button.dataset.skill;
    try { localStorage.setItem(pickKey, JSON.stringify(picks)); } catch { /* session only */ }
    paint();
  });
}
