import React from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import "./index.css";

// React StrictMode intentionally double-invokes some lifecycle paths in
// development, which helps catch cleanup issues in the globe and fetch hooks.
createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
