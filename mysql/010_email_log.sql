-- Every email the site sends (office, 3 Dec): its reference code (printed at the foot of
-- the email), who it went to, what it was, and whether it arrived. The office looks a
-- code up in Admin › Emails. The email itself is kept for 14 days so one that fails can
-- be sent again. Sign-in and reset codes are never kept.
CREATE TABLE IF NOT EXISTS dr_email_log (
  ref VARCHAR(16) PRIMARY KEY,
  created_at BIGINT NOT NULL,
  updated_at BIGINT NOT NULL,
  to_addr VARCHAR(320) NOT NULL,
  subject VARCHAR(300) NOT NULL,
  provider_id VARCHAR(64) NULL,
  status VARCHAR(24) NOT NULL,
  detail VARCHAR(500) NULL,
  tries INT NOT NULL DEFAULT 0,
  retries INT NOT NULL DEFAULT 0,
  message LONGTEXT NULL,
  KEY dr_email_log_provider (provider_id),
  KEY dr_email_log_to (to_addr),
  KEY dr_email_log_created (created_at)
) ENGINE=InnoDB
