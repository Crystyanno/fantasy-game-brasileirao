"use client";

import { useEffect } from "react";

/** Liga o aviso de falta de internet (public/sw.js). Não mostra nada. */
export function OfflineNotice() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
    navigator.serviceWorker.register("/sw.js", { updateViaCache: "none" }).catch(() => {
      // Sem o aviso, o site continua funcionando normalmente.
    });
  }, []);
  return null;
}
