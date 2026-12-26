# React + Vite

## Vị trí khi mở trang

Ứng dụng ưu tiên định vị thiết bị nếu trình duyệt đã cấp quyền. Nếu chưa có
quyền hoặc định vị thất bại, trình duyệt gọi [IPWhois](https://ipwhois.io/documentation)
để ước lượng thành phố theo IP. Dịch vụ nhận địa chỉ IP của kết nối.
Nếu không tra được, ứng dụng dùng Hà Nội. Nút “Vị trí của tôi” vẫn cho phép
người dùng chủ động yêu cầu quyền định vị.

Với tọa độ mới do thiết bị cấp quyền cung cấp, trình duyệt gọi
[BigDataCloud](https://www.bigdatacloud.com/docs/article/fair-use-policy-for-free-client-side-reverse-geocoding-api)
để tìm tên khu vực. Dịch vụ nhận tọa độ và IP của kết nối. Khi tra cứu thất bại,
Weatherly giữ nhãn “Vị trí của tôi”.

## Bản đồ CARTO

Để dùng Dark Matter và Positron cho radar, lấy khóa tại
[CARTO Basemaps](https://carto.com/basemaps/apikey/) và đặt
`VITE_CARTO_API_KEY` trong `.env.local` trước khi chạy Vite hoặc build.
Khóa này được trình duyệt sử dụng khi tải tile trực tiếp từ CARTO.
Khi chưa có khóa hoặc CARTO không tải được, bản đồ dùng OSM dự phòng.

This template provides a minimal setup to get React working in Vite with HMR and some Oxlint rules.

Currently, two official plugins are available:

- [@vitejs/plugin-react](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react) uses [Oxc](https://oxc.rs)
- [@vitejs/plugin-react-swc](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react-swc) uses [SWC](https://swc.rs/)

## React Compiler

The React Compiler is not enabled on this template because of its impact on dev & build performances. To add it, see [this documentation](https://react.dev/learn/react-compiler/installation).

## Expanding the Oxlint configuration

If you are developing a production application, we recommend using TypeScript with type-aware lint rules enabled. Check out the [TS template](https://github.com/vitejs/vite/tree/main/packages/create-vite/template-react-ts) for information on how to integrate TypeScript and Oxlint's TypeScript related rules in your project.
