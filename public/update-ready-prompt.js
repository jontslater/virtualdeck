(function () {
  const api = window.electronAPI;
  if (!api || typeof api.onUpdateStatus !== 'function') return;

  function show(version) {
    if (document.getElementById('vd-update-ready')) return;
    const box = document.createElement('div');
    box.id = 'vd-update-ready';
    box.setAttribute('role', 'status');
    box.style.cssText =
      'position:fixed;right:16px;bottom:16px;z-index:100000;display:flex;align-items:center;gap:6px;' +
      'padding:6px;border-radius:10px;background:#16142A;border:1px solid #F4CE25;box-shadow:0 6px 20px rgba(0,0,0,.4);';

    const restart = document.createElement('button');
    restart.type = 'button';
    restart.textContent = 'Update ready, restart';
    restart.title = version ? `Install version ${version}` : 'Install update';
    restart.style.cssText =
      'background:#F4CE25;color:#16142A;border:0;border-radius:6px;padding:6px 12px;font-weight:600;cursor:pointer;';
    restart.addEventListener('click', () => api.installUpdate());

    const dismiss = document.createElement('button');
    dismiss.type = 'button';
    dismiss.textContent = '✕';
    dismiss.title = 'Later (installs when you quit)';
    dismiss.setAttribute('aria-label', 'Dismiss update prompt');
    dismiss.style.cssText = 'background:none;color:#fff;border:0;padding:4px 6px;cursor:pointer;';
    dismiss.addEventListener('click', () => box.remove());

    box.append(restart, dismiss);
    document.body.appendChild(box);
  }

  api.onUpdateStatus((status) => {
    if (status && status.phase === 'downloaded') show(status.version);
  });
})();
