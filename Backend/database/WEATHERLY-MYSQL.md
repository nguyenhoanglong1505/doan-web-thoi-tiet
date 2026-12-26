# Weatherly trên MySQL

Yêu cầu MySQL 8.0.16 trở lên. Hai file `weatherly-weather.sql` và
`weatherly-seed.sql` tạo cơ sở dữ liệu riêng tên `weatherly` và dữ liệu
địa điểm, nguồn thời tiết mẫu. Chạy file cấu trúc trước, file mẫu sau.

Trong MySQL Workbench, mở và thực thi lần lượt hai file. Hoặc trong MySQL
Command Line Client, sau khi kết nối, chạy:

~~~sql
SOURCE D:/du-an-du-bao-thoi-tiet/Backend/database/weatherly-weather.sql;
SOURCE D:/du-an-du-bao-thoi-tiet/Backend/database/weatherly-seed.sql;
SHOW TABLES FROM weatherly;
~~~

Schema bao gồm địa điểm, trạm, quan trắc, dự báo, nguồn dữ liệu, ghi đè
thời tiết, cảnh báo, phản hồi, nội dung, cờ tính năng và hồ sơ hiển thị,
tùy chọn, địa điểm yêu thích, lịch sử xem. Các bảng tài khoản,
phiên, phân quyền và nhật ký quản trị chưa được tạo trong bộ file này.

Database `weather_app` hiện có và cấu hình backend không bị thay đổi.
Backend chưa được chuyển sang schema `weatherly`. Các hạn mức nguồn mẫu
cần được điều chỉnh theo gói dịch vụ thực tế.
