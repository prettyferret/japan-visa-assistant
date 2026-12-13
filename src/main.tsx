import React, {lazy, Suspense} from "react";
import {readPublishedAiConfig} from "./ai-config";
import { createRoot } from "react-dom/client";
import App from "./App";
import { settings as dateSettings } from "@gravity-ui/date-utils";
import "@gravity-ui/uikit/styles/styles.css";
import "./styles.css";
const root = document.getElementById("root");
if (!root) throw new Error("Root element is missing");
const appRoot = createRoot(root);
const Admin = lazy(() => import("./AiAdmin"));
let showingAdmin: boolean | undefined;
let routeVersion = 0;
async function renderRoute() {
  const admin = location.hash === "#/admin";
  if (showingAdmin === admin) return;
  showingAdmin = admin;
  const version = ++routeVersion;
  if (admin) {
    appRoot.render(<App admin={<Suspense fallback={<p role="status">Открываем настройки…</p>}><Admin /></Suspense>} />);
    return;
  }
  const [dateLocale, config] = await Promise.all([loadLocale(), readPublishedAiConfig()]);
  if (version === routeVersion) appRoot.render(<App dateLocale={dateLocale} config={config} />);
}
async function loadLocale() {
  let dateLocale: "ru" | "en" = "ru";
  try {
    await dateSettings.loadLocale("ru");
    dateSettings.setLocale("ru");
  } catch {
    dateLocale = "en";
    // Locale resources contain no user data; the form remains usable in fallback locale.
    console.warn("Локаль календаря не загрузилась; используется резервная локаль.");
  }
  return dateLocale;
}
window.addEventListener("hashchange", renderRoute);
void renderRoute();
