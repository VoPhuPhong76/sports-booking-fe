# Tạo checkout và chuyển sang SePay

## Hành vi đã tích hợp

Trang `/bookings/:id` có nút Thanh toán qua SePay cho CUSTOMER sở hữu booking
`HELD`/`PENDING_PAYMENT` chưa qua `holdExpiresAt`. Phần thanh toán phải đọc thành công
trước khi cho thao tác; provider/admin chỉ xem dữ liệu trong phạm vi BE cho phép.

1. Khách chọn phương thức: để SePay cho chọn, `BANK_TRANSFER` hoặc `NAPAS_BANK_TRANSFER`.
   Lựa chọn mặc định gửi JSON `{}`. Không gửi giá, currency, merchant hoặc return URL từ FE.
2. `POST /bookings/{id}/payments` gửi `Idempotency-Key` của thao tác.
3. BE trả PaymentCheckoutResponse và chuyển booking sang `PENDING_PAYMENT`.
4. FE kiểm tra session, deadline và read model mới nhất sau cache invalidation.
   Nếu payment đã thành công, booking đã đổi trạng thái hoặc cần review thì dừng chuyển trang.
5. FE tạo form hidden, giữ nguyên thứ tự/tên/giá trị fields và dùng native form submit
   với POST, UTF-8, `application/x-www-form-urlencoded`, target `_self`.
6. Browser chuyển sang SePay sandbox/production theo action do BE trả về.

Form không gửi bearer token sang gateway. Chỉ hai action của SePay hiện được BE sử dụng
được chấp nhận; dữ liệu form được kiểm tra runtime trước khi gắn vào DOM. FE không ký lại,
tính lại hoặc render fields bằng HTML string.

## Retry và checkout đã tồn tại

- Khi GET payment cho biết checkout còn tiếp tục được, nút Tiếp tục thanh toán gọi
  `POST /payments/{id}/checkout` không body/key để lấy form đã lưu.
- Timeout/5xx hoặc request còn xử lý giữ nguyên method/key; không tự retry POST.
  Sau lỗi, FE đọc lại booking/payment. Nếu đã có checkout eligible thì thao tác tiếp theo dùng resume.
- Key/request gần nhất được lưu theo user/booking trong sessionStorage; reload cùng
  method và cùng attempt context dùng lại key. Khi storage bị chặn, component vẫn giữ operation trong memory.
- Attempt mới chỉ được đề xuất khi lần trước FAILED/CANCELLED có gateway order ID/status
  và không còn attempt active/review. Context attempt cũ làm key mới khác key của lần đã thất bại.
- Kết quả UNKNOWN, transaction REVIEW_REQUIRED, đã thanh toán, booking terminal hoặc quá hạn
  đều chặn checkout. BE kiểm tra lại điều kiện tại POST, nên lỗi 409 vẫn được xử lý bằng refresh và thông báo.
- Signed fields không được lưu vào storage. Rời trang hoặc logout khi API đang chạy
  không tự chuyển sang SePay khi response đến muộn. Back từ gateway refetch eligibility;
  không tự submit hoặc tạo attempt mới.

## Cấu hình BE để chạy sandbox

Không cần thêm SePay secret vào VITE env. Cấu hình phía BE:

```text
SEPAY_ENABLED=true
SEPAY_ENVIRONMENT=SANDBOX
SEPAY_MERCHANT_ID=<merchant sandbox>
SEPAY_SECRET_KEY=<secret sandbox>
SEPAY_SUCCESS_URL=https://<frontend-host>/payments/result
SEPAY_ERROR_URL=https://<frontend-host>/payments/result
SEPAY_CANCEL_URL=https://<frontend-host>/payments/result
```

Các URL cần hợp lệ và truy cập được trong môi trường gateway đang dùng.
BE tự thêm `paymentId` vào return URL. Trang kết quả đọc payment/booking và kiểm tra lại
mỗi 3 giây trong tối đa 60 giây; xem [payment-result.md](payment-result.md).
Tên URL success/error/cancel không phải bằng chứng đã thu tiền.

Việc xác nhận thanh toán/booking nằm ở IPN và worker BE. FE không gọi IPN,
không xác nhận booking dựa trên việc submit form, và không tự gia hạn hold.

## Code và kiểm tra

- `src/features/payments/components/booking-checkout.tsx`: điều phối thao tác từ trang booking.
- `checkout-operation.ts`: lưu/khôi phục request và idempotency key.
- `checkout-policy.ts`: chọn create/resume/blocked và kiểm tra trước handoff.
- `sepay-form.ts`: validate và submit form native.
- `checkout.test.ts`, `e2e/checkout.spec.ts`: policy, key, raw fields, native POST/navigation,
  double click, reload/retry, khôi phục attempt, lỗi gateway/form, role/deadline/review và điều hướng.

Browser tests chặn action SePay bằng mock: không gọi gateway thật hoặc phát sinh thu tiền.
Đã kiểm tra giao diện desktop/mobile; chưa thực hiện giao dịch sandbox thực với BE/SePay.
