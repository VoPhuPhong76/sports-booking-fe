# Kết quả kiểm tra base frontend

Kiểm tra local trong phiên thiết lập ngày 15/10/2026, Node.js 24.14.1 / npm 11.11.0.

- npm run check: đạt formatting, lint không warning, TypeScript strict, unit/component tests và production build.
- 12 unit/component tests đạt: API client, refresh đồng thời, phiên cũ sau logout, auth/role guard và helpers.
- 6 kịch bản Playwright Chromium đạt: tìm/xem sân, đăng nhập và khôi phục phiên, provider,
  mobile/404, thử lại khi API lỗi, đồng bộ form khi Back trên trình duyệt.
- Đã xem ảnh giao diện desktop/mobile; trang chủ không tràn ngang ở kích thước kiểm tra.
- npm audit khi cài dependency báo 0 lỗ hổng.

## Phạm vi

Browser tests dùng API mock theo contract backend, không xác nhận tích hợp server thật.
Lần kiểm tra proxy local nhận HTTP 502 và backend cổng 8080 không phản hồi; cần khởi động
backend rồi kiểm tra đăng nhập, danh sách sân, chi tiết và ảnh với dữ liệu thật.

GitHub Actions có cấu hình chạy lại các kiểm tra khi mở PR vào main. Kết quả local ở trên
không thay thế trạng thái workflow trên GitHub.
