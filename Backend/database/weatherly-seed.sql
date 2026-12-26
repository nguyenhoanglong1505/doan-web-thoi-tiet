-- Chạy sau weatherly-weather.sql. Không ghi đè dữ liệu đã có.
USE weatherly;

INSERT IGNORE INTO api_providers (code, name, priority, cache_ttl_sec, daily_quota)
VALUES
  ('open-meteo', 'Open-Meteo', 1, 600, 100000),
  ('openweather', 'OpenWeather', 2, 600, 50000),
  ('aqicn', 'AQICN Air Quality', 3, 900, 25000);

INSERT IGNORE INTO cities (slug, name, country, latitude, longitude, timezone, sort_order)
VALUES
  ('ha-noi', 'Hà Nội', 'Việt Nam', 21.028500, 105.854200, 'Asia/Ho_Chi_Minh', 1),
  ('tp-ho-chi-minh', 'TP. Hồ Chí Minh', 'Việt Nam', 10.823100, 106.629700, 'Asia/Ho_Chi_Minh', 2),
  ('da-nang', 'Đà Nẵng', 'Việt Nam', 16.054400, 108.202200, 'Asia/Ho_Chi_Minh', 3),
  ('hai-phong', 'Hải Phòng', 'Việt Nam', 20.844900, 106.688100, 'Asia/Ho_Chi_Minh', 4),
  ('da-lat', 'Đà Lạt', 'Việt Nam', 11.940400, 108.458300, 'Asia/Ho_Chi_Minh', 5),
  ('tokyo', 'Tokyo', 'Nhật Bản', 35.676200, 139.650300, 'Asia/Tokyo', 6),
  ('singapore', 'Singapore', 'Singapore', 1.352100, 103.819800, 'Asia/Singapore', 7),
  ('seoul', 'Seoul', 'Hàn Quốc', 37.566500, 126.978000, 'Asia/Seoul', 8);
