// Tema claro e escuro, em todas as páginas. Roda no <head>, antes de desenhar, para não piscar o tema errado.
// Sem escolha guardada, vale o do sistema (tokens.css).
(function () {
  const KEY = 'mapinguari-tema';
  const root = document.documentElement;
  try { const saved = localStorage.getItem(KEY); if (saved) root.dataset.theme = saved; } catch (e) { /* sem armazenamento: segue o sistema */ }
  document.addEventListener('click', (e) => {
    if (!e.target.closest || !e.target.closest('#btn-tema')) return;
    const dark = root.dataset.theme ? root.dataset.theme === 'escuro' : matchMedia('(prefers-color-scheme: dark)').matches;
    root.dataset.theme = dark ? 'claro' : 'escuro';
    try { localStorage.setItem(KEY, root.dataset.theme); } catch (err) { /* idem */ }
  });
  // O mesmo tema pelas Preferências do app; "auto" volta a seguir o sistema.
  document.addEventListener('change', (e) => {
    if (e.target.name !== 'tema') return;
    const tema = e.target.value === 'auto' ? '' : e.target.value;
    if (tema) root.dataset.theme = tema; else delete root.dataset.theme;
    try { if (tema) localStorage.setItem(KEY, tema); else localStorage.removeItem(KEY); } catch (err) { /* idem */ }
  });
}());
