const windChoices = document.querySelectorAll('.wind-choices button');
const collections = document.querySelectorAll('.wind-collection button');
const lastChoice = new Map();

function showSpell(choice) {
  lastChoice.set(choice.closest('.wind-choice-group').id, choice);
  for (const option of windChoices) {
    const active = option === choice;
    option.setAttribute('aria-pressed', String(active));
    document.getElementById(option.getAttribute('aria-controls')).hidden = !active;
  }
}

for (const choice of windChoices) {
  choice.addEventListener('click', () => showSpell(choice));
}

for (const collection of collections) {
  collection.addEventListener('click', () => {
    const name = collection.dataset.collection;
    for (const option of collections) {
      const active = option === collection;
      option.setAttribute('aria-pressed', String(active));
      document.getElementById(option.dataset.collection).hidden = !active;
    }
    showSpell(lastChoice.get(name) ?? document.getElementById(name).querySelector('button'));
  });
}
