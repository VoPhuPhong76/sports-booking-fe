# Tài liệu và video tham khảo

Kiểm tra tài liệu trong phiên thiết lập ngày 15/10/2026.
Không có chuẩn duy nhất bắt buộc cho toàn bộ ứng dụng React; base này được chọn theo
kiến trúc backend Spring Boot REST hiện tại.

## Tài liệu chính thức

- React — Build a React app from Scratch:
  https://react.dev/learn/build-a-react-app-from-scratch
  React có hướng dẫn dùng Vite, routing và thư viện tải dữ liệu cho SPA.
- Vite — Getting Started:
  https://vite.dev/guide/
- React Router — Installation / Picking a Mode:
  https://reactrouter.com/start/declarative/installation
  https://reactrouter.com/start/modes
- TanStack Query — Quick Start:
  https://tanstack.com/query/latest/docs/framework/react/quick-start
- Vitest — Getting Started:
  https://vitest.dev/guide/

## YouTube

- dcode — How To Setup Your First React + TypeScript Project With Vite:
  https://www.youtube.com/watch?v=RbZyQWOEmD0
  Video xuất bản 12/06/2024, dùng để tham khảo thao tác khởi tạo.
  Các phiên bản thư viện trong repo lấy từ template/package thực tại lúc setup,
  không sao chép phiên bản cũ trong video.

Đã tìm và kiểm tra thông tin trang video; không tuyên bố xem toàn bộ nội dung video.

## Quyết định

Dùng Vite React TypeScript để FE độc lập BE; React Router định tuyến, Query quản lý server data.
Giữ native fetch và CSS để giảm dependency và dễ giải thích với nhóm.
Dùng Oxlint vì template create-vite hiện tại tạo sẵn cấu hình này; không cài đồng thời
ESLint chỉ để trùng nhiệm vụ.
Bổ sung form validation, tests và CI để base có ví dụ làm việc thay vì chỉ trang Vite demo.
