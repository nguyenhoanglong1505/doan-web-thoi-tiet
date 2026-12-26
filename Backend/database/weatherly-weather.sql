-- Weatherly: dữ liệu thời tiết và nội dung, MySQL 8.0.16+.
-- Cơ sở dữ liệu riêng; không thay đổi weather_app hiện có.
CREATE DATABASE IF NOT EXISTS weatherly
  CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE weatherly;

CREATE TABLE IF NOT EXISTS cities (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  slug VARCHAR(80) NOT NULL UNIQUE,
  name VARCHAR(120) NOT NULL,
  country VARCHAR(100) NOT NULL,
  latitude DECIMAL(9,6) NOT NULL,
  longitude DECIMAL(9,6) NOT NULL,
  timezone VARCHAR(80) NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  sort_order INT NOT NULL DEFAULT 100,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_cities_name_country (name, country),
  CHECK (latitude BETWEEN -90 AND 90),
  CHECK (longitude BETWEEN -180 AND 180)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS city_aliases (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  city_id BIGINT UNSIGNED NOT NULL,
  alias_normalized VARCHAR(120) NOT NULL,
  UNIQUE KEY uq_city_alias (city_id, alias_normalized),
  KEY idx_alias_search (alias_normalized),
  FOREIGN KEY (city_id) REFERENCES cities(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS map_stations (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  city_id BIGINT UNSIGNED NOT NULL,
  label VARCHAR(100) NOT NULL,
  pos_x DECIMAL(5,2) NOT NULL,
  pos_y DECIMAL(5,2) NOT NULL,
  is_primary BOOLEAN NOT NULL DEFAULT FALSE,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  primary_guard TINYINT AS (IF(is_primary = 1, 1, NULL)) VIRTUAL,
  UNIQUE KEY uq_station_label (city_id, label),
  UNIQUE KEY uq_station_primary (city_id, primary_guard),
  FOREIGN KEY (city_id) REFERENCES cities(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS api_providers (
  id SMALLINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  code VARCHAR(40) NOT NULL UNIQUE,
  name VARCHAR(100) NOT NULL UNIQUE,
  priority SMALLINT UNSIGNED NOT NULL UNIQUE,
  cache_ttl_sec INT UNSIGNED NOT NULL DEFAULT 600,
  daily_quota INT UNSIGNED NOT NULL DEFAULT 100000,
  status ENUM('ok','warn','down') NOT NULL DEFAULT 'ok',
  avg_latency_ms INT UNSIGNED NULL,
  CHECK (cache_ttl_sec > 0),
  CHECK (daily_quota > 0)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS weather_snapshots (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  city_id BIGINT UNSIGNED NOT NULL,
  provider_id SMALLINT UNSIGNED NOT NULL,
  weather_code VARCHAR(20) NOT NULL,
  condition_text VARCHAR(140) NOT NULL,
  temp_c DECIMAL(4,1) NOT NULL,
  feels_like_c DECIMAL(4,1) NOT NULL,
  humidity TINYINT UNSIGNED NULL,
  wind_kmh DECIMAL(5,1) NULL,
  gust_kmh DECIMAL(5,1) NULL,
  uv_index DECIMAL(3,1) NULL,
  rain_chance TINYINT UNSIGNED NULL,
  rain_mm DECIMAL(6,2) NULL,
  aqi SMALLINT UNSIGNED NULL,
  pressure_hpa SMALLINT UNSIGNED NULL,
  observed_at DATETIME NOT NULL,
  UNIQUE KEY uq_snapshot_slot (city_id, provider_id, observed_at),
  KEY idx_snapshot_time (city_id, observed_at),
  FOREIGN KEY (city_id) REFERENCES cities(id) ON DELETE CASCADE,
  FOREIGN KEY (provider_id) REFERENCES api_providers(id) ON DELETE RESTRICT,
  CHECK (humidity IS NULL OR humidity <= 100),
  CHECK (rain_chance IS NULL OR rain_chance <= 100)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS weather_forecasts (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  city_id BIGINT UNSIGNED NOT NULL,
  granularity ENUM('hourly','daily') NOT NULL,
  target_time DATETIME NOT NULL,
  weather_code VARCHAR(20) NOT NULL,
  temp_max_c DECIMAL(4,1) NOT NULL,
  temp_min_c DECIMAL(4,1) NULL,
  rain_chance TINYINT UNSIGNED NULL,
  rain_mm DECIMAL(6,2) NULL,
  UNIQUE KEY uq_forecast_slot (city_id, granularity, target_time),
  FOREIGN KEY (city_id) REFERENCES cities(id) ON DELETE CASCADE,
  CHECK (rain_chance IS NULL OR rain_chance <= 100)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS manual_overrides (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  city_id BIGINT UNSIGNED NOT NULL,
  override_temp_c DECIMAL(4,1) NOT NULL,
  override_condition VARCHAR(140) NOT NULL,
  expires_at DATETIME NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  active_guard TINYINT AS (IF(is_active = 1, 1, NULL)) VIRTUAL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_override_active (city_id, active_guard),
  FOREIGN KEY (city_id) REFERENCES cities(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS alert_rules (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(120) NOT NULL UNIQUE,
  metric VARCHAR(32) NOT NULL,
  `operator` ENUM('>=','>','<=','<','=') NOT NULL,
  threshold_value DECIMAL(8,2) NOT NULL,
  severity ENUM('info','warn','err') NOT NULL,
  is_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  UNIQUE KEY uq_alert_rule_logic (metric, `operator`, threshold_value)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS weather_alerts (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  city_id BIGINT UNSIGNED NULL,
  rule_id BIGINT UNSIGNED NULL,
  title VARCHAR(180) NOT NULL,
  message TEXT NOT NULL,
  severity ENUM('info','warn','err') NOT NULL,
  scope_label VARCHAR(120) NOT NULL,
  view_count INT UNSIGNED NOT NULL DEFAULT 0,
  starts_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  expires_at DATETIME NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  KEY idx_alert_active (is_active, expires_at),
  FOREIGN KEY (city_id) REFERENCES cities(id) ON DELETE SET NULL,
  FOREIGN KEY (rule_id) REFERENCES alert_rules(id) ON DELETE SET NULL,
  CHECK (expires_at IS NULL OR expires_at > starts_at)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS api_error_logs (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  provider_id SMALLINT UNSIGNED NOT NULL,
  error_code VARCHAR(24) NOT NULL,
  detail TEXT NOT NULL,
  fallback_action VARCHAR(120) NULL,
  occurred_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_api_error_time (provider_id, occurred_at),
  FOREIGN KEY (provider_id) REFERENCES api_providers(id) ON DELETE RESTRICT
) ENGINE=InnoDB;

-- Hồ sơ cá nhân hóa chỉ lưu thông tin hiển thị.
CREATE TABLE IF NOT EXISTS user_profiles (
  id CHAR(36) PRIMARY KEY DEFAULT (UUID()),
  display_name VARCHAR(120) NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS user_preferences (
  user_id CHAR(36) PRIMARY KEY,
  default_city_id BIGINT UNSIGNED NULL,
  theme_mode ENUM('light','dark') NOT NULL DEFAULT 'dark',
  unit_temp ENUM('c','f') NOT NULL DEFAULT 'c',
  unit_wind ENUM('kmh','mph') NOT NULL DEFAULT 'kmh',
  unit_rain ENUM('mm','in') NOT NULL DEFAULT 'mm',
  notify_alerts BOOLEAN NOT NULL DEFAULT TRUE,
  notify_morning BOOLEAN NOT NULL DEFAULT TRUE,
  notify_uv BOOLEAN NOT NULL DEFAULT FALSE,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES user_profiles(id) ON DELETE CASCADE,
  FOREIGN KEY (default_city_id) REFERENCES cities(id) ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS user_favorites (
  user_id CHAR(36) NOT NULL,
  city_id BIGINT UNSIGNED NOT NULL,
  sort_order INT NOT NULL DEFAULT 0,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (user_id, city_id),
  FOREIGN KEY (user_id) REFERENCES user_profiles(id) ON DELETE CASCADE,
  FOREIGN KEY (city_id) REFERENCES cities(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS user_recent_views (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id CHAR(36) NOT NULL,
  city_id BIGINT UNSIGNED NOT NULL,
  viewed_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_recent_user_city (user_id, city_id),
  KEY idx_recent_user_time (user_id, viewed_at),
  FOREIGN KEY (user_id) REFERENCES user_profiles(id) ON DELETE CASCADE,
  FOREIGN KEY (city_id) REFERENCES cities(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS weather_feedbacks (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  city_id BIGINT UNSIGNED NOT NULL,
  message TEXT NOT NULL,
  status ENUM('pending','resolved') NOT NULL DEFAULT 'pending',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_feedback_city_status (city_id, status),
  FOREIGN KEY (city_id) REFERENCES cities(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS cms_tips (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  condition_expr VARCHAR(160) NOT NULL,
  tip_text VARCHAR(500) NOT NULL,
  is_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  UNIQUE KEY uq_cms_tip (condition_expr, tip_text(255))
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS feature_flags (
  `key` VARCHAR(64) PRIMARY KEY,
  name VARCHAR(120) NOT NULL,
  description TEXT NULL,
  is_enabled BOOLEAN NOT NULL DEFAULT FALSE,
  rollout_pct TINYINT UNSIGNED NOT NULL DEFAULT 100,
  CHECK (rollout_pct <= 100)
) ENGINE=InnoDB;
