-- Emails waiting to be sent (office, 29 Nov): an email the sending service refused
-- because its daily or per-second limit was reached waits here and is sent later.
CREATE TABLE IF NOT EXISTS dr_outbox (
  id VARCHAR(36) PRIMARY KEY,
  created_at BIGINT NOT NULL,
  next_at BIGINT NOT NULL,
  tries INT NOT NULL DEFAULT 0,
  kind VARCHAR(40) NULL,
  ref TEXT NULL,
  last_error VARCHAR(500) NULL,
  message LONGTEXT NOT NULL,
  KEY dr_outbox_next (next_at)
) ENGINE=InnoDB
