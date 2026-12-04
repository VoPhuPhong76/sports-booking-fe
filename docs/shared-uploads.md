# Upload ảnh dùng chung

Backend tương ứng: PR court của `hcyk268/sports-booking-be`, thiết kế tại
`docs/shared-r2-uploads.md`. Frontend không chứa khóa R2 hoặc SDK AWS.

## Sử dụng

`ImageUploader` trong `src/shared/uploads` chỉ biết scope và callback; không import feature.
Ví dụ module sân truyền purpose `COURT_IMAGE`, resourceId là UUID sân, callback gọi
`POST /provider/courts/{id}/images` với uploadId đã được backend xác minh.

Module mới dùng cùng component, đăng ký UploadPolicy tương ứng ở backend và thay callback.
Hiện shared hỗ trợ PNG/JPEG tối đa 5 MiB; các loại file khác cần mở rộng backend trước.

Luồng: POST /uploads → PUT file thẳng R2 → POST /uploads/{id}/complete → callback attach.
Progress, timeout, abort và retry ở shared. Nếu verify/attach lỗi mạng, thử lại dùng upload
cũ thay vì PUT lại file. Chọn lại file tạo lượt mới và hủy lượt cũ chưa attach.

R2 là một đích HTTP riêng: PUT/GET có ký sẵn không đi qua API client có JWT.
Chỉ chấp nhận URL HTTPS dưới hostname R2; không gửi cookie, Bearer hoặc secret của ứng dụng.
Không log URL ký sẵn hoặc lưu chúng làm URL bền vững trong database/frontend.

## Giao diện court

Đăng nhập PROVIDER → Sân của tôi → Quản lý ảnh.
Có upload, chọn ảnh đại diện, xóa ảnh và xem ảnh sân nháp đã kiểm tra quyền.
Owner API cấp read grant 60 giây; shared readImage tải file không có JWT.
Ảnh local legacy dùng endpoint content cũ nếu access không có url.
Blob URL xem trước được revoke khi thay dữ liệu/unmount.

Backend cần bật R2 và CORS có đúng origin frontend (mặc định http://127.0.0.1:5173).
API được gọi trực tiếp qua subdomain BE, không qua Vite proxy. Bucket R2 cũng cần CORS riêng cho origin FE khi PUT/GET có ký sẵn; CORS backend không thay thế CORS bucket. Không cần khóa R2 trong VITE_*.

## Kiểm tra

`npm run check` và `npm run test:e2e`.
Browser tests mock API/R2 để chạy độc lập với tài khoản Cloudflare. Cần thử R2 thật sau
khi có cấu hình, gồm preflight CORS, PUT, complete, attach, đọc ảnh và xóa.
