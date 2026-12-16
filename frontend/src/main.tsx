import { createRoot } from "react-dom/client";
import "./index.css";
import App from "./App.tsx";
import "maplibre-gl/dist/maplibre-gl.css";

// Register minimal Service Worker when running on HTTPS / localhost for PWA installability
if (
  "serviceWorker" in navigator &&
  (window.location.protocol === "https:" || window.location.hostname === "localhost")
) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("/sw.js").catch(() => {
      // Ignore registration failures on self-signed / non-secure origins
    });
  });
}

createRoot(document.getElementById("root")!).render(<App />);
