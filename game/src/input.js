// Keyboard + mouse input. The returned object is polled every frame; restart
// and clicks are one-shot, consumed with consumeRestart()/consumeClick().

export function createInput(canvas) {
  const input = {
    up: false, down: false, left: false, right: false,
    handbrake: false, paused: false, restart: false,
    _click: null,
    consumeRestart() {
      const v = input.restart;
      input.restart = false;
      return v;
    },
    consumeClick() {
      const c = input._click;
      input._click = null;
      return c;
    },
  };

  const keys = new Set();
  function sync() {
    input.up = keys.has('ArrowUp') || keys.has('KeyW');
    input.down = keys.has('ArrowDown') || keys.has('KeyS');
    input.left = keys.has('ArrowLeft') || keys.has('KeyA');
    input.right = keys.has('ArrowRight') || keys.has('KeyD');
    input.handbrake = keys.has('Space');
  }

  window.addEventListener('keydown', (e) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
      e.preventDefault();
    }
    if (e.code === 'KeyR') input.restart = true;
    if (e.code === 'KeyP') input.paused = !input.paused;
    if (e.code === 'Space' || e.code === 'Enter') input._confirm = true;
    keys.add(e.code);
    sync();
  });
  window.addEventListener('keyup', (e) => {
    keys.delete(e.code);
    sync();
  });
  window.addEventListener('blur', () => {
    keys.clear();
    sync();
  });

  canvas.addEventListener('pointerdown', (e) => {
    const rect = canvas.getBoundingClientRect();
    input._click = {
      x: ((e.clientX - rect.left) / rect.width) * 1280,
      y: ((e.clientY - rect.top) / rect.height) * 720,
    };
    input._confirm = true;
  });

  return input;
}
