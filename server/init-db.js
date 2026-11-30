// =====================================================
// GateTrack - Database setup
// Run with:  npm run db:init
// Safe to run again: it only creates or adds what is missing.
// =====================================================
require('dotenv').config();
const mysql = require('mysql2/promise');

async function addColumnIfMissing(conn, db, table, column, definition) {
    const [rows] = await conn.query(
        `SELECT COUNT(*) AS found
         FROM information_schema.COLUMNS
         WHERE TABLE_SCHEMA = ? AND TABLE_NAME = ? AND COLUMN_NAME = ?`,
        [db, table, column]
    );

    if (!rows[0].found) {
        await conn.query(
            `ALTER TABLE \`${table}\` ADD COLUMN ${column} ${definition}`
        );
        console.log(`Added column ${table}.${column}`);
    }
}

(async () => {
    const conn = await mysql.createConnection({
        host: process.env.DB_HOST || 'localhost',
        port: +(process.env.DB_PORT || 3306),
        user: process.env.DB_USER || 'root',
        password: process.env.DB_PASSWORD || ''
    });

    const db = process.env.DB_NAME || 'gatetrack';

    await conn.query(
        `CREATE DATABASE IF NOT EXISTS \`${db}\`
         CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`
    );
    await conn.query(`USE \`${db}\``);

    const tables = [
        `CREATE TABLE IF NOT EXISTS users (
            id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
            name VARCHAR(120) NOT NULL,
            email VARCHAR(190) NOT NULL UNIQUE,
            password_hash VARCHAR(255) NOT NULL,
            role ENUM('student','guide','reviewer','coordinator','registrar') NOT NULL,
            is_active BOOLEAN DEFAULT TRUE,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        ) ENGINE=InnoDB`,

        `CREATE TABLE IF NOT EXISTS teams (
            id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
            team_name VARCHAR(150) NOT NULL,
            project_title VARCHAR(255) NOT NULL,
            division VARCHAR(80) NOT NULL,
            team_number VARCHAR(40) NOT NULL,
            guide_id BIGINT UNSIGNED NULL,
            created_by BIGINT UNSIGNED NOT NULL,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY (guide_id) REFERENCES users(id),
            FOREIGN KEY (created_by) REFERENCES users(id)
        ) ENGINE=InnoDB`,

        `CREATE TABLE IF NOT EXISTS team_members (
            id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
            team_id BIGINT UNSIGNED NOT NULL,
            user_id BIGINT UNSIGNED NULL,
            member_name VARCHAR(120) NOT NULL,
            FOREIGN KEY (team_id) REFERENCES teams(id) ON DELETE CASCADE,
            FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
        ) ENGINE=InnoDB`,

        `CREATE TABLE IF NOT EXISTS reviewer_assignments (
            id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
            reviewer_id BIGINT UNSIGNED NOT NULL,
            team_id BIGINT UNSIGNED NOT NULL,
            assigned_by BIGINT UNSIGNED NOT NULL,
            assigned_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            is_active BOOLEAN DEFAULT TRUE,
            UNIQUE KEY uq_reviewer_team (reviewer_id, team_id),
            FOREIGN KEY (reviewer_id) REFERENCES users(id),
            FOREIGN KEY (team_id) REFERENCES teams(id) ON DELETE CASCADE,
            FOREIGN KEY (assigned_by) REFERENCES users(id)
        ) ENGINE=InnoDB`,

        `CREATE TABLE IF NOT EXISTS submissions (
            id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
            team_id BIGINT UNSIGNED NOT NULL,
            gate VARCHAR(20) NOT NULL,
            version INT UNSIGNED NOT NULL,
            status ENUM('pending','approved','correction') DEFAULT 'pending',
            submitted_by BIGINT UNSIGNED NOT NULL,
            guide_comment TEXT,
            submitted_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            UNIQUE KEY uq_team_gate_version (team_id, gate, version),
            FOREIGN KEY (team_id) REFERENCES teams(id) ON DELETE CASCADE,
            FOREIGN KEY (submitted_by) REFERENCES users(id)
        ) ENGINE=InnoDB`,

        `CREATE TABLE IF NOT EXISTS submission_files (
            id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
            submission_id BIGINT UNSIGNED NOT NULL,
            original_name VARCHAR(255) NOT NULL,
            stored_name VARCHAR(255) NOT NULL UNIQUE,
            mime_type VARCHAR(150) NOT NULL,
            size_bytes BIGINT UNSIGNED NOT NULL,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY (submission_id) REFERENCES submissions(id) ON DELETE CASCADE
        ) ENGINE=InnoDB`,

        `CREATE TABLE IF NOT EXISTS reviews (
            id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
            team_id BIGINT UNSIGNED NOT NULL,
            gate VARCHAR(20) NOT NULL,
            reviewer_id BIGINT UNSIGNED NOT NULL,
            score TINYINT UNSIGNED NOT NULL,
            observation TEXT NOT NULL,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY (team_id) REFERENCES teams(id) ON DELETE CASCADE,
            FOREIGN KEY (reviewer_id) REFERENCES users(id)
        ) ENGINE=InnoDB`
    ];

    for (const sql of tables) {
        await conn.query(sql);
    }

    // ---- Upgrades for databases created by older versions ----
    await conn.query(
        `ALTER TABLE users MODIFY role
         ENUM('student','guide','reviewer','coordinator','registrar') NOT NULL`
    );

    await conn.query('ALTER TABLE submissions MODIFY gate VARCHAR(20) NOT NULL');
    await conn.query('ALTER TABLE reviews MODIFY gate VARCHAR(20) NOT NULL');
    await addColumnIfMissing(conn, db, 'submissions', 'decided_at', 'TIMESTAMP NULL');
    await addColumnIfMissing(conn, db, 'users', 'mobile', 'VARCHAR(20) NULL');
    await addColumnIfMissing(conn, db, 'team_members', 'member_email', 'VARCHAR(190) NULL');
    await addColumnIfMissing(conn, db, 'submissions', 'description', 'TEXT NULL');
    await addColumnIfMissing(conn, db, 'reviews', 'submission_id', 'BIGINT UNSIGNED NULL');
    await addColumnIfMissing(conn, db, 'reviews', 'decision', 'VARCHAR(20) NULL');
    await addColumnIfMissing(conn, db, 'reviews', 'score_details', 'TEXT NULL');

    console.log('GateTrack database is ready.');
    await conn.end();
})().catch(error => {
    console.error('Database setup failed:', error.message);
    process.exit(1);
});