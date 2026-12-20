import { mountClaireWidget } from "./ui.js";

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", mountClaireWidget);
} else {
  mountClaireWidget();
}
