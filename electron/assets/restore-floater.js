(() => {
  const btn = document.getElementById("restore-floater-btn");
  if (!btn) return;

  const DRAG_THRESHOLD_PX = 5;
  let activePointerId = null;
  let startScreenX = 0;
  let startScreenY = 0;
  let hasDragged = false;
  let lastMoveDx = 0;
  let lastMoveDy = 0;

  function triggerRestore() {
    if (window.qrRestoreFloater && typeof window.qrRestoreFloater.restoreWindow === "function") {
      void window.qrRestoreFloater.restoreWindow().catch(() => {});
    }
  }

  function resetDragState() {
    activePointerId = null;
    hasDragged = false;
    lastMoveDx = 0;
    lastMoveDy = 0;
    btn.setAttribute("data-dragging", "false");
  }

  btn.addEventListener("pointerdown", (event) => {
    if (event.button !== 0) return;
    activePointerId = event.pointerId;
    startScreenX = event.screenX;
    startScreenY = event.screenY;
    hasDragged = false;
    lastMoveDx = 0;
    lastMoveDy = 0;
    try {
      btn.setPointerCapture(event.pointerId);
    } catch {}
    window.qrRestoreFloater?.startDrag?.();
  });

  btn.addEventListener("pointermove", (event) => {
    if (activePointerId === null || event.pointerId !== activePointerId) return;
    const dx = Math.round(event.screenX - startScreenX);
    const dy = Math.round(event.screenY - startScreenY);
    if (!hasDragged && Math.hypot(dx, dy) < DRAG_THRESHOLD_PX) {
      return;
    }
    if (!hasDragged) {
      hasDragged = true;
      btn.setAttribute("data-dragging", "true");
    }
    if (dx === lastMoveDx && dy === lastMoveDy) return;
    lastMoveDx = dx;
    lastMoveDy = dy;
    window.qrRestoreFloater?.moveDrag?.(dx, dy);
  });

  function finishPointerInteraction(event, shouldCheckClick) {
    if (activePointerId === null || event.pointerId !== activePointerId) return;
    const wasDragged = hasDragged;
    try {
      if (btn.hasPointerCapture(event.pointerId)) {
        btn.releasePointerCapture(event.pointerId);
      }
    } catch {}
    window.qrRestoreFloater?.endDrag?.();
    resetDragState();
    if (shouldCheckClick && !wasDragged) {
      triggerRestore();
    }
  }

  btn.addEventListener("pointerup", (event) => {
    finishPointerInteraction(event, true);
  });

  btn.addEventListener("pointercancel", (event) => {
    finishPointerInteraction(event, false);
  });

  // Keyboard accessibility (Enter / Space produce click with detail === 0)
  btn.addEventListener("click", (event) => {
    if (event.detail === 0) {
      triggerRestore();
    }
  });
})();
