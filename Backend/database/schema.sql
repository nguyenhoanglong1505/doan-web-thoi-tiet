-- Weatherly local development database
CREATE DATABASE IF NOT EXISTS weather_app
  CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE USER IF NOT EXISTS 'weather_user'@'localhost'
  IDENTIFIED BY 'weather_local_dev';
CREATE USER IF NOT EXISTS 'weather_user'@'127.0.0.1'
  IDENTIFIED BY 'weather_local_dev';
GRANT ALL PRIVILEGES ON weather_app.* TO 'weather_user'@'localhost';
GRANT ALL PRIVILEGES ON weather_app.* TO 'weather_user'@'127.0.0.1';
FLUSH PRIVILEGES;

USE weather_app;

CREATE TABLE IF NOT EXISTS users (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  email VARCHAR(254) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  display_name VARCHAR(120) NOT NULL,
  role ENUM('user', 'super_admin', 'editor', 'operator') NOT NULL DEFAULT 'user',
  status ENUM('active', 'suspended') NOT NULL DEFAULT 'active',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  last_login_at TIMESTAMP NULL
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS cities (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(160) NOT NULL,
  country VARCHAR(100) NOT NULL,
  country_code CHAR(2) NOT NULL,
  latitude DECIMAL(8, 5) NOT NULL,
  longitude DECIMAL(8, 5) NOT NULL,
  timezone VARCHAR(80) NOT NULL DEFAULT 'auto',
  aliases JSON NULL,
  priority INT NOT NULL DEFAULT 0,
  is_featured BOOLEAN NOT NULL DEFAULT FALSE,
  is_visible BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_city_name_country (name, country_code),
  INDEX idx_city_search (is_visible, priority, name)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS favorite_locations (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  user_id BIGINT UNSIGNED NOT NULL,
  city_id BIGINT UNSIGNED NULL,
  city_name VARCHAR(160) NOT NULL,
  country_code CHAR(2) NULL,
  latitude DECIMAL(8, 5) NOT NULL,
  longitude DECIMAL(8, 5) NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_favorite_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_favorite_city FOREIGN KEY (city_id) REFERENCES cities(id) ON DELETE SET NULL,
  UNIQUE KEY uq_favorite_coords (user_id, latitude, longitude)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS user_settings (
  user_id BIGINT UNSIGNED NOT NULL PRIMARY KEY,
  temperature_unit ENUM('celsius', 'fahrenheit') NOT NULL DEFAULT 'celsius',
  wind_speed_unit ENUM('kmh', 'mph') NOT NULL DEFAULT 'kmh',
  precipitation_unit ENUM('mm', 'inch') NOT NULL DEFAULT 'mm',
  theme ENUM('light', 'dark', 'system') NOT NULL DEFAULT 'system',
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_settings_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS search_history (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  user_id BIGINT UNSIGNED NULL,
  city_name VARCHAR(160) NOT NULL,
  country_code CHAR(2) NULL,
  latitude DECIMAL(8, 5) NOT NULL,
  longitude DECIMAL(8, 5) NOT NULL,
  searched_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_search_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL,
  INDEX idx_search_recent (user_id, searched_at)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS weather_requests (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  city_name VARCHAR(160) NOT NULL,
  latitude DECIMAL(8, 5) NOT NULL,
  longitude DECIMAL(8, 5) NOT NULL,
  provider VARCHAR(60) NOT NULL DEFAULT 'open-meteo',
  response_ms INT UNSIGNED NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_weather_requests_time (created_at),
  INDEX idx_weather_requests_city_time (city_name, created_at)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS weather_alerts (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  title VARCHAR(180) NOT NULL,
  message VARCHAR(1000) NOT NULL,
  severity ENUM('info', 'watch', 'warning', 'emergency') NOT NULL DEFAULT 'info',
  city_name VARCHAR(160) NULL,
  country_code CHAR(2) NULL,
  starts_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  expires_at DATETIME NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_by BIGINT UNSIGNED NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_alert_creator FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL,
  INDEX idx_alert_active (is_active, starts_at, expires_at)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS feedback_reports (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  city_name VARCHAR(160) NOT NULL,
  message VARCHAR(1500) NOT NULL,
  observed_condition VARCHAR(160) NULL,
  latitude DECIMAL(8, 5) NULL,
  longitude DECIMAL(8, 5) NULL,
  status ENUM('new', 'reviewing', 'resolved', 'dismissed') NOT NULL DEFAULT 'new',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_feedback_status_time (status, created_at)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS provider_events (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  provider VARCHAR(60) NOT NULL,
  event_type ENUM('success', 'error', 'rate_limit') NOT NULL,
  status_code SMALLINT UNSIGNED NULL,
  message VARCHAR(500) NULL,
  response_ms INT UNSIGNED NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_provider_event_time (created_at, event_type)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS audit_logs (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  user_id BIGINT UNSIGNED NULL,
  action VARCHAR(80) NOT NULL,
  entity VARCHAR(80) NOT NULL,
  entity_id BIGINT UNSIGNED NULL,
  before_json JSON NULL,
  after_json JSON NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_audit_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL,
  INDEX idx_audit_time (created_at),
  INDEX idx_audit_entity (entity, entity_id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS tip_rules (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  title VARCHAR(140) NOT NULL,
  message VARCHAR(500) NOT NULL,
  min_temperature DECIMAL(4, 1) NULL,
  min_uv DECIMAL(4, 1) NULL,
  max_precipitation_probability TINYINT UNSIGNED NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS feature_flags (
  flag_key VARCHAR(80) NOT NULL PRIMARY KEY,
  label VARCHAR(140) NOT NULL,
  is_enabled BOOLEAN NOT NULL DEFAULT FALSE,
  rollout_percent TINYINT UNSIGNED NOT NULL DEFAULT 100,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB;

INSERT INTO cities
  (name, country, country_code, latitude, longitude, timezone, aliases, priority, is_featured)
VALUES
  ('Hà Nội', 'Việt Nam', 'VN', 21.02850, 105.85420, 'Asia/Ho_Chi_Minh', JSON_ARRAY('Hanoi', 'Ha Noi'), 100, TRUE),
  ('TP. Hồ Chí Minh', 'Việt Nam', 'VN', 10.82310, 106.62970, 'Asia/Ho_Chi_Minh', JSON_ARRAY('Sài Gòn', 'Saigon', 'Ho Chi Minh City'), 90, TRUE),
  ('Đà Nẵng', 'Việt Nam', 'VN', 16.05440, 108.20220, 'Asia/Ho_Chi_Minh', JSON_ARRAY('Da Nang'), 80, TRUE),
  ('Đà Lạt', 'Việt Nam', 'VN', 11.94040, 108.45830, 'Asia/Ho_Chi_Minh', JSON_ARRAY('Dalat'), 70, TRUE),
  ('Hải Phòng', 'Việt Nam', 'VN', 20.84490, 106.68810, 'Asia/Ho_Chi_Minh', JSON_ARRAY('Hai Phong'), 60, FALSE),
  ('Tokyo', 'Nhật Bản', 'JP', 35.67620, 139.65030, 'Asia/Tokyo', JSON_ARRAY(), 50, FALSE),
  ('Singapore', 'Singapore', 'SG', 1.35210, 103.81980, 'Asia/Singapore', JSON_ARRAY(), 40, FALSE),
  ('Seoul', 'Hàn Quốc', 'KR', 37.56650, 126.97800, 'Asia/Seoul', JSON_ARRAY(), 30, FALSE)
ON DUPLICATE KEY UPDATE
  latitude = VALUES(latitude),
  longitude = VALUES(longitude),
  aliases = VALUES(aliases),
  priority = VALUES(priority),
  is_featured = VALUES(is_featured),
  is_visible = TRUE;

INSERT INTO tip_rules (title, message, min_temperature, min_uv, max_precipitation_probability)
SELECT 'Nắng nóng', 'Trời nóng và UV cao. Hãy uống đủ nước, tìm bóng râm và dùng kem chống nắng.', 35, 7, NULL
WHERE NOT EXISTS (SELECT 1 FROM tip_rules WHERE title = 'Nắng nóng');
INSERT INTO tip_rules (title, message, max_precipitation_probability)
SELECT 'Có thể có mưa', 'Khả năng mưa cao. Bạn nên mang theo ô hoặc áo mưa.', 40
WHERE NOT EXISTS (SELECT 1 FROM tip_rules WHERE title = 'Có thể có mưa');

INSERT INTO feature_flags (flag_key, label, is_enabled, rollout_percent)
VALUES
  ('rainRadar', 'Radar mưa', FALSE, 100),
  ('cityCompare', 'So sánh thành phố', TRUE, 100),
  ('weatherShare', 'Chia sẻ thẻ thời tiết', FALSE, 100)
ON DUPLICATE KEY UPDATE label = VALUES(label);
