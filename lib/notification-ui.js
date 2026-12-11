export const NOTIFICATION_CSS = `
.quickNav #notificationToggle{color:#92efe0;border-color:#377967}
.layout.mapFocus{grid-template-columns:minmax(0,1fr)}
.layout>.side[hidden]{display:none!important}
html.notificationDialogOpen,html.notificationDialogOpen body{overflow:hidden}
.notificationDialog{position:fixed;inset:0;margin:auto;padding:0;width:calc(100vw - 24px);max-width:480px;max-height:calc(100dvh - 24px);border:1px solid #345269;border-radius:18px;background:#10202e;color:#e6eef5;box-shadow:0 24px 80px #0009;overflow:hidden}
.notificationDialog:not([open]){display:none}
.notificationDialog[open]{display:flex;flex-direction:column}
.notificationDialog::backdrop{background:#020b15b8}
.notificationHead{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:12px 16px;border-bottom:1px solid #294252;flex-shrink:0}
.notificationHead h2{font-size:1rem;margin:0}
.notificationClose{min-width:44px;min-height:44px;padding:8px;border:1px solid #345269;border-radius:10px;background:#192f40;color:inherit;font-size:.875rem}
.notificationBody{padding:16px;min-height:0;overflow-y:auto;overscroll-behavior:contain}
.notificationBody> :first-child{margin-top:0}
.notificationOptions{margin-top:12px;border:1px solid #345269;border-radius:12px;overflow:hidden}
.notificationOptions>summary{display:flex;align-items:center;justify-content:space-between;gap:8px;min-height:48px;padding:10px 12px;cursor:pointer;font-size:.875rem;font-weight:700;list-style:none}
.notificationOptions>summary::-webkit-details-marker{display:none}
.notificationOptions>summary::after{content:'＋';font-size:1rem;flex-shrink:0}
.notificationOptions[open]>summary::after{content:'−'}
.notificationOptions[open]>summary{border-bottom:1px solid #345269}
.notificationOptions>.alertSettings,.notificationHelp{padding:8px 12px}
.notificationCard .alertSettings label{flex-wrap:nowrap;align-items:flex-start}
.notificationCard input[type=checkbox]{margin-top:3px}
.notificationActions{display:flex;flex-wrap:wrap;gap:8px;margin-top:12px}
.notificationActions>.alertTest{flex:1 1 140px}
.notificationDialog :focus-visible{outline:2px solid #92efe0;outline-offset:2px}
`;

// Opening this view only changes presentation; subscription actions keep their own handlers.
export function mountNotificationDialog(doc, win) {
  const dialog = doc.getElementById('notificationCard');
  const toggle = doc.getElementById('notificationToggle');
  const closeButton = doc.getElementById('notificationClose');
  if (!dialog || !toggle || !closeButton) return;
  let returnFocus = toggle;
  let backdropPointer = false;
  function open() {
    if (dialog.open) return;
    returnFocus = doc.activeElement;
    dialog.showModal();
    toggle.setAttribute('aria-expanded', 'true');
    doc.documentElement.classList.add('notificationDialogOpen');
    closeButton.focus({preventScroll: true});
  }
  function close() {
    if (dialog.open) dialog.close();
  }
  function outside(event) {
    const box = dialog.getBoundingClientRect();
    return event.target === dialog && (event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom);
  }
  toggle.addEventListener('click', open);
  let lastDialogCloseAt = 0;
  const handleCloseButton = event => {
    if (event) { event.preventDefault(); event.stopPropagation(); }
    const now = Date.now();
    if (now - lastDialogCloseAt < 300) return;
    lastDialogCloseAt = now;
    close();
  };
  closeButton.addEventListener('pointerdown', event => event.stopPropagation());
  closeButton.addEventListener('pointerup', handleCloseButton);
  closeButton.addEventListener('click', handleCloseButton);
  dialog.addEventListener('keydown', event => {
    if (event.key !== 'Tab') return;
    const controls = Array.from(dialog.querySelectorAll('button, input, select, textarea, summary, a[href], [tabindex]'))
      .filter(node => !node.disabled && node.tabIndex >= 0 && node.getClientRects().length);
    const first = controls[0], last = controls[controls.length - 1];
    if (!first) return;
    if (event.shiftKey && (doc.activeElement === first || !dialog.contains(doc.activeElement))) {
      event.preventDefault();last.focus();
    } else if (!event.shiftKey && (doc.activeElement === last || !dialog.contains(doc.activeElement))) {
      event.preventDefault();first.focus();
    }
  });
  dialog.addEventListener('pointerdown', event => { backdropPointer = outside(event); });
  dialog.addEventListener('click', event => {
    if (backdropPointer && outside(event)) close();
    backdropPointer = false;
  });
  dialog.addEventListener('close', () => {
    toggle.setAttribute('aria-expanded', 'false');
    doc.documentElement.classList.remove('notificationDialogOpen');
    if (win.location.hash === '#notificationCard') {
      win.history.replaceState(win.history.state, '', win.location.pathname + win.location.search);
    }
    const focusTarget = returnFocus && returnFocus !== doc.body && returnFocus.isConnected ? returnFocus : toggle;
    focusTarget.focus({preventScroll: true});
  });
  function followLink() {
    if (win.location.hash === '#notificationCard') open();
  }
  win.addEventListener('hashchange', followLink);
  followLink();
}
