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

  let lastPassthroughState = null;

  function setPassthrough(ignore) {
    const next = Boolean(ignore);
    if (lastPassthroughState === next) return;
    lastPassthroughState = next;
    window.qrRestoreFloater?.setMousePassthrough?.(next);
  }

  function isPointInsideButton(clientX, clientY) {
    const rect = btn.getBoundingClientRect();
    return (
      clientX >= rect.left &&
      clientX <= rect.right &&
      clientY >= rect.top &&
      clientY <= rect.bottom
    );
  }

  function syncPassthroughFromViewport() {
    if (activePointerId !== null) {
      setPassthrough(false);
      return;
    }
    const rect = btn.getBoundingClientRect();
    if (window.innerWidth > rect.width + 1 || window.innerHeight > rect.height + 1) {
      setPassthrough(true);
    } else {
      setPassthrough(false);
    }
  }

  window.addEventListener("mousemove", (event) => {
    if (activePointerId !== null) {
      setPassthrough(false);
      return;
    }
    setPassthrough(!isPointInsideButton(event.clientX, event.clientY));
  });

  btn.addEventListener("pointerenter", () => {
    setPassthrough(false);
  });

  btn.addEventListener("pointerleave", (event) => {
    if (activePointerId !== null) return;
    if (!isPointInsideButton(event.clientX, event.clientY)) {
      syncPassthroughFromViewport();
    }
  });

  window.addEventListener("blur", () => {
    if (activePointerId === null) {
      syncPassthroughFromViewport();
    }
  });

  window.addEventListener("resize", syncPassthroughFromViewport);
  syncPassthroughFromViewport();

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
    setPassthrough(false);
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
    if (!isPointInsideButton(event.clientX, event.clientY)) {
      syncPassthroughFromViewport();
    }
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
