# Thiết lập môi trường frontend

## 1. Công cụ

Node.js 24.14.1 / npm 11 đã có trên máy thiết lập ban đầu.
VS Code mở bằng `code G:\sports-booking-fe`.
Extension gợi ý nằm trong `.vscode/extensions.json`.

Dùng **Git Bash**:

```bash
cd /g/sports-booking-fe
node --version
npm --version
npm ci
cp .env.example .env.local
npm run dev
```

Hoặc **PowerShell**:

```powershell
Set-Location G:\sports-booking-fe
node --version
npm.cmd --version
npm.cmd ci
Copy-Item .env.example .env.local
npm.cmd run dev
```

Không copy đè env của bạn nếu đã cấu hình trước đó.

## 2. Backend local

Giữ backend Spring Boot chạy cổng 8080 ở terminal riêng.
FE dev server chạy http://127.0.0.1:5173, port cố định để phát hiện xung đột rõ ràng.
Vite chuyển tiếp `/api` đến `API_PROXY_TARGET`.

Nếu backend chưa chạy, trang chủ vẫn hiển thị; phần dữ liệu trả thông báo lỗi và nút thử lại.
Không tự sinh dữ liệu sân giả trong ứng dụng.

Kiểm tra thật:

1. Mở FE và chờ danh sách môn từ GET /api/v1/sports.
2. Mở /courts; tìm một tên sân có trong database.
3. Mở chi tiết; kiểm tra ảnh có tải qua proxy.
4. Đăng nhập bằng tài khoản đã xác minh, xem /account.
5. Dùng PROVIDER xem /provider.
6. Reload /account để kiểm tra restore refresh token.
7. Đăng xuất rồi mở /account, phải chuyển sang /login.

## 3. API contract

Request dùng `apiRequest<T>`, chỉ truyền đường dẫn dưới base API:

```ts
const data = await apiRequest<User>('/users/me', { signal })
const result = await apiRequest<TokenResponse>('/auth/login', {
  method: 'POST',
  json: { email, password },
  auth: false,
})
```

Trả về `data` đã bỏ envelope. Error dùng `ApiError` có status, code, fieldErrors.
204 trả undefined. AbortSignal được chuyển tiếp.
Upload dùng FormData ở tùy chọn body; không tự đặt Content-Type cho FormData.
Binary dùng apiBlob.

API công khai truyền `auth: false` để không gửi JWT không cần thiết.
Không dùng fetch rải rác trong component; đặt endpoint trong feature/api.ts.

## 4. Deploy static

Build: `npm ci && npm run build`. Thư mục deploy: `dist`.

Ví dụ nguyên tắc Nginx (thay backend thực, cấu hình TLS riêng):

```nginx
location /api/ {
    proxy_pass http://spring-backend:8080;
    proxy_set_header Host $host;
    proxy_set_header X-Forwarded-Proto $scheme;
}
location / {
    try_files $uri $uri/ /index.html;
}
```

Cấu hình trên giữ nguyên /api/ khi chuyển đến backend.
Đường dẫn ảnh backend trả về là /api/v1/... nên cũng đi qua proxy.
Không publish Vite dev server làm server production.
