-- Mailbox for mail.radityaharya.com. Bodies live here, raw .eml files and attachments live in R2 (mail/…).
CREATE TABLE IF NOT EXISTS mail_messages (
    id TEXT PRIMARY KEY,
    thread_id TEXT NOT NULL,
    -- inbox | sent | archive | spam | trash
    folder TEXT NOT NULL DEFAULT 'inbox',
    -- in | out
    direction TEXT NOT NULL,
    message_id TEXT,
    in_reply_to TEXT,
    refs TEXT,
    from_addr TEXT NOT NULL,
    from_name TEXT,
    to_addrs TEXT NOT NULL DEFAULT '[]',
    cc_addrs TEXT NOT NULL DEFAULT '[]',
    -- the address an inbound message was delivered to
    rcpt TEXT,
    subject TEXT NOT NULL DEFAULT '',
    subject_key TEXT NOT NULL DEFAULT '',
    snippet TEXT NOT NULL DEFAULT '',
    body_text TEXT,
    body_html TEXT,
    attachments TEXT NOT NULL DEFAULT '[]',
    raw_key TEXT,
    read INTEGER NOT NULL DEFAULT 0,
    starred INTEGER NOT NULL DEFAULT 0,
    -- spf/dkim/dmarc verdict from Cloudflare, e.g. "dmarc=pass"
    auth TEXT,
    created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS mail_folder_at ON mail_messages (folder, created_at DESC);
CREATE INDEX IF NOT EXISTS mail_thread ON mail_messages (thread_id, created_at);
CREATE INDEX IF NOT EXISTS mail_message_id ON mail_messages (message_id);
