import { WebWorkerMLCEngineHandler } from "@mlc-ai/web-llm";
import { installCacheOnlyModelAccess } from "./cache-only-model";
if (self.name === "visa-cache-only") installCacheOnlyModelAccess();
const handler = new WebWorkerMLCEngineHandler();
self.onmessage = (message) => handler.onmessage(message);
