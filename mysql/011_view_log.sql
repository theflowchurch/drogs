-- Who looked at whose details (office, 3 Dec). A line each time a signed-in person opens
-- someone's record, and each time a screenshot key is pressed on a computer while signed
-- in. The office sees it in Admin. Public pages viewed by people not signed in are not recorded.
CREATE TABLE IF NOT EXISTS dr_view_log (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  viewed_at BIGINT NOT NULL,
  viewer_id VARCHAR(64) NOT NULL,
  viewer_email VARCHAR(320) NOT NULL,
  office TINYINT NOT NULL DEFAULT 0,
  what VARCHAR(24) NOT NULL,
  person_id VARCHAR(64) NULL,
  person_name VARCHAR(200) NULL,
  page VARCHAR(300) NULL,
  device VARCHAR(200) NULL,
  ip_hash CHAR(16) NULL,
  KEY dr_view_log_person (person_id),
  KEY dr_view_log_viewer (viewer_id),
  KEY dr_view_log_at (viewed_at)
) ENGINE=InnoDB
