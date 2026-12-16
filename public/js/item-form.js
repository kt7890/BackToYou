(function () {
  const file = document.getElementById('image'), preview = document.getElementById('preview');
  if (file) file.addEventListener('change', () => {
    const f = file.files[0];
    if (!f) { preview.classList.add('d-none'); return; }
    if (f.size > 3 * 1024 * 1024) { alert('Image must be under 3 MB.'); file.value = ''; preview.classList.add('d-none'); return; }
    preview.src = URL.createObjectURL(f); preview.classList.remove('d-none');
  });
  const hint = document.getElementById('sensitive-hint'), cat = document.getElementById('category'), store = document.getElementById('storage');
  if (hint && cat && store) {
    const sensitive = hint.dataset.categories.split('|');
    const update = () => hint.classList.toggle('d-none', !(sensitive.includes(cat.value) && store.value === 'finder'));
    cat.addEventListener('change', update); store.addEventListener('change', update); update();
  }
})();
// Duplicate-report hint: warns (without blocking) when a similar active report already exists.
(function () {
  const dup = document.getElementById('dup-warning'), form = document.querySelector('form[data-type]');
  const title = document.getElementById('title'), cat = document.getElementById('category');
  if (!dup || !form || !title || !cat) return;
  let timer;
  const check = () => {
    const q = title.value.trim();
    if (q.length < 3 || !cat.value) { dup.classList.add('d-none'); return; }
    const p = new URLSearchParams({ type: form.dataset.type, category: cat.value, title: q });
    if (form.dataset.itemId) p.set('exclude', form.dataset.itemId);
    fetch('/items/similar?' + p, { credentials: 'same-origin' }).then(r => (r.ok ? r.json() : [])).then(list => {
      dup.replaceChildren();
      if (!list.length) { dup.classList.add('d-none'); return; }
      const h = document.createElement('strong'); h.textContent = 'Similar reports already exist. Check these before submitting:'; dup.appendChild(h);
      const ul = document.createElement('ul'); ul.className = 'mb-0 mt-1';
      list.forEach(i => { const li = document.createElement('li'), a = document.createElement('a'); a.href = '/items/' + encodeURIComponent(i.id); a.target = '_blank'; a.rel = 'noopener'; a.textContent = i.title + ' (' + i.location + ')'; li.appendChild(a); ul.appendChild(li); });
      dup.appendChild(ul); dup.classList.remove('d-none');
    }).catch(() => {});
  };
  [title, cat].forEach(el => el.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(check, 400); }));
})();
