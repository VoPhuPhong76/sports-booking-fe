# Chọn lịch và xem booking

## Các trang đã tích hợp

| Route                                   | Người dùng                  | Hành vi                                                                                            |
| --------------------------------------- | --------------------------- | -------------------------------------------------------------------------------------------------- |
| `/courts/:id?date=YYYY-MM-DD&slots=...` | Public                      | Đọc lịch/giá, chọn tối đa 20 slot, đăng nhập CUSTOMER rồi tạo hold                                 |
| `/bookings`                             | CUSTOMER                    | Danh sách của tôi; lọc status/date, phân trang 20 item; bộ lọc theo URL/Back                       |
| `/bookings/:id`                         | CUSTOMER / PROVIDER / ADMIN | Đọc chi tiết theo quyền BE, sân/slots, tiền snapshot, hạn giữ chỗ, trạng thái thanh toán/hoàn tiền |
| `/payments/result?paymentId=<uuid>`     | CUSTOMER / PROVIDER / ADMIN | Kết quả thanh toán từ BE; polling có giới hạn, kiểm tra lại thủ công và mở chi tiết booking        |

Provider/admin đã có danh sách quản lý booking/payment theo scope BE;
xem [lịch sử và quản lý](payment-management.md).

## Chọn ngày và giữ chỗ

1. `GET /courts/{id}/availability?date=...` là public, không gửi bearer token.
   Response gồm giá, `available` và `unavailableReason`; không dùng schedule để suy ra chỗ trống.
2. Ngày/giờ dùng Việt Nam (Asia/Ho_Chi_Minh, GMT+7), khớp BOOKING_ZONE_ID mặc định.
   Nếu BE đổi timezone, cần thống nhất lại phần lịch FE.
3. Slot đã đặt (`BOOKED`), đang giữ chỗ (`HELD`), chờ thanh toán (`PENDING_PAYMENT`),
   đã bắt đầu (`PAST`), đóng cửa (`CLOSED`) hoặc thiếu giá (`PRICE_NOT_CONFIGURED`)
   bị vô hiệu hóa và hiện lý do từ BE. Tối đa 20 slot. Availability được tải lại mỗi 30 giây,
   khi quay lại cửa sổ hoặc có mạng trở lại; slot vừa bị chiếm tự loại khỏi lựa chọn và tạm tính.
   Tạo/hủy booking làm hết hạn cache availability của sân liên quan.
4. Đổi ngày xóa lựa chọn slot cũ. Ngày và lựa chọn được giữ trên URL để quay lại sau login.
   Đăng nhập xong cần bấm Đặt sân; không tự phát sinh booking.
5. Tạo hold dùng một key cho một payload. Key gần nhất được giữ trong sessionStorage
   theo user/court và fingerprint của lựa chọn; retry/reload cùng lựa chọn dùng lại key.
   Khi storage không khả dụng, retry trong cùng trang vẫn dùng operation trong memory.
6. Trong lúc gửi hoặc chưa rõ kết quả, khóa chỉnh sửa và cho retry operation cũ;
   không tự retry mutation. Slot conflict xóa lựa chọn, tải lại lịch và yêu cầu chọn lại.
7. Success chuyển tới `/bookings/{id}`. Tổng tiền trang chi tiết lấy từ BookingResponse,
   không lấy từ tạm tính của bộ chọn lịch.

Sau khi giữ chỗ thành công, FE lưu thêm ID booking cùng khóa của thao tác.
Khi chọn lại đúng khung giờ, FE đọc trạng thái booking đó. Với lượt đã hủy, hết hạn
hoặc hoàn tất, FE tạo khóa mới. Với lượt còn hiệu lực, FE dùng lại khóa để tránh đặt trùng.
Nếu chưa nhận được phản hồi tạo lượt, FE thử lại bằng khóa cũ. Nếu BE trả về lượt
đã kết thúc, FE tải lại lịch và yêu cầu người dùng bấm Đặt sân để tạo lượt mới.

## Danh sách và chi tiết

- Status/date/page là query parameters. Date filter cho phép ngày quá khứ để xem lịch sử.
- Trang chi tiết đọc booking trước, sau đó đọc sân và payment theo booking.
  API payment lỗi không làm mất chi tiết booking; mỗi khu vực có retry riêng.
- Đếm ngược không tự sửa trạng thái booking. Hết deadline hiển thị hết thời gian thanh toán;
  trạng thái thực vẫn lấy từ BE vì worker/grace có thể cập nhật sau.
- Nút Cập nhật trạng thái refetch cả booking và payment; chưa bật polling.
- Payment status, giao dịch cần review và tóm tắt hoàn tiền được hiển thị riêng;
  không suy luận đã hoàn tiền chỉ từ việc booking bị hủy.
- Lỗi 404 của booking hiển thị trạng thái không tìm thấy, không suy đoán tài nguyên của người khác.
- Đã có tạo/resume checkout và chuyển sang SePay từ trang chi tiết; xem [checkout-sepay.md](checkout-sepay.md).
- Trang kết quả SePay đã có polling giới hạn 60 giây; xem [payment-result.md](payment-result.md).
- Đã có hủy booking với lý do và xác nhận; xem [booking-actions.md](booking-actions.md).
  ADMIN đã có đối soát và quản lý hoàn tiền; xem [luồng hoàn chỉnh và thông báo](booking-payment-notifications.md).

## Kiểm tra

```powershell
npm.cmd run lint
npm.cmd run typecheck
npm.cmd run test
npm.cmd run build
# Khi dùng Chrome đã cài trên máy thay cho Chromium do Playwright tải:
$env:PLAYWRIGHT_CHANNEL = 'chrome'
npm.cmd run test:e2e -- --workers=2
```

Browser tests mock response theo contract, gồm đăng nhập/giữ lựa chọn, exact slots,
retry giữ key qua reload, conflict, giới hạn 20 slot, lọc/phân trang/Back, role guard,
404, lỗi schedule/payment và refresh cả booking/payment. Có screenshot và kiểm tra
tràn ngang ở 1280px và 390px. Chưa kiểm thử tích hợp với BE/SePay đang chạy.
