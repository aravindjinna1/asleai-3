(function () {
  var params = new URLSearchParams(window.location.search || "");
  var reasonEl = document.getElementById("error-reason");
  var retryBtn = document.getElementById("retry-btn");
  var reason = params.get("reason");
  if (reasonEl && reason) {
    reasonEl.textContent = reason;
  }

  function triggerRetry() {
    if (!retryBtn || retryBtn.disabled) return;
    retryBtn.disabled = true;
    retryBtn.textContent = "Reconnecting...";
    if (window.aiBridgeDesktop && typeof window.aiBridgeDesktop.retryRemoteLoad === "function") {
      window.aiBridgeDesktop.retryRemoteLoad().catch(function () {
        retryBtn.disabled = false;
        retryBtn.textContent = "Retry Connection";
      });
    } else {
      window.location.reload();
    }
  }

  if (retryBtn) {
    retryBtn.addEventListener("click", triggerRetry);
  }

  var closeBtn = document.getElementById("window-close-btn");
  if (closeBtn) {
    closeBtn.addEventListener("click", function () {
      if (window.aiBridgeDesktop && typeof window.aiBridgeDesktop.closeWindow === "function") {
        window.aiBridgeDesktop.closeWindow().catch(function () {});
      } else {
        window.close();
      }
    });
  }

  window.addEventListener("online", function () {
    triggerRetry();
  });
})();
