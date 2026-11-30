import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App";
import "./style.css";
import "./theme.css";
import { refreshAtStartup } from "./lib/site-updates";

async function start() {
  if (import.meta.env.PROD && await refreshAtStartup()) return;
  ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
}
void start();
