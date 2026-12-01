// EMBERWILD — Keyboard & mouse input controller with world-space aim projection.

export function createInput(canvas, callbacks) {
  const input = {
    keys: Object.create(null),
    mouseX: 640, mouseY: 360,
    worldX: 1420, worldY: 1020,
    mouseDown: false,
  };

  window.addEventListener('keydown', (e) => {
    const k = e.key.toLowerCase();
    input.keys[k] = true;
    if (k >= '1' && k <= '6') callbacks.onSlot(Number(k) - 1);
    else if (k === 'c' || k === 'tab') { e.preventDefault(); callbacks.onToggleCraft(); }
    else if (k === 'e') callbacks.onInteract();
    else if (k === ' ') { e.preventDefault(); callbacks.onPrimary(); }
    else if (k === 'r') callbacks.onRestart();
  });

  window.addEventListener('keyup', (e) => {
    input.keys[e.key.toLowerCase()] = false;
  });

  canvas.addEventListener('mousemove', (e) => {
    const rect = canvas.getBoundingClientRect();
    input.mouseX = ((e.clientX - rect.left) / rect.width) * canvas.width;
    input.mouseY = ((e.clientY - rect.top) / rect.height) * canvas.height;
  });

  canvas.addEventListener('mousedown', (e) => {
    if (e.button === 0) {
      input.mouseDown = true;
      callbacks.onClick(input.mouseX, input.mouseY);
    } else if (e.button === 2) {
      callbacks.onInteract();
    }
  });
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  window.addEventListener('mouseup', () => { input.mouseDown = false; });

  return input;
}
