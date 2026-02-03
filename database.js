const Database = require('better-sqlite3');
const db = new Database('tracker.db');

// Initialize tables
db.exec(`
  CREATE TABLE IF NOT EXISTS channels (
    channel_id TEXT PRIMARY KEY,
    blue_user_id TEXT,
    green_user_id TEXT,
    subject TEXT,
    board_message_id TEXT,
    blue_icon TEXT DEFAULT '🔵',
    green_icon TEXT DEFAULT '🟢',
    blue_header TEXT DEFAULT '👤',
    green_header TEXT DEFAULT '👤',
    table_style TEXT DEFAULT 'vertical'
  );

  CREATE TABLE IF NOT EXISTS chapters (
    channel_id TEXT,
    number INTEGER,
    title TEXT,
    PRIMARY KEY (channel_id, number)
  );

  CREATE TABLE IF NOT EXISTS completions (
    channel_id TEXT,
    chapter_number INTEGER,
    color TEXT, -- 'blue' or 'green'
    PRIMARY KEY (channel_id, chapter_number, color)
  );
`);

// Safe Migrations: Add columns if they don't exist
try { db.prepare("ALTER TABLE channels ADD COLUMN blue_icon TEXT DEFAULT '🔵'").run(); } catch(e) {}
try { db.prepare("ALTER TABLE channels ADD COLUMN green_icon TEXT DEFAULT '🟢'").run(); } catch(e) {}
try { db.prepare("ALTER TABLE channels ADD COLUMN blue_header TEXT DEFAULT '👤'").run(); } catch(e) {}
try { db.prepare("ALTER TABLE channels ADD COLUMN green_header TEXT DEFAULT '👤'").run(); } catch(e) {}
try { db.prepare("ALTER TABLE channels ADD COLUMN table_style TEXT DEFAULT 'vertical'").run(); } catch(e) {}

module.exports = {
  // Channel Settings
  setChannelConfig: (channelId, blueId, greenId, subject) => {
    // We use COALESCE to keep the existing icons/board if we are just updating users
    const stmt = db.prepare(`
      INSERT INTO channels (channel_id, blue_user_id, green_user_id, subject, board_message_id, blue_icon, green_icon, blue_header, green_header, table_style)
      VALUES (?, ?, ?, ?, NULL, '🔵', '🟢', '👤', '👤', 'vertical')
      ON CONFLICT(channel_id) DO UPDATE SET
      blue_user_id = excluded.blue_user_id,
      green_user_id = excluded.green_user_id,
      subject = excluded.subject
    `);
    stmt.run(channelId, blueId, greenId, subject);
  },

  updateChannelIcons: (channelId, blueIcon, greenIcon, blueHeader, greenHeader, tableStyle) => {
    const stmt = db.prepare(`UPDATE channels SET blue_icon = ?, green_icon = ?, blue_header = ?, green_header = ?, table_style = ? WHERE channel_id = ?`);
    stmt.run(blueIcon, greenIcon, blueHeader, greenHeader, tableStyle, channelId);
  },

  deleteChannel: (channelId) => {
    const transaction = db.transaction(() => {
        db.prepare('DELETE FROM completions WHERE channel_id = ?').run(channelId);
        db.prepare('DELETE FROM chapters WHERE channel_id = ?').run(channelId);
        db.prepare('DELETE FROM channels WHERE channel_id = ?').run(channelId);
    });
    transaction();
  },

  setBoardMessageId: (channelId, messageId) => {
    const stmt = db.prepare(`
        UPDATE channels SET board_message_id = ? WHERE channel_id = ?
    `);
    stmt.run(messageId, channelId);
  },

  getChannelConfig: (channelId) => {
    return db.prepare('SELECT * FROM channels WHERE channel_id = ?').get(channelId);
  },

  getAllChannels: () => {
    return db.prepare('SELECT * FROM channels ORDER BY subject ASC').all();
  },

  // Chapters
  setChapters: (channelId, chaptersList) => {
    // chaptersList is array of { number, title }
    const deleteChapters = db.prepare('DELETE FROM chapters WHERE channel_id = ?');
    const deleteCompletions = db.prepare('DELETE FROM completions WHERE channel_id = ?');
    const insertStmt = db.prepare('INSERT INTO chapters (channel_id, number, title) VALUES (?, ?, ?)');
    
    const transaction = db.transaction((chapters) => {
      deleteCompletions.run(channelId); // Wipe old progress
      deleteChapters.run(channelId);    // Wipe old chapters
      for (const ch of chapters) {
        insertStmt.run(channelId, ch.number, ch.title);
      }
    });
    transaction(chaptersList);
  },

  getChapters: (channelId) => {
    return db.prepare('SELECT * FROM chapters WHERE channel_id = ? ORDER BY number ASC').all(channelId);
  },

  getMaxChapterNumber: (channelId) => {
    const result = db.prepare('SELECT MAX(number) as maxNum FROM chapters WHERE channel_id = ?').get(channelId);
    return result.maxNum || 0;
  },

  addChapters: (channelId, chaptersList) => {
    // chaptersList is array of { number, title }
    const insertStmt = db.prepare('INSERT INTO chapters (channel_id, number, title) VALUES (?, ?, ?)');
    
    const transaction = db.transaction((chapters) => {
      for (const ch of chapters) {
        insertStmt.run(channelId, ch.number, ch.title);
      }
    });
    transaction(chaptersList);
  },

  updateChapterTitle: (channelId, number, newTitle) => {
    const stmt = db.prepare('UPDATE chapters SET title = ? WHERE channel_id = ? AND number = ?');
    const info = stmt.run(newTitle, channelId, number);
    return info.changes > 0;
  },

  clearChapters: (channelId) => {
    const deleteCompletions = db.prepare('DELETE FROM completions WHERE channel_id = ?');
    const deleteChapters = db.prepare('DELETE FROM chapters WHERE channel_id = ?');
    
    const transaction = db.transaction(() => {
      deleteCompletions.run(channelId);
      deleteChapters.run(channelId);
    });
    
    transaction();
  },

  // Completions
  addCompletion: (channelId, number, color) => {
    const chapter = db.prepare('SELECT 1 FROM chapters WHERE channel_id = ? AND number = ?').get(channelId, number);
    if (!chapter) return 'invalid_chapter';

    try {
      db.prepare('INSERT INTO completions (channel_id, chapter_number, color) VALUES (?, ?, ?)').run(channelId, number, color);
      return 'success';
    } catch (err) {
      return 'already_done';
    }
  },

  removeCompletion: (channelId, number, color) => {
    db.prepare('DELETE FROM completions WHERE channel_id = ? AND chapter_number = ? AND color = ?').run(channelId, number, color);
  },

  getCompletions: (channelId) => {
    return db.prepare('SELECT * FROM completions WHERE channel_id = ?').all(channelId);
  }
};