import { bindings, defineConfig } from "cf/config";
import * as entrypoint from "./src/index.ts" with { type: "cf-worker" };

export default defineConfig({
	accountId: "c9b6cb64f7a877f0526e0fed69f6f0a9",
	worker: {
		name: "google-sheets-connector",
		compatibilityDate: "2026-10-06",
		compatibilityFlags: ["nodejs_compat"],
		entrypoint,
		assets: {
			runWorkerFirst: ["/api/*", "/health"],
		},
		observability: {
			enabled: true,
		},
		env: {
			EMAIL_USER: bindings.secret(),
			EMAIL_PASS: bindings.secret(),
			SPREADSHEET_ID: bindings.secret(),
			GOOGLE_CREDENTIALS_JSON: bindings.secret(),
		},
	},
});
