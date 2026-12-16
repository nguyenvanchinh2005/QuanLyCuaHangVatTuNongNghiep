<?php
declare(strict_types=1);

const QA_DATABASE_NAME = 'vuonphotest_qa';
const QA_BASELINE_META_TABLE = '__pw_baseline_meta';
const QA_BASELINE_TABLES_TABLE = '__pw_baseline_tables';
const QA_BASELINE_PREFIX = '__pw_base_';

if (PHP_SAPI !== 'cli') {
    fwrite(STDERR, "This script can only run from the PHP CLI.\n");
    exit(1);
}

$command = $argv[1] ?? '';
if (!in_array($command, ['--initialize', '--reset', '--verify'], true)) {
    fwrite(STDERR, "Usage: php server/scripts/reset-test-db.php --initialize|--reset|--verify\n");
    exit(2);
}

$databaseName = getenv('DB_NAME');
$databaseHost = getenv('DB_HOST');
$confirmation = getenv('QA_BASELINE_CONFIRM');

if ($databaseName !== QA_DATABASE_NAME) {
    fwrite(STDERR, 'DB_NAME must be exactly ' . QA_DATABASE_NAME . ".\n");
    exit(2);
}
if ($databaseHost === false || !in_array(strtolower($databaseHost), ['localhost', '127.0.0.1'], true)) {
    fwrite(STDERR, "DB_HOST must explicitly be localhost or 127.0.0.1.\n");
    exit(2);
}
if (getenv('QA_ALLOW_DB_MUTATION') !== '1') {
    fwrite(STDERR, "Set QA_ALLOW_DB_MUTATION=1 to enable QA database resets.\n");
    exit(2);
}
if ($confirmation !== QA_DATABASE_NAME) {
    fwrite(STDERR, 'Set QA_BASELINE_CONFIRM to exactly ' . QA_DATABASE_NAME . ".\n");
    exit(2);
}

$createConnection = require __DIR__ . '/../src/config/database.php';
$database = $createConnection();
$connectedDatabase = $database->query('SELECT DATABASE()')->fetchColumn();
if ($connectedDatabase !== QA_DATABASE_NAME) {
    throw new RuntimeException('Connected database does not match the exact QA database name.');
}

$quoteIdentifier = static fn (string $identifier): string =>
    '`' . str_replace('`', '``', $identifier) . '`';

$getBaseTables = static function (PDO $pdo): array {
    $tables = $pdo->query(
        "SELECT TABLE_NAME
         FROM information_schema.TABLES
         WHERE TABLE_SCHEMA = DATABASE() AND TABLE_TYPE = 'BASE TABLE'
         ORDER BY TABLE_NAME"
    )->fetchAll(PDO::FETCH_COLUMN);

    return array_values(array_filter(
        array_map('strval', $tables),
        static fn (string $table): bool =>
            !str_starts_with($table, QA_BASELINE_PREFIX)
            && $table !== QA_BASELINE_META_TABLE
            && $table !== QA_BASELINE_TABLES_TABLE
    ));
};

$getColumns = static function (PDO $pdo, string $table): array {
    $statement = $pdo->prepare(
        'SELECT COLUMN_NAME, COLUMN_KEY, EXTRA
         FROM information_schema.COLUMNS
         WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = :table
         ORDER BY ORDINAL_POSITION'
    );
    $statement->execute(['table' => $table]);

    return array_values(array_filter(
        $statement->fetchAll(PDO::FETCH_ASSOC),
        static fn (array $column): bool =>
            preg_match('/\b(?:VIRTUAL|STORED) GENERATED\b/i', (string) $column['EXTRA']) !== 1
    ));
};

$upsertSnapshot = static function (PDO $pdo, string $table) use ($quoteIdentifier, $getColumns): void {
    $columns = $getColumns($pdo, $table);
    if ($columns === []) {
        throw new RuntimeException("Table {$table} has no insertable columns.");
    }

    $names = array_map(
        static fn (array $column): string => $quoteIdentifier((string) $column['COLUMN_NAME']),
        $columns
    );
    $updates = array_values(array_filter(
        $columns,
        static fn (array $column): bool => $column['COLUMN_KEY'] !== 'PRI'
    ));
    if ($updates === []) {
        $updates = [$columns[0]];
    }

    $updateClause = implode(', ', array_map(
        static fn (array $column): string => $quoteIdentifier((string) $column['COLUMN_NAME'])
            . ' = VALUES(' . $quoteIdentifier((string) $column['COLUMN_NAME']) . ')',
        $updates
    ));

    $snapshot = QA_BASELINE_PREFIX . $table;
    $sql = sprintf(
        'INSERT INTO %s (%s) SELECT %s FROM %s WHERE 1 = 1 ON DUPLICATE KEY UPDATE %s',
        $quoteIdentifier($table),
        implode(', ', $names),
        implode(', ', $names),
        $quoteIdentifier($snapshot),
        $updateClause
    );
    $pdo->exec($sql);
};

if ($command === '--initialize') {
    $tables = $getBaseTables($database);
    $requiredTables = ['cthoadon', 'ctpnhap', 'hoadon', 'pnhap', 'sanpham', 'taikhoan', 'tonkho'];
    $missingTables = array_values(array_diff($requiredTables, $tables));
    if ($missingTables !== []) {
        throw new RuntimeException('QA baseline is missing required tables: ' . implode(', ', $missingTables));
    }

    $allTables = $database->query(
        "SELECT TABLE_NAME
         FROM information_schema.TABLES
         WHERE TABLE_SCHEMA = DATABASE() AND TABLE_TYPE = 'BASE TABLE'"
    )->fetchAll(PDO::FETCH_COLUMN);
    $reservedTables = array_values(array_filter(
        array_map('strval', $allTables),
        static fn (string $table): bool =>
            str_starts_with($table, QA_BASELINE_PREFIX)
            || in_array($table, [QA_BASELINE_META_TABLE, QA_BASELINE_TABLES_TABLE], true)
    ));
    if ($reservedTables !== []) {
        throw new RuntimeException(
            'Baseline metadata already exists or is incomplete; inspect only the reserved __pw_* tables before reinitializing.'
        );
    }

    $database->exec(
        'CREATE TABLE ' . $quoteIdentifier(QA_BASELINE_META_TABLE) . ' (
            meta_key VARCHAR(64) NOT NULL PRIMARY KEY,
            meta_value VARCHAR(255) NOT NULL
        ) ENGINE=InnoDB'
    );
    $database->exec(
        'CREATE TABLE ' . $quoteIdentifier(QA_BASELINE_TABLES_TABLE) . ' (
            table_name VARCHAR(64) NOT NULL PRIMARY KEY,
            next_auto_increment BIGINT UNSIGNED NULL
        ) ENGINE=InnoDB'
    );
    $metaInsert = $database->prepare(
        'INSERT INTO ' . $quoteIdentifier(QA_BASELINE_META_TABLE) . ' (meta_key, meta_value)
         VALUES (:key, :value)'
    );
    $metaInsert->execute(['key' => 'database_name', 'value' => QA_DATABASE_NAME]);
    $metaInsert->execute(['key' => 'status', 'value' => 'initializing']);
    $metaInsert->execute(['key' => 'created_at', 'value' => date(DATE_ATOM)]);

    $tableInsert = $database->prepare(
        'INSERT INTO ' . $quoteIdentifier(QA_BASELINE_TABLES_TABLE)
        . ' (table_name, next_auto_increment) VALUES (:table, :autoIncrement)'
    );
    foreach ($tables as $table) {
        if (strlen($table) > 54) {
            throw new RuntimeException("Table name {$table} is too long for a baseline snapshot.");
        }

        $snapshot = QA_BASELINE_PREFIX . $table;
        $columns = array_map(
            static fn (array $column): string => $quoteIdentifier((string) $column['COLUMN_NAME']),
            $getColumns($database, $table)
        );
        if ($columns === []) {
            throw new RuntimeException("Table {$table} has no insertable columns.");
        }
        $database->exec(
            'CREATE TABLE ' . $quoteIdentifier($snapshot) . ' LIKE ' . $quoteIdentifier($table)
        );
        $database->exec(
            'INSERT INTO ' . $quoteIdentifier($snapshot) . ' (' . implode(', ', $columns) . ')'
            . ' SELECT ' . implode(', ', $columns) . ' FROM ' . $quoteIdentifier($table)
        );
        $autoIncrementStatement = $database->prepare(
            'SELECT AUTO_INCREMENT
             FROM information_schema.TABLES
             WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = :table'
        );
        $autoIncrementStatement->execute(['table' => $table]);
        $tableInsert->execute([
            'table' => $table,
            'autoIncrement' => $autoIncrementStatement->fetchColumn(),
        ]);
    }

    $metaUpdate = $database->prepare(
        'UPDATE ' . $quoteIdentifier(QA_BASELINE_META_TABLE) . '
         SET meta_value = :value WHERE meta_key = :key'
    );
    $metaUpdate->execute(['key' => 'status', 'value' => 'ready']);

    fwrite(STDOUT, 'QA baseline initialized for ' . QA_DATABASE_NAME . ' (' . count($tables) . " tables).\n");
    exit(0);
}

$metadata = $database->query(
    'SELECT meta_key, meta_value FROM ' . $quoteIdentifier(QA_BASELINE_META_TABLE)
)->fetchAll(PDO::FETCH_KEY_PAIR);
if (($metadata['database_name'] ?? null) !== QA_DATABASE_NAME || ($metadata['status'] ?? null) !== 'ready') {
    throw new RuntimeException('A ready baseline is required. Initialize it only after importing the clean QA clone.');
}

$baselineRows = $database->query(
    'SELECT table_name, next_auto_increment
     FROM ' . $quoteIdentifier(QA_BASELINE_TABLES_TABLE) . '
     ORDER BY table_name'
)->fetchAll(PDO::FETCH_ASSOC);
$baselineTables = array_map(
    static fn (array $row): string => (string) $row['table_name'],
    $baselineRows
);
$currentTables = $getBaseTables($database);
if ($baselineTables !== $currentTables) {
    throw new RuntimeException('QA schema changed since baseline initialization; review migrations and reinitialize intentionally.');
}

$expectedSnapshots = array_map(
    static fn (string $table): string => QA_BASELINE_PREFIX . $table,
    $baselineTables
);
$actualSnapshots = $database->query(
    "SELECT TABLE_NAME
     FROM information_schema.TABLES
     WHERE TABLE_SCHEMA = DATABASE()
       AND TABLE_TYPE = 'BASE TABLE'
       AND LEFT(TABLE_NAME, " . strlen(QA_BASELINE_PREFIX) . ") = " . $database->quote(QA_BASELINE_PREFIX) . "
     ORDER BY TABLE_NAME"
)->fetchAll(PDO::FETCH_COLUMN);
sort($expectedSnapshots);
if ($expectedSnapshots !== array_map('strval', $actualSnapshots)) {
    throw new RuntimeException('QA baseline snapshot tables are missing or do not match the baseline manifest.');
}

if ($command === '--verify') {
    fwrite(STDOUT, 'QA target and baseline verified for ' . QA_DATABASE_NAME . " (read-only).\n");
    exit(0);
}

$restorePriority = [
    'ncc' => 10,
    'khachhang' => 10,
    'nhanvien' => 10,
    'sanpham' => 20,
    'taikhoan' => 30,
    'pnhap' => 40,
    'hoadon' => 40,
    'ctpnhap' => 50,
    'cthoadon' => 50,
    'thanhtoan' => 60,
];
$deletePriority = [
    'cthoadon' => 10,
    'ctpnhap' => 10,
    'thanhtoan' => 20,
    'hoadon' => 30,
    'pnhap' => 30,
];
$toDelete = $currentTables;
usort(
    $toDelete,
    static fn (string $left, string $right): int =>
        ($deletePriority[$left] ?? 100) <=> ($deletePriority[$right] ?? 100)
        ?: strcmp($left, $right)
);
$toRestore = $currentTables;
usort(
    $toRestore,
    static fn (string $left, string $right): int =>
        ($restorePriority[$left] ?? 70) <=> ($restorePriority[$right] ?? 70)
        ?: strcmp($left, $right)
);
$toRestore = array_values(array_diff($toRestore, ['tonkho', 'doanhthu']));

$database->exec('SET FOREIGN_KEY_CHECKS = 0');
$database->beginTransaction();
try {
    foreach ($toDelete as $table) {
        $database->exec('DELETE FROM ' . $quoteIdentifier($table));
    }

    foreach ($toRestore as $table) {
        $upsertSnapshot($database, $table);
    }

    if (in_array('sanpham', $currentTables, true)) {
        $upsertSnapshot($database, 'sanpham');
    }

    foreach (['tonkho', 'doanhthu'] as $table) {
        if (in_array($table, $currentTables, true)) {
            $database->exec('DELETE FROM ' . $quoteIdentifier($table));
            $upsertSnapshot($database, $table);
        }
    }

    foreach ($currentTables as $table) {
        $liveCount = (int) $database->query(
            'SELECT COUNT(*) FROM ' . $quoteIdentifier($table)
        )->fetchColumn();
        $snapshotCount = (int) $database->query(
            'SELECT COUNT(*) FROM ' . $quoteIdentifier(QA_BASELINE_PREFIX . $table)
        )->fetchColumn();
        if ($liveCount !== $snapshotCount) {
            throw new RuntimeException(
                "Restore verification failed for {$table}: expected {$snapshotCount} rows, found {$liveCount}."
            );
        }
    }

    $database->commit();
} catch (Throwable $error) {
    if ($database->inTransaction()) {
        $database->rollBack();
    }
    throw $error;
} finally {
    $database->exec('SET FOREIGN_KEY_CHECKS = 1');
}

foreach ($baselineRows as $row) {
    if ($row['next_auto_increment'] !== null) {
        $nextId = (int) $row['next_auto_increment'];
        if ($nextId < 1) {
            throw new RuntimeException('Invalid baseline AUTO_INCREMENT value.');
        }
        $database->exec(
            'ALTER TABLE ' . $quoteIdentifier((string) $row['table_name'])
            . ' AUTO_INCREMENT = ' . $nextId
        );
    }
}

fwrite(STDOUT, 'QA database restored to its baseline (' . count($currentTables) . " tables).\n");
