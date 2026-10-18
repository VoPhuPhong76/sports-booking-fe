## Nội dung

Thiết lập repository frontend ReactJS cho đồ án đặt sân thể thao.

### Base

- React + TypeScript strict + Vite.
- React Router, lazy route, auth/role guard, 403/404.
- API client đúng response Spring Boot, error mapping, cancellation, refresh token một lần
  cho request đồng thời; chống khôi phục phiên cũ sau logout.
- Query provider, feature API/query/types, reusable UI, responsive styles.
- Form đăng nhập dùng React Hook Form/Zod.
- Trang mẫu: home, tìm sân, chi tiết, tài khoản, danh sách sân của provider.
- Env example/dev proxy, EditorConfig, Prettier, Oxlint, toolchain version/lockfile.
- Unit/component tests, Playwright smoke tests, GitHub Actions CI, PR template và tài liệu.

## Cách kiểm tra

- npm ci
- npm run check
- npx playwright install chromium
- npm run test:e2e
- npm run dev -> http://127.0.0.1:5173
- Backend local cổng 8080 để thử API thật.

## Kết quả local

- Format, lint, strict typecheck và build: đạt.
- 12 unit/component tests và 6 Playwright Chromium tests: đạt.
- Xem thêm `docs/verification.md`; API thật cần backend chạy ở cổng 8080.

## Giới hạn

- Đây là base, chưa triển khai toàn bộ giao diện các FC của SRS.
- E2E dùng mock contract; cần kiểm tra API thật riêng.
- Refresh token hiện dùng sessionStorage theo API JWT hiện có; production cookie cần
  phối hợp thay đổi BE.
- Deploy SPA cần history fallback và reverse proxy API/CORS phù hợp.
