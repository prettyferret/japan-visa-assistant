import React from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import { settings as dateSettings } from "@gravity-ui/date-utils";
import "@gravity-ui/uikit/styles/styles.css";
import "./styles.css";
const root = document.getElementById("root");
if (!root) throw new Error("Root element is missing");
const appRoot = createRoot(root);
async function start() {
  let dateLocale: "ru" | "en" = "ru";
  try {
    await dateSettings.loadLocale("ru");
    dateSettings.setLocale("ru");
  } catch {
    dateLocale = "en";
    // Locale resources contain no user data; the form remains usable in fallback locale.
    console.warn("Локаль календаря не загрузилась; используется резервная локаль.");
  }
  appRoot.render(<App dateLocale={dateLocale} />);
}
void start();
