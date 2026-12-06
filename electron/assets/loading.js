(function () {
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
})();
