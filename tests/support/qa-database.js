const { execFileSync } = require('node:child_process');
const path = require('node:path');

const QA_DATABASE_NAME = 'vuonphotest_qa';
const projectRoot = path.resolve(__dirname, '..', '..');

function isQaApiEnabled() {
  return process.env.PLAYWRIGHT_RUN_QA_API === '1' || process.env.PLAYWRIGHT_RUN_QA_E2E === '1';
}

function isQaE2eEnabled() {
  return process.env.PLAYWRIGHT_RUN_QA_E2E === '1';
}

function assertQaMutationConfig() {
  if (!isQaE2eEnabled()) {
    throw new Error('Refusing DB mutation outside PLAYWRIGHT_RUN_QA_E2E=1 mode.');
  }
  if (
    process.env.DB_NAME !== QA_DATABASE_NAME
    || process.env.QA_BASELINE_CONFIRM !== QA_DATABASE_NAME
    || process.env.QA_ALLOW_DB_MUTATION !== '1'
  ) {
    throw new Error(`Refusing to touch database other than confirmed ${QA_DATABASE_NAME} QA clone.`);
  }
}

function resetQaDatabase() {
  assertQaMutationConfig();

  return execFileSync(
    'php',
    [path.join(projectRoot, 'server', 'scripts', 'reset-test-db.php'), '--reset'],
    {
      cwd: projectRoot,
      env: process.env,
      encoding: 'utf8',
      timeout: 60_000,
      stdio: ['ignore', 'pipe', 'pipe'],
    },
  );
}

/**
 * Thực thi truy vấn đọc/ghi kiểm chứng trực tiếp trên DB QA (_qa) thông qua PHP PDO
 * của chính dự án, không cần cài thêm package npm mysql2.
 */
function queryQaDb(sql, params = {}) {
  const dbName = process.env.DB_NAME || '';
  if (!/^[A-Za-z0-9_]+_qa$/i.test(dbName)) {
    throw new Error('queryQaDb requires DB_NAME ending in _qa.');
  }

  const phpCode = `
    $payload = json_decode(stream_get_contents(STDIN), true);
    $pdo = (require 'server/src/config/database.php')();
    $currentDb = (string) $pdo->query('SELECT DATABASE()')->fetchColumn();
    if (!preg_match('/_qa$/i', $currentDb)) {
        fwrite(STDERR, "Connected DB is not _qa: " . $currentDb);
        exit(3);
    }
    $stmt = $pdo->prepare($payload['sql']);
    $stmt->execute($payload['params'] ?? []);
    if ($stmt->columnCount() > 0) {
        echo json_encode($stmt->fetchAll(PDO::FETCH_ASSOC), JSON_UNESCAPED_UNICODE);
    } else {
        echo json_encode(['rowCount' => $stmt->rowCount()]);
    }
  `;

  const output = execFileSync('php', ['-r', phpCode], {
    cwd: projectRoot,
    env: process.env,
    input: JSON.stringify({ sql, params }),
    encoding: 'utf8',
    timeout: 15_000,
    stdio: ['pipe', 'pipe', 'pipe'],
  });

  return JSON.parse(output || '[]');
}

module.exports = {
  QA_DATABASE_NAME,
  isQaApiEnabled,
  isQaE2eEnabled,
  resetQaDatabase,
  queryQaDb,
};
