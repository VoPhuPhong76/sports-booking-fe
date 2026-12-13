# Widget trợ lý Sân Việt

Widget dùng chung trong `AppProviders`, có ở giao diện khách hàng, chủ sân và quản trị.
Mở bằng nút **Trợ lý Sân Việt** góc dưới phải. Khách chưa đăng nhập thấy lời mời
đăng nhập; API riêng tư chỉ được gọi khi có phiên hợp lệ và widget được mở.
Không cần biến môi trường hoặc dependency mới; dùng `VITE_API_BASE_URL` hiện có.

## Đối chiếu module AI backend

Contract được đối chiếu với `sports-booking-be/docs/api/modules/ai-api.md`, DTO,
controller và các facade booking/payment trong backend cùng workspace.

| Endpoint dưới `/api/v1/ai`         | Tích hợp                                                                          |
| ---------------------------------- | --------------------------------------------------------------------------------- |
| POST `/chat/stream`                | JSON POST + Bearer, tiến trình công cụ và kết quả cuối                            |
| POST `/chat`                       | Khôi phục khi mất sự kiện đầu hoặc stream chưa khả dụng, giữ nguyên UUID/nội dung |
| GET `/conversations`               | Danh sách phân trang 20 hội thoại                                                 |
| GET `/conversations/{id}`          | Kiểm tra metadata và khả năng truy cập hội thoại                                  |
| GET `/conversations/{id}/messages` | Phân trang transcript, sắp xếp sequence tăng dần, gộp ID trùng                    |
| GET `/runs/{id}`                   | Khôi phục kết quả, trạng thái lỗi và đề xuất khi mở lịch sử hoặc mất stream       |
| GET `/actions/{id}`                | Trạng thái hiện tại, hạn dùng và biên nhận thực thi                               |
| POST `/actions/{id}/confirm`       | Sau thao tác xem và xác nhận rõ ràng của CUSTOMER                                 |
| POST `/actions/{id}/reject`        | Từ chối đề xuất đang chờ                                                          |

Stream backend không phát từng token. UI hiển thị “Đang chạy” với ba chấm chuyển động, sau đó
hiển thị phản hồi đã lưu. `tool.completed` không được coi là giao dịch thành công.
`FAILED`, `CANCELLED`, `run.snapshot` và mọi trạng thái action được đọc từ payload,
kể cả khi HTTP trả 200. Đề xuất có thể tồn tại trong run thất bại và vẫn được hiển thị.

## Mất kết nối, hủy chờ và thử lại

- Mỗi đầu vào mới có một UUID. Không tự thay UUID khi thử lại.
- SSE parser xử lý UTF-8 chia byte, CR/LF/CRLF, comments heartbeat, nhiều dòng data,
  nhiều frame trong một chunk và giới hạn kích thước; AI cho phép frame tối đa 1 MiB.
- Sự kiện cuối kết thúc đọc ngay. EOF chưa có sự kiện cuối không đồng nghĩa thành công.
- Có run ID thì khôi phục bằng GET; mất sự kiện đầu thì POST REST cùng UUID và nội dung.
- Snapshot còn chạy được kiểm tra mỗi 2 giây, tối đa 90 lần trong một lượt khôi phục.
  Lịch sử cũng chỉ tự polling trong 3 phút; có nút cập nhật thủ công sau đó.
- Stream có giới hạn chờ 190 giây. Request mở kết nối và REST dùng deadline 20 giây
  từ API client. Không tự retry lỗi admission 400/403/409/429.
- **Dừng chờ phản hồi** hủy đọc ở trình duyệt. Backend không có endpoint hủy run;
  run có thể tiếp tục. Thu gọn widget vẫn giữ lượt chờ đang chạy.
- Yêu cầu chưa rõ kết quả được giữ trong sessionStorage theo user ID + session ID,
  gồm UUID, nội dung và ID đã nhận, để khôi phục sau reload trong cùng tab.
  Không lưu transcript dài hạn ở frontend. Đăng xuất/đổi phiên xóa bản chờ cũ.
- Trong lúc yêu cầu chưa rõ kết quả, composer bị khóa. Có thể kiểm tra lại hoặc
  chủ động bắt đầu hội thoại khác; việc này không hủy run cũ. Run đã biết có thể
  xem lại qua lịch sử. Nếu bỏ yêu cầu chưa nhận được ID, UUID khôi phục được bỏ theo.
- Lỗi giới hạn 20 tin/ngày, stream quá tải, hội thoại bận, không có quyền, không tồn tại,
  dữ liệu sai và đổi phiên có thông báo tiếng Việt. Refresh Bearer dùng chung cơ chế
  single-flight/Web Locks của hệ thống; token không được đưa vào URL.

## Xác nhận nghiệp vụ

Thẻ hiển thị đề xuất gốc: sân/mã đặt, slot, số tiền/tiền tệ, phương thức,
lý do hủy, lưu ý và thời hạn. CUSTOMER cần bấm **Xem và xác nhận**, sau đó
**Xác nhận thực hiện**. API decision chỉ nhận action ID qua đường dẫn, không gửi
giá, slot, actor hoặc idempotency key từ UI. Không xác nhận bằng nội dung chat.

Thẻ tải trạng thái hiện tại trước khi cho xác nhận; lỗi đọc hoặc hết hạn khóa thao tác.
Mất phản hồi decision sẽ đọc lại thẻ và giữ hướng quyết định cũ, tránh gửi quyết định
ngược khi chưa rõ kết quả. EXPIRED/STALE/FAILED hướng người dùng chuẩn bị đề xuất mới.
Cache booking/payment được làm mới sau decision thành công.

Biên nhận HELD hiển thị giữ chỗ đang chờ thanh toán. Hủy đặt không tự hoàn tiền.
PAYMENT_CHECKOUT hiển thị thanh toán đã chuẩn bị và liên kết đến trang payment hiện có;
trang đó dùng POST `/payments/{id}/checkout` và luồng SePay hiện có để tiếp tục.
Widget không tự mở cổng thanh toán hoặc coi việc tạo checkout là đã thanh toán.

## UI và kiểm tra

Màu, font, radius và shadow dùng token có sẵn. Panel responsive theo `100dvh`,
textarea 16px trên mobile, hỗ trợ safe area, giảm chuyển động, label, focus và Escape.
Đây là dialog không modal; không khóa điều hướng phần còn lại của trang.
Enter gửi, Shift+Enter xuống dòng, không gửi khi IME đang composition.
Nội dung phản hồi là React text, hỗ trợ bold/code đơn giản; không render HTML
hoặc URL do model cung cấp. Tự cuộn chỉ khi người dùng đang ở gần cuối transcript.

```powershell
npx vitest run src/features/ai src/features/notifications/notifications.test.ts
npx playwright test e2e/ai-chat.spec.ts
npm run check
```

Unit/component tests kiểm tra protocol, recovery, hủy, refresh, admission errors,
UUID sau reload, logout, phân trang, xác nhận/từ chối, mất biên nhận và trạng thái cuối.
E2E dùng backend mock theo contract, kiểm tra desktop/mobile, xác nhận và mở lại
lịch sử sau reload. Ảnh nằm ở `test-results/ai-chat-desktop.png` và
`test-results/ai-chat-mobile.png`. Backend/CORS/LLM thật cần được kiểm tra riêng
trong môi trường có tài khoản và dịch vụ đang chạy.
