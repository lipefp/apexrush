// Single entry point. Independent boot diagnostics run before this module.
try { await import("./game.js"); } catch (error) {
  window.__apxFail?.("Falha ao inicializar Apex Rush",error?.stack || String(error));
  console.error(error);
}
