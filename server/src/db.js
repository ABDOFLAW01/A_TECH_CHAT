const path = require('path');
const sqlite3 = require('sqlite3').verbose();

const dbPath = process.env.SQLITE_DB_PATH
  ? path.resolve(process.env.SQLITE_DB_PATH)
  : path.join(__dirname, '..', 'chat.sqlite');
const db = new sqlite3.Database(dbPath);

db.serialize(() => {
  db.run('PRAGMA foreign_keys = ON');
  db.run(`CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    avatar_url TEXT,
    cover_url TEXT,
    about TEXT NOT NULL DEFAULT '',
    location TEXT NOT NULL DEFAULT '',
    language TEXT NOT NULL DEFAULT 'ar',
    role TEXT NOT NULL DEFAULT 'user',
    email_verified INTEGER NOT NULL DEFAULT 0,
    is_active INTEGER NOT NULL DEFAULT 1,
    theme TEXT NOT NULL DEFAULT 'dark',
    accent_color TEXT NOT NULL DEFAULT '#128c7e',
    is_online INTEGER NOT NULL DEFAULT 0,
    last_seen TEXT,
    created_at TEXT NOT NULL
  )`);
  db.run(`CREATE TABLE IF NOT EXISTS chats (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    type TEXT NOT NULL CHECK(type IN ('direct','group')),
    name TEXT,
    created_by INTEGER NOT NULL,
    created_at TEXT NOT NULL,
    direct_key TEXT,
    FOREIGN KEY(created_by) REFERENCES users(id)
  )`);
  db.run(`CREATE TABLE IF NOT EXISTS chat_members (
    chat_id INTEGER NOT NULL,
    user_id INTEGER NOT NULL,
    role TEXT NOT NULL DEFAULT 'member',
    joined_at TEXT NOT NULL,
    PRIMARY KEY(chat_id, user_id),
    FOREIGN KEY(chat_id) REFERENCES chats(id) ON DELETE CASCADE,
    FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
  )`);
  db.run(`CREATE TABLE IF NOT EXISTS messages (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    chat_id INTEGER NOT NULL,
    sender_id INTEGER NOT NULL,
    text TEXT,
    file_url TEXT,
    file_name TEXT,
    file_type TEXT,
    reply_to INTEGER,
    status TEXT NOT NULL DEFAULT 'sent',
    created_at TEXT NOT NULL,
    delivered_at TEXT,
    seen_at TEXT,
    is_deleted INTEGER NOT NULL DEFAULT 0,
    FOREIGN KEY(chat_id) REFERENCES chats(id) ON DELETE CASCADE,
    FOREIGN KEY(sender_id) REFERENCES users(id),
    FOREIGN KEY(reply_to) REFERENCES messages(id)
  )`);
  db.run(`CREATE INDEX IF NOT EXISTS idx_messages_chat ON messages(chat_id, created_at)`);
  db.run(`CREATE TABLE IF NOT EXISTS otp_codes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    contact TEXT NOT NULL,
    code TEXT NOT NULL,
    expires_at TEXT NOT NULL,
    attempts INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL
  )`);
  db.run(`CREATE TABLE IF NOT EXISTS devices (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    device_name TEXT,
    public_key TEXT NOT NULL,
    identity_key TEXT,
    created_at TEXT NOT NULL,
    FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
  )`);
  db.run(`CREATE TABLE IF NOT EXISTS message_queue (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    recipient_id INTEGER NOT NULL,
    chat_id INTEGER NOT NULL,
    encrypted_payload TEXT NOT NULL,
    nonce TEXT,
    status TEXT NOT NULL DEFAULT 'pending',
    created_at TEXT NOT NULL,
    FOREIGN KEY(recipient_id) REFERENCES users(id),
    FOREIGN KEY(chat_id) REFERENCES chats(id)
  )`);
  db.run(`CREATE TABLE IF NOT EXISTS message_reactions (
    message_id INTEGER NOT NULL,
    user_id INTEGER NOT NULL,
    emoji TEXT NOT NULL,
    created_at TEXT NOT NULL,
    PRIMARY KEY(message_id,user_id),
    FOREIGN KEY(message_id) REFERENCES messages(id) ON DELETE CASCADE,
    FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
  )`);
  db.run(`CREATE TABLE IF NOT EXISTS chat_preferences (
    user_id INTEGER NOT NULL,
    chat_id INTEGER NOT NULL,
    favorite INTEGER NOT NULL DEFAULT 0,
    theme TEXT NOT NULL DEFAULT 'dark' CHECK(theme IN ('dark','teal','charcoal')),
    cleared_before TEXT,
    PRIMARY KEY(user_id,chat_id),
    FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY(chat_id) REFERENCES chats(id) ON DELETE CASCADE
  )`);
  db.run(`CREATE TABLE IF NOT EXISTS user_message_flags (
    user_id INTEGER NOT NULL,
    message_id INTEGER NOT NULL,
    flag TEXT NOT NULL CHECK(flag IN ('pin','star')),
    created_at TEXT NOT NULL,
    PRIMARY KEY(user_id,message_id,flag),
    FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY(message_id) REFERENCES messages(id) ON DELETE CASCADE
  )`);
  db.run(`CREATE TABLE IF NOT EXISTS calls (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    chat_id INTEGER NOT NULL,
    caller_id INTEGER NOT NULL,
    type TEXT NOT NULL CHECK(type IN ('audio','video')),
    status TEXT NOT NULL DEFAULT 'ringing',
    duration_seconds INTEGER NOT NULL DEFAULT 0,
    started_at TEXT NOT NULL,
    ended_at TEXT,
    FOREIGN KEY(chat_id) REFERENCES chats(id),
    FOREIGN KEY(caller_id) REFERENCES users(id)
  )`);
  db.run(`CREATE TABLE IF NOT EXISTS statuses (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    text TEXT NOT NULL DEFAULT '',
    media_url TEXT,
    media_type TEXT,
    background_color TEXT NOT NULL DEFAULT '#075e54',
    expires_at TEXT NOT NULL,
    created_at TEXT NOT NULL,
    FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
  )`);
  db.run(`CREATE INDEX IF NOT EXISTS idx_statuses_expires ON statuses(expires_at DESC)`);
  db.run(`CREATE TABLE IF NOT EXISTS status_views (
    status_id INTEGER NOT NULL,
    viewer_id INTEGER NOT NULL,
    viewed_at TEXT NOT NULL,
    PRIMARY KEY(status_id, viewer_id),
    FOREIGN KEY(status_id) REFERENCES statuses(id) ON DELETE CASCADE,
    FOREIGN KEY(viewer_id) REFERENCES users(id) ON DELETE CASCADE
  )`);
  db.run(`CREATE TABLE IF NOT EXISTS communities (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    avatar_url TEXT,
    created_by INTEGER NOT NULL,
    created_at TEXT NOT NULL,
    FOREIGN KEY(created_by) REFERENCES users(id)
  )`);
  db.run(`CREATE TABLE IF NOT EXISTS community_members (
    community_id INTEGER NOT NULL,
    user_id INTEGER NOT NULL,
    role TEXT NOT NULL DEFAULT 'member' CHECK(role IN ('admin','member')),
    joined_at TEXT NOT NULL,
    PRIMARY KEY(community_id, user_id),
    FOREIGN KEY(community_id) REFERENCES communities(id) ON DELETE CASCADE,
    FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
  )`);
  db.run(`CREATE TABLE IF NOT EXISTS community_chats (
    community_id INTEGER NOT NULL,
    chat_id INTEGER NOT NULL,
    PRIMARY KEY(community_id, chat_id),
    FOREIGN KEY(community_id) REFERENCES communities(id) ON DELETE CASCADE,
    FOREIGN KEY(chat_id) REFERENCES chats(id) ON DELETE CASCADE
  )`);
  db.run(`CREATE TABLE IF NOT EXISTS admin_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    actor_user_id INTEGER,
    actor_email TEXT NOT NULL,
    action TEXT NOT NULL,
    target_user_id INTEGER,
    target_email TEXT,
    details TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL
  )`);
  db.run(`CREATE INDEX IF NOT EXISTS idx_admin_logs_created ON admin_logs(created_at DESC)`);
  db.run(`CREATE TABLE IF NOT EXISTS user_reports (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    reporter_id INTEGER NOT NULL,
    target_user_id INTEGER NOT NULL,
    chat_id INTEGER,
    message_id INTEGER,
    reason TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'open' CHECK(status IN ('open','reviewed','dismissed')),
    reviewed_by INTEGER,
    created_at TEXT NOT NULL,
    FOREIGN KEY(reporter_id) REFERENCES users(id),
    FOREIGN KEY(target_user_id) REFERENCES users(id)
  )`);
  db.run(`CREATE TABLE IF NOT EXISTS user_warnings (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    issued_by INTEGER NOT NULL,
    target_user_id INTEGER NOT NULL,
    reason TEXT NOT NULL,
    created_at TEXT NOT NULL,
    FOREIGN KEY(issued_by) REFERENCES users(id),
    FOREIGN KEY(target_user_id) REFERENCES users(id)
  )`);
  db.run(`CREATE TABLE IF NOT EXISTS announcements (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    created_by INTEGER NOT NULL,
    title TEXT NOT NULL,
    body TEXT NOT NULL,
    created_at TEXT NOT NULL,
    FOREIGN KEY(created_by) REFERENCES users(id)
  )`);
  db.run(`CREATE TABLE IF NOT EXISTS community_events (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    created_by INTEGER NOT NULL,
    title TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    starts_at TEXT,
    created_at TEXT NOT NULL,
    FOREIGN KEY(created_by) REFERENCES users(id)
  )`);
  db.run(`CREATE TABLE IF NOT EXISTS platform_settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL,
    updated_by INTEGER,
    updated_at TEXT NOT NULL
  )`);
});

function run(sql, params = []) {
  return new Promise((resolve, reject) => {
    db.run(sql, params, function onRun(error) {
      if (error) reject(error);
      else resolve({ id: this.lastID, changes: this.changes });
    });
  });
}

function get(sql, params = []) {
  return new Promise((resolve, reject) => {
    db.get(sql, params, (error, row) => (error ? reject(error) : resolve(row)));
  });
}

function all(sql, params = []) {
  return new Promise((resolve, reject) => {
    db.all(sql, params, (error, rows) => (error ? reject(error) : resolve(rows)));
  });
}

function escapeSqlLiteral(value) {
  return String(value || '').replace(/'/g, "''");
}

async function migrateDirectChats() {
  await run('BEGIN IMMEDIATE');
  try {
    const rows = await all(
      `SELECT c.id,c.created_by,cm.user_id,
        (SELECT COUNT(*) FROM messages m WHERE m.chat_id=c.id) AS message_count
       FROM chats c LEFT JOIN chat_members cm ON cm.chat_id=c.id
       WHERE c.type='direct' ORDER BY c.id`,
    );
    const chatsByPair = new Map();
    for (const row of rows) {
      if (row.user_id === null) continue;
      const usersById = new Map();
      const chat = chatsByPair.get(row.id) || {
        id: row.id,
        messageCount: row.message_count,
        members: usersById,
      };
      chat.members.set(row.user_id, true);
      chatsByPair.set(row.id, chat);
    }

    const pairs = new Map();
    for (const chat of chatsByPair.values()) {
      const memberIds = [...chat.members.keys()].sort((left, right) => left - right);
      if (memberIds.length !== 2) continue;
      const key = `${memberIds[0]}:${memberIds[1]}`;
      const pairChats = pairs.get(key) || [];
      pairChats.push(chat);
      pairs.set(key, pairChats);
    }

    for (const [directKey, pairChats] of pairs) {
      pairChats.sort((left, right) =>
        right.messageCount - left.messageCount || left.id - right.id);
      const [canonical, ...duplicates] = pairChats;
      for (const duplicate of duplicates) {
        const preferences = await all(
          'SELECT user_id,favorite,theme,cleared_before FROM chat_preferences WHERE chat_id=?',
          [duplicate.id],
        );
        for (const preference of preferences) {
          const current = await get(
            'SELECT favorite,theme,cleared_before FROM chat_preferences WHERE chat_id=? AND user_id=?',
            [canonical.id, preference.user_id],
          );
          if (!current) {
            await run(
              `INSERT INTO chat_preferences(user_id,chat_id,favorite,theme,cleared_before)
               VALUES(?,?,?,?,?)`,
              [preference.user_id, canonical.id, preference.favorite, preference.theme, preference.cleared_before],
            );
          } else {
            const clearedBefore = [current.cleared_before, preference.cleared_before]
              .filter(Boolean)
              .sort()
              .pop() || null;
            await run(
              `UPDATE chat_preferences SET favorite=?,cleared_before=?
               WHERE chat_id=? AND user_id=?`,
              [Math.max(current.favorite, preference.favorite), clearedBefore, canonical.id, preference.user_id],
            );
          }
        }

        await run(
          `INSERT OR IGNORE INTO chat_members(chat_id,user_id,role,joined_at)
           SELECT ?,user_id,role,joined_at FROM chat_members WHERE chat_id=?`,
          [canonical.id, duplicate.id],
        );
        await run('UPDATE messages SET chat_id=? WHERE chat_id=?', [canonical.id, duplicate.id]);
        await run('UPDATE message_queue SET chat_id=? WHERE chat_id=?', [canonical.id, duplicate.id]);
        await run('UPDATE calls SET chat_id=? WHERE chat_id=?', [canonical.id, duplicate.id]);
        await run('UPDATE user_reports SET chat_id=? WHERE chat_id=?', [canonical.id, duplicate.id]);
        await run('DELETE FROM chats WHERE id=?', [duplicate.id]);
      }
      await run('UPDATE chats SET direct_key=? WHERE id=?', [directKey, canonical.id]);
    }

    await run(`DELETE FROM chats
      WHERE type='direct' AND direct_key IS NULL
        AND (SELECT COUNT(*) FROM chat_members cm WHERE cm.chat_id=chats.id)<2
        AND NOT EXISTS (SELECT 1 FROM messages m WHERE m.chat_id=chats.id)
        AND NOT EXISTS (SELECT 1 FROM message_queue q WHERE q.chat_id=chats.id)
        AND NOT EXISTS (SELECT 1 FROM calls call WHERE call.chat_id=chats.id)
        AND NOT EXISTS (SELECT 1 FROM user_reports report WHERE report.chat_id=chats.id)`);
    await run(`CREATE UNIQUE INDEX IF NOT EXISTS idx_chats_direct_key
      ON chats(direct_key) WHERE type='direct' AND direct_key IS NOT NULL`);
    await run('COMMIT');
  } catch (error) {
    await run('ROLLBACK');
    throw error;
  }
}

async function migrate() {
  const columns = await all('PRAGMA table_info(users)');
  const existing = new Set(columns.map((column) => column.name));
  const additions = [
    ['about', "TEXT NOT NULL DEFAULT ''"],
    ['cover_url', 'TEXT'],
    ['location', "TEXT NOT NULL DEFAULT ''"],
    ['language', "TEXT NOT NULL DEFAULT 'ar'"],
    ['role', "TEXT NOT NULL DEFAULT 'user'"],
    ['email_verified', 'INTEGER NOT NULL DEFAULT 0'],
    ['is_active', 'INTEGER NOT NULL DEFAULT 1'],
    ['theme', "TEXT NOT NULL DEFAULT 'dark'"],
    ['accent_color', "TEXT NOT NULL DEFAULT '#128c7e'"],
    ['role_frozen', 'INTEGER NOT NULL DEFAULT 0'],
    ['suspended_until', 'TEXT'],
  ];
  for (const [name, definition] of additions) {
    if (!existing.has(name)) {
      await run(`ALTER TABLE users ADD COLUMN ${name} ${definition}`);
    }
  }

  const chatColumns = await all('PRAGMA table_info(chats)');
  if (!chatColumns.some((column) => column.name === 'direct_key')) {
    await run('ALTER TABLE chats ADD COLUMN direct_key TEXT');
  }
  await migrateDirectChats();
  await run(`CREATE TRIGGER IF NOT EXISTS chats_direct_key_insert_guard
    BEFORE INSERT ON chats
    WHEN NEW.type='direct' AND (NEW.direct_key IS NULL OR trim(NEW.direct_key)='')
    BEGIN SELECT RAISE(ABORT, 'direct chats require direct_key'); END`);
  await run(`CREATE TRIGGER IF NOT EXISTS chats_direct_key_update_guard
    BEFORE UPDATE OF direct_key ON chats
    WHEN NEW.type='direct' AND (NEW.direct_key IS NULL OR trim(NEW.direct_key)='')
    BEGIN SELECT RAISE(ABORT, 'direct chats require direct_key'); END`);

  const messageColumns = await all('PRAGMA table_info(messages)');
  if (!messageColumns.some((column) => column.name === 'is_deleted')) {
    await run('ALTER TABLE messages ADD COLUMN is_deleted INTEGER NOT NULL DEFAULT 0');
  }

  const callColumns = await all('PRAGMA table_info(calls)');
  if (!callColumns.some((column) => column.name === 'duration_seconds')) {
    await run('ALTER TABLE calls ADD COLUMN duration_seconds INTEGER NOT NULL DEFAULT 0');
  }

  // Scrub any previously stored identity_key (private key) values from devices table
  await run('UPDATE devices SET identity_key=NULL WHERE identity_key IS NOT NULL');

  const { FOUNDER_EMAIL } = require('./roles');
  const escapedFounder = escapeSqlLiteral(FOUNDER_EMAIL);
  await run('DROP TRIGGER IF EXISTS users_role_insert_guard');
  await run('DROP TRIGGER IF EXISTS users_role_update_guard');

  await run(
    "UPDATE users SET role=CASE WHEN lower(email)=? THEN 'founder' ELSE 'administrative_assistant' END WHERE role='admin'",
    [FOUNDER_EMAIL],
  );
  await run("UPDATE users SET role='founder' WHERE lower(email)=?", [FOUNDER_EMAIL]);

  await run(`CREATE TRIGGER users_role_insert_guard
    BEFORE INSERT ON users
    WHEN NEW.role NOT IN ('user','moderator','senior_moderator','supervisor',
      'head_of_moderation','administrative_assistant','arena_leader',
      'founder_assistant','founder')
      OR (NEW.role='founder' AND lower(NEW.email)!='${escapedFounder}')
      OR (lower(NEW.email)='${escapedFounder}' AND NEW.role!='founder')
    BEGIN SELECT RAISE(ABORT, 'invalid or reserved role'); END`);
  await run(`CREATE TRIGGER users_role_update_guard
    BEFORE UPDATE OF role,email ON users
    WHEN NEW.role NOT IN ('user','moderator','senior_moderator','supervisor',
      'head_of_moderation','administrative_assistant','arena_leader',
      'founder_assistant','founder')
      OR (NEW.role='founder' AND lower(NEW.email)!='${escapedFounder}')
      OR (lower(NEW.email)='${escapedFounder}' AND NEW.role!='founder')
    BEGIN SELECT RAISE(ABORT, 'invalid or reserved role'); END`);
}

module.exports = { db, run, get, all, migrate };
