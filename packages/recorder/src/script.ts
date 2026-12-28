import { init, sendTo } from "./index";

const tag = document.currentScript as HTMLScriptElement | null;
const { key, api } = tag?.dataset ?? {};
if (key && api) init({ onReport: sendTo(api, key) });
else console.warn("[bug-replay] add data-key and data-api to the script tag");
