# Weatherly

Ứng dụng dự báo thời tiết React/Vite, giao diện dựa trên bản thiết kế Weatherly và đề xuất v2.0.

## Chạy ứng dụng

Mở terminal thứ nhất để chạy Node.js

~~~powershell
cd Backend
npm install
npm run dev
~~~

Mở terminal thứ hai từ thư mục gốc để chạy giao diện

~~~powershell
cd Frontend
npm install
npm run dev
~~~

Mở địa chỉ Vite hiển thị trong terminal. Vite chuyển các yêu cầu /api đến Node.js ở cổng 3000. Có thể đổi địa chỉ bằng biến WEATHER_BACKEND_URL.

## Chạy chung bằng Docker

Docker Compose chạy MySQL, Backend và Frontend trong cùng một stack. Các thiết bị
truy cập cùng địa chỉ của máy chủ sẽ dùng chung Backend và database.

~~~powershell
docker compose up --build -d
~~~

Mở `http://localhost:3000` trên máy chủ. Thiết bị khác trong cùng mạng có thể
mở `http://<địa-chỉ-máy-chủ>:3000`. Cổng MySQL chỉ dùng trong mạng Docker.

Database được giữ trong volume `mysql_data` và cache thời tiết trên đĩa được
giữ trong volume `weather_cache` khi container dừng hoặc được tạo lại.
Lệnh `docker compose down -v` sẽ xóa cả hai volume dữ liệu này.
Các file SQL trong `Backend/database/` (`schema.sql`, `weatherly-weather.sql`,
`weatherly-seed.sql`) được nạp tự động theo thứ tự khi volume MySQL mới được
khởi tạo lần đầu.

React lấy dự báo, tìm kiếm, AQI, lịch sử, radar và bản đồ qua /api/data trên backend. Backend gọi các nguồn dữ liệu và lưu cache trên đĩa tại Backend/.data/weather-cache. Có thể đổi thư mục bằng WEATHER_CACHE_DIR.

Cache tồn tại sau khi khởi động lại Node.js. Khi nguồn tạm gián đoạn, backend có thể trả bản đã lưu trong thời hạn cho phép. Trình duyệt vẫn giữ bản sao gần nhất để xem offline.

## Kiểm tra và tạo bản phát hành

~~~powershell
cd Frontend
npm run lint
npm test
npm run build
npm run preview
~~~

Bản production hỗ trợ cài đặt PWA và lưu giao diện để xem offline sau lần truy cập đầu tiên. Trình duyệt cần hỗ trợ service worker và chạy trên localhost hoặc HTTPS.

Sau khi build, Node.js phục vụ cả Frontend/dist tại http://localhost:3000 khi chạy Backend.

## Tính năng giao diện

- Tổng quan với cảnh SVG theo thời tiết và giờ địa phương, dự báo theo giờ và ngày.
- Tìm kiếm, định vị theo quyền trình duyệt, yêu thích, lịch sử tìm kiếm và so sánh thành phố.
- Biểu đồ nhiệt độ, mưa, gió, UV; lịch sử tái phân tích 30 ngày, radar RainViewer và bản đồ OpenStreetMap.
- Gợi ý hoạt động, đánh giá kế hoạch theo dự báo, cảnh báo theo ngưỡng và chi tiết AQI.
- Chế độ sáng/tối/theo hệ thống, đơn vị, Việt/Anh, bố cục thu gọn và sắp xếp thẻ.
- Xuất ảnh PNG, sao chép liên kết thành phố và giao diện thích ứng với màn hình nhỏ.
- Quản trị thử nghiệm lưu địa điểm, cảnh báo, gợi ý và tùy chọn tính năng trong trình duyệt.

## Phạm vi vận hành

Quản trị hiện lưu bằng localStorage, dành cho bản thử nghiệm trên một trình duyệt. Đồng bộ tài khoản đa thiết bị, thông báo đẩy, nhắc sự kiện tự động, quản lý nhà cung cấp và số liệu vận hành tập trung cần triển khai ở máy chủ. Cảnh báo theo ngưỡng là gợi ý từ dữ liệu mô hình, không thay thế cảnh báo chính thức.

Radar dùng dữ liệu quá khứ do RainViewer cung cấp và phụ thuộc vùng phủ. Dự báo 15 phút có thể được nội suy từ dữ liệu theo giờ. Xem điều kiện sử dụng của nhà cung cấp trước khi triển khai thương mại.

Thư mục Backend và compose.yaml giữ cấu hình dự án MySQL hiện có. Cache dữ liệu thời tiết được lưu trên đĩa riêng với MySQL.

## Backend hiện có

Từ thư mục gốc, chạy MySQL bằng lệnh docker compose up -d. Mở Backend/database/schema.sql trong DBeaver và chạy để tạo các bảng ban đầu nếu cần.

Sao chép Backend/.env.example thành Backend/.env, sau đó chạy:

~~~powershell
cd Backend
npm install
npm run dev
~~~

Điểm kiểm tra kết nối cơ sở dữ liệu là http://localhost:3000/api/health.

Chạy kiểm thử backend bằng npm test trong thư mục Backend.
