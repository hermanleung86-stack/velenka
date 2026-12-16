const key = 'velenka-preview-alex-rest';
const status = document.querySelector('#gm-rest-status');
const controls = [...document.querySelectorAll('[data-decision]')];
const read = () => JSON.parse(localStorage.getItem(key));

function render() {
  const request = read();
  const pending = request?.state === 'pending';
  status.textContent = pending ? '亞歷斯申請'+(request.amount === 1 ? '小休息' : '大休息') : '目前沒有待核准的休息。';
  for (const control of controls) control.disabled = !pending;
}

for (const control of controls) {
  control.addEventListener('click', () => {
    const request = read();
    if (request?.state !== 'pending') return;
    localStorage.setItem(key, JSON.stringify({...request,state:control.dataset.decision}));
    render();
  });
}
window.addEventListener('storage', event => { if (event.key === key) render(); });
render();
