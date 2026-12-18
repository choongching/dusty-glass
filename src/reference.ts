// Drop a reference photo anywhere on the page to show it beside the frame.
// The image stays in the browser only; nothing is uploaded or saved.
export function setupReference() {
  const box = document.getElementById('ref') as HTMLDivElement;
  const img = box.querySelector('img') as HTMLImageElement;
  let url = '';
  const show = (on: boolean) => {
    box.hidden = !on;
    document.body.classList.toggle('compare', on);
    window.dispatchEvent(new Event('resize'));
  };
  window.addEventListener('dragover', (e) => { e.preventDefault(); document.body.classList.add('drag'); });
  window.addEventListener('dragleave', () => document.body.classList.remove('drag'));
  window.addEventListener('drop', (e) => {
    e.preventDefault();
    document.body.classList.remove('drag');
    const f = e.dataTransfer?.files?.[0];
    if (!f || !f.type.startsWith('image/')) return;
    if (url) URL.revokeObjectURL(url);
    url = URL.createObjectURL(f);
    img.src = url;
    show(true);
  });
  return { hide: () => show(false), get visible() { return !box.hidden; } };
}
