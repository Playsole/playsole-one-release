-- Migration: Admin broadcast / user messaging history
-- Logs admin-sent emails (single user or segmented broadcasts) for auditability.

BEGIN;

CREATE TABLE IF NOT EXISTS admin_messages (
    id              UUID PRIMARY KEY,
    sender_user_id  UUID,
    sender_email    TEXT NOT NULL,
    audience_segment VARCHAR(64) NOT NULL,
    audience_label  TEXT NOT NULL,
    recipient_count INTEGER NOT NULL DEFAULT 0,
    sent_count      INTEGER NOT NULL DEFAULT 0,
    failed_count    INTEGER NOT NULL DEFAULT 0,
    subject         TEXT NOT NULL,
    headline        TEXT,
    body_markdown   TEXT NOT NULL,
    accent          VARCHAR(24) NOT NULL DEFAULT 'blue',
    status          VARCHAR(24) NOT NULL DEFAULT 'sent' CHECK (status IN ('sent', 'partial', 'failed', 'test')),
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_admin_messages_created_at ON admin_messages (created_at DESC);

ALTER TABLE admin_messages ENABLE ROW LEVEL SECURITY;

COMMIT;
