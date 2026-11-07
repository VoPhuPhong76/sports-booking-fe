# Trang kết quả thanh toán và polling

## Callback URL

Route FE: `/payments/result?paymentId=<uuid>`.
BE tự thêm/thay `paymentId` vào ba return URL khi ký checkout. Cập nhật cấu hình BE:

```text
SEPAY_SUCCESS_URL=https://<frontend-host>/payments/result
SEPAY_ERROR_URL=https://<frontend-host>/payments/result
SEPAY_CANCEL_URL=https://<frontend-host>/payments/result
```

Có thể có query phụ như `outcome=success|error|cancel`, nhưng FE không dùng chúng để
kết luận kết quả. Chỉ payment/booking đọc từ BE quyết định nội dung hiển thị.
Không có secret SePay trong VITE env và không thay đổi các URL đã được BE ký ở phía FE.

## Luồng đọc

1. Route dùng ProtectedRoute cho CUSTOMER/PROVIDER/ADMIN. Chờ khôi phục session;
   nếu cần login thì giữ nguyên path/query để quay lại đúng paymentId.
2. Chỉ chấp nhận đúng một paymentId dạng UUID. Thiếu/sai/trùng parameter hiển thị
   liên kết không hợp lệ và không gọi API đọc tài nguyên tài chính.
3. Một lượt kiểm tra gọi `GET /payments/{id}`, rồi `GET /bookings/{payment.bookingId}`.
   Kiểm tra ID response và tài khoản giữa hai request, không ghép nhầm giao dịch/booking.
4. Nếu kết quả còn chờ, đọc lại sau 3 giây, tối đa 60 giây từ khi bắt đầu cửa sổ kiểm tra.
5. Dừng tự động khi kết quả rõ, cần review/UNKNOWN, có lỗi đọc hoặc hết thời gian.
   Nút Kiểm tra lại mở một cửa sổ mới theo thao tác người dùng.

Mỗi lượt dùng chung deadline/AbortSignal cho cả hai request. Request đang treo bị abort
khi hết budget; hủy query khi rời trang/logout cũng hủy các request liên quan.
Giới hạn cũng kết thúc việc chờ refresh token dùng chung mà không hủy refresh của các request khác.
Không có retry tự động riêng ngoài polling, không tự refetch vì reconnect/focus,
và không polling khi tab không ở foreground. Thời gian tab ẩn vẫn tính trong budget.

## Cách hiển thị kết quả

| Dữ liệu BE                                                    | Hiển thị / quyết định                                                            |
| ------------------------------------------------------------- | -------------------------------------------------------------------------------- |
| Payment SUCCEEDED và booking CONFIRMED/COMPLETED              | Thành công; dừng polling                                                         |
| Payment PENDING, booking vẫn chờ hoặc snapshot chưa đồng nhất | Đang xác minh; tiếp tục trong budget                                             |
| UNKNOWN hoặc transaction REVIEW_REQUIRED                      | Cần kiểm tra; dừng polling, không tự thanh toán thêm                             |
| Đã thu tiền nhưng booking CANCELLED/EXPIRED                   | Đã ghi nhận thanh toán, booking không còn hiệu lực; không báo đặt sân thành công |
| Payment/booking CANCELLED hoặc EXPIRED                        | Hiển thị hai trạng thái riêng; dừng, không suy luận đã hoàn tiền                 |
| Payment đọc được nhưng booking lỗi                            | Giữ trạng thái/số tiền đã nhận; báo chưa tải được booking, cho kiểm tra lại      |
| Hết 60 giây mà vẫn chờ                                        | Chưa có kết quả cuối cùng; không tự gán FAILED/EXPIRED                           |
| Lỗi 404/ngoài phạm vi                                         | Không tìm thấy thanh toán có thể truy cập bằng tài khoản/liên kết này            |

Trang có số tiền, trạng thái payment/booking, mã đặt sân, mốc thanh toán,
tóm tắt hoàn tiền nếu có và thời gian cập nhật gần nhất. Chỉ có thao tác đọc lại
hoặc mở chi tiết booking; không tạo/resume payment từ một redirect.

Deadline hold đã qua không tự chứng minh giao dịch thất bại: IPN trả đúng hạn có thể
vẫn đang được xử lý trong grace của BE. Polling vẫn có giới hạn 60 giây và không gia hạn hold.

## Cache và lifecycle

- Query tổng hợp dùng key `payment-result / userId / paymentId / round`, tách khỏi cache PaymentResponse.
- Đổi paymentId/tài khoản remount flow; query tổng hợp không lưu sau khi rời trang (`gcTime: 0`).
- Snapshot đọc được cập nhật cache payment, payment theo booking và chi tiết booking đúng tài khoản.
  Các list được đánh dấu stale mà không tự tạo vòng refetch thứ hai.
- Kiểm tra session trước/sau request và giữa hai endpoint. Response sau đổi tài khoản không được áp dụng.
- Trong development, StrictMode có thể hủy probe đọc đầu rồi chạy lại. Đây là GET bị hủy,
  không phải một giao dịch mới; kiểm thử không gắn trạng thái thanh toán vào số request probe đó.

## Code và xác minh

- `src/features/payments/result-state.ts`: phân loại trạng thái và kiểm tra paymentId.
- `result-query.ts`: đọc hai tài nguyên, budget, abort, polling, cache và retry thủ công.
- `pages/payment-result-page.tsx`: receipt, trạng thái và điều hướng.
- `result.test.ts`: đọc/abort/ownership/ID/state; `e2e/payment-result.spec.ts`: callback,
  full round trip, login, timeout, dừng polling, lỗi/partial read và viewport 1280/390.

Browser tests dùng mock cho API và toàn bộ origin SePay sandbox, không phát sinh giao dịch thật.
Cần cấu hình URL public hợp lệ và kiểm thử thêm với BE/SePay sandbox thực trước khi sử dụng thật.
