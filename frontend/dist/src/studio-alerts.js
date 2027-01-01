// Offline, SweetAlert-inspired native dialogs. No third-party scripts required.
export function studioAlert({
  title = 'SUSI Studio',
  text = '',
  kind = 'info',
  confirmText = 'OK',
  cancelText = '',
  input = false,
} = {}) {
  return new Promise((resolve) => {
    const dialog = document.createElement('dialog');
    dialog.className = 'studio-alert';
    const form = document.createElement('form');
    form.method = 'dialog';
    const mark = document.createElement('div');
    mark.className = 'alert-mark ' + kind;
    mark.textContent = {success: '✓', warning: '!', error: '×', info: 'i'}[kind] || 'i';
    const h = document.createElement('h2');
    h.textContent = title;
    const p = document.createElement('p');
    p.textContent = text;
    form.append(mark, h, p);
    let field;
    if (input) {
      field = document.createElement('input');
      field.type = 'text';
      field.placeholder = 'Enter name';
      field.required = true;
      field.maxLength = 180;
      field.setAttribute('aria-label', title);
      form.append(field);
    }
    const actions = document.createElement('div');
    actions.className = 'alert-actions';
    if (cancelText) {
      const cancel = document.createElement('button');
      cancel.type = 'button';
      cancel.className = 'btn';
      cancel.textContent = cancelText;
      cancel.onclick = () => dialog.close('cancel');
      actions.append(cancel);
    }
    const ok = document.createElement('button');
    ok.className = 'btn primary' + (kind === 'warning' ? ' alert-danger' : '');
    ok.value = 'ok';
    ok.textContent = confirmText;
    actions.append(ok);
    form.append(actions);
    dialog.append(form);
    document.body.append(dialog);
    dialog.setAttribute('aria-label', title);
    dialog.addEventListener(
      'close',
      () => {
        const confirmed = dialog.returnValue === 'ok';
        const value = field?.value.trim();
        dialog.remove();
        resolve({confirmed, value});
      },
      {once: true},
    );
    dialog.showModal();
    (field || actions.firstElementChild || ok).focus();
  });
}
export async function confirmAction(text) {
  return (
    await studioAlert({
      title: 'Please confirm',
      text,
      kind: 'warning',
      confirmText: 'Continue',
      cancelText: 'Cancel',
    })
  ).confirmed;
}
export async function askName(text) {
  const r = await studioAlert({
    title: text,
    text: 'Enter a name for this booking only.',
    input: true,
    confirmText: 'Add',
    cancelText: 'Cancel',
  });
  return r.confirmed ? r.value : null;
}
