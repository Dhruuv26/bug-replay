import { init, sendTo } from "@bug-replay/recorder";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import "./style.css";

// the dashboard's demo link tags this tab, so visitors see only their own errors
const demo = new URLSearchParams(location.search).get("demo");
if (demo) {
  sessionStorage.setItem("demo", demo);
  history.replaceState(null, "", location.pathname);
}
const send = sendTo(import.meta.env.VITE_API_URL, import.meta.env.VITE_PROJECT_KEY,
  sessionStorage.getItem("demo"));
init({
  keepShape: true, // demo only
  onReport(report) {
    Object.assign(window, { lastReport: report });
    void send(report);
  },
});
createRoot(document.getElementById("root")!).render(<App />);
