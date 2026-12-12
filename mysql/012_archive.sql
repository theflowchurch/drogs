-- Removed accounts are kept here (office, 12 Dec): "never fully delete any details".
-- When an account is removed (by the office, or by the bishop deadline) a full copy of
-- everything it had is saved first, so the office can see it in Admin and bring it back.
CREATE TABLE IF NOT EXISTS dr_archive (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  user_id VARCHAR(36) NOT NULL,
  email VARCHAR(254) NOT NULL,
  name VARCHAR(200) NULL,
  role VARCHAR(40) NULL,
  removed_at BIGINT NOT NULL,
  reason VARCHAR(200) NOT NULL,
  removed_by VARCHAR(320) NOT NULL,
  saved LONGTEXT NOT NULL,
  restored_at BIGINT NULL,
  restored_by VARCHAR(320) NULL,
  KEY dr_archive_user (user_id),
  KEY dr_archive_at (removed_at)
) ENGINE=InnoDB
