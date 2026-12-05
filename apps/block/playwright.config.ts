import { defineConfig, devices } from '@playwright/test';

// A6 block tests against WordPress Playground (PHP in WebAssembly, latest WordPress, SQLite): no Docker, no MySQL.
// build/block is mounted where the plugin keeps it; a test-only mu-plugin registers it (tests/playground/blueprint.json).
const PORT = Number(process.env.FLAREO_WP_PORT || 9411);
const repo = new URL('../..', import.meta.url).pathname.replace(/\/$/, '');

export default defineConfig({
	testDir: 'tests',
	timeout: 120_000,
	expect: { timeout: 15_000 },
	fullyParallel: false,
	workers: 1,
	reporter: [['list']],
	use: { baseURL: `http://127.0.0.1:${PORT}`, trace: 'retain-on-failure', viewport: { width: 1400, height: 900 } },
	projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'], viewport: { width: 1400, height: 900 } } }],
	webServer: {
		command: `npx wp-playground-cli server --port=${PORT} --login --mount=${repo}/build/block:/wordpress/wp-content/plugins/flareo/build/block --blueprint=${repo}/apps/block/tests/playground/blueprint.json`,
		url: `http://127.0.0.1:${PORT}/wp-content/plugins/flareo/build/block/block.json`,
		timeout: 300_000,
		reuseExistingServer: !process.env.CI,
	},
});
