const fs = require('node:fs');
const path = require('node:path');
const { defineConfig, devices } = require('@playwright/test');

function readEnvFileValue(name) {
  try {
    const envPath = path.join(__dirname, '.env');
    const line = fs.readFileSync(envPath, 'utf8')
      .split(/\r?\n/)
      .find((item) => item.startsWith(`${name}=`));
    if (!line) return '';
    return line.slice(name.length + 1).trim().replace(/^['"]|['"]$/g, '');
  } catch {
    return '';
  }
}

const explicitBaseURL = process.env.PLAYWRIGHT_BASE_URL || process.env.NGROK_URL || '';
let explicitBaseIsLocal = false;
try {
  explicitBaseIsLocal = ['localhost', '127.0.0.1'].includes(new URL(explicitBaseURL).hostname);
} catch {
  // An empty or invalid explicit URL is handled by the selected base URL.
}
const runQaApiTests = process.env.PLAYWRIGHT_RUN_QA_API === '1';
const runQaE2eTests = process.env.PLAYWRIGHT_RUN_QA_E2E === '1';
const runQaTests = runQaApiTests || runQaE2eTests;
// QA runs are local-only and deliberately do not consult the application's .env.
const configuredReturnUrl = runQaTests
  ? ''
  : process.env.VNPAY_RETURN_URL || readEnvFileValue('VNPAY_RETURN_URL');
let configuredNgrokOrigin = '';
try {
  const returnUrl = new URL(configuredReturnUrl);
  if (returnUrl.hostname.endsWith('.ngrok-free.dev') || returnUrl.hostname.endsWith('.ngrok-free.app')) {
    configuredNgrokOrigin = returnUrl.origin;
  }
} catch {
  // .env mẫu hoặc URL chưa cấu hình: dùng PHP server local bên dưới.
}

const baseURL = (
  runQaTests
    ? (process.env.PLAYWRIGHT_BASE_URL || 'http://127.0.0.1:8000')
    : (explicitBaseURL || configuredNgrokOrigin || 'http://127.0.0.1:8000')
).replace(/\/$/, '');
const localServerPort = process.env.PLAYWRIGHT_SERVER_PORT || '8000';
const usingRemoteUrl = runQaTests
  ? false
  : explicitBaseURL
    ? !explicitBaseIsLocal
    : Boolean(configuredNgrokOrigin);

if (runQaTests) {
  const localHost = new URL(baseURL).hostname;
  if (!['localhost', '127.0.0.1'].includes(localHost)) {
    throw new Error('QA tests are restricted to a local server; remote targets are blocked.');
  }
  if (process.env.QA_ALLOW_DB_MUTATION !== '1') {
    throw new Error('Set QA_ALLOW_DB_MUTATION=1 to explicitly enable QA tests.');
  }
  if (!/^[A-Za-z0-9_]+_qa$/i.test(process.env.DB_NAME || '')) {
    throw new Error('QA tests require DB_NAME to end in _qa.');
  }
}

if (runQaE2eTests) {
  if (process.env.DB_NAME !== 'vuonphotest_qa') {
    throw new Error('Full QA E2E tests require DB_NAME=vuonphotest_qa.');
  }
  if (!['localhost', '127.0.0.1'].includes((process.env.DB_HOST || '').toLowerCase())) {
    throw new Error('Full QA E2E tests require an explicitly local DB_HOST.');
  }
  if (process.env.QA_BASELINE_CONFIRM !== 'vuonphotest_qa') {
    throw new Error('Set QA_BASELINE_CONFIRM=vuonphotest_qa to confirm the reset target.');
  }
  for (const name of ['QA_CUSTOMER_USER', 'QA_CUSTOMER_PASSWORD', 'QA_ADMIN_USER', 'QA_ADMIN_PASSWORD']) {
    if (!process.env[name]) {
      throw new Error(`Set ${name} to run full QA E2E tests.`);
    }
  }
}

const htmlReporter = ['html', {
  outputFolder: process.env.PLAYWRIGHT_HTML_OUTPUT_DIR || 'playwright-report',
  open: 'never',
}];
const reporters = process.env.PLAYWRIGHT_MERGE_REPORTS === '1'
  ? [htmlReporter]
  : [
    htmlReporter,
    ['list'],
    ...(process.env.PLAYWRIGHT_BLOB_OUTPUT_DIR
      ? [['blob', { outputDir: process.env.PLAYWRIGHT_BLOB_OUTPUT_DIR }]]
      : []),
  ];

module.exports = defineConfig({
  testDir: './tests',
  timeout: 30_000,
  expect: { timeout: 7_000 },
  fullyParallel: false,
  workers: runQaE2eTests ? 1 : undefined,

  outputDir: process.env.PLAYWRIGHT_OUTPUT_DIR || 'test-results',
  reporter: reporters,
  use: {
    baseURL,
    launchOptions: { slowMo: 300 },
    extraHTTPHeaders: usingRemoteUrl ? { 'ngrok-skip-browser-warning': '1' } : {},
    trace: runQaE2eTests ? 'off' : 'retain-on-failure',
    screenshot: 'only-on-failure',
    video: 'on',
    actionTimeout: 10_000,
    navigationTimeout: 20_000,
  },
  projects: [
    {
      name: 'Desktop Chrome',
      use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } },
    },
    {
      name: 'Mobile Safari',
      use: { ...devices['iPhone 13'] },
    },
  ],
  // Khi đã chọn ngrok, dùng website đang chạy; không khởi động thêm server local.
  ...(!usingRemoteUrl ? {
    webServer: {
      command: `php -S 127.0.0.1:${localServerPort} -t public server/router.php`,
      url: `http://127.0.0.1:${localServerPort}`,
      reuseExistingServer: runQaE2eTests ? false : !process.env.CI,
      timeout: 15_000,
    },
  } : {}),
});
