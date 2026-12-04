# Khắc phục audit — cập nhật auth ngày 29/11/2026

Phần auth được đối chiếu lại với source backend hiện tại: JSON/Bearer, refresh một lần, không có cookie transport hoặc recovery. Nội dung dưới đây thay thế các giả định cookie/recovery của bản ghi ngày 07/11/2026.

| Mục  | Thay đổi                                                                                                         |
| ---- | ---------------------------------------------------------------------------------------------------------------- |
| 1    | Kiểm tra user/session trước dispatch/retry và khi callback hoàn tất.                                             |
| 2    | Refresh một lần theo BE; marker fingerprint trước dispatch ngăn replay khi mất phản hồi hoặc đóng tab.           |
| 3    | Tách snapshot đã persist khỏi memory; lỗi ghi không đưa phiên cũ trở lại sau refresh/logout.                     |
| 4    | Request deadline 20 giây, chờ khóa 30 giây.                                                                      |
| 5, 9 | Navigation intent chung chặn redirect hold/login/checkout khi bắt đầu rời trang, kể cả route lazy chưa tải xong. |
| 6    | Upload giữ user/session; component remount khi đổi phiên; callback/cleanup kiểm tra ownership.                   |
| 7    | Restore có nguyên nhân lỗi và nút đăng nhập lại; không refresh thiếu Web Locks.                                  |
| 8    | Checkout bắt buộc đọc mới booking/payment thành công trước chuyển sang SePay.                                    |
| 10   | Hold journal theo fingerprint, dùng chung nhiều tab và khóa đọc/tạo, không ghi đè A bằng B.                      |
| 11   | Ảnh cập nhật invalidate court detail, list và owned views.                                                       |
| 12   | Chuẩn hóa format toàn repo; chạy lại quality gate.                                                               |
| 13   | Cặp token JSON lưu localStorage; API dùng Bearer, credentials=omit; bỏ cookie transport.                         |
| 14   | Schema runtime booking/payment/court/upload; sai contract trả INVALID_RESPONSE.                                  |
| 15   | Refetch khi focus; query giao dịch staleTime=0, payment-result giữ deadline riêng.                               |
| 16   | Title theo trang, focus main/hash, ScrollRestoration; smooth scroll tôn trọng reduced motion.                    |
| 17   | CSS dùng weight 400/700 đúng asset.                                                                              |
| 18   | Utility ngày chuyển xuống shared; feature không import router singleton; cập nhật kiến trúc/auth.                |

## Áp dụng

Thay đổi auth lần này chỉ ở sports-booking-fe, bám contract backend hiện tại. Không cần triển khai thêm cookie/recovery ở BE.

Login/refresh trả cặp token qua JSON; API bảo vệ dùng Authorization Bearer. Refresh không gửi Authorization, X-Auth-Transport hay Idempotency-Key. Fetch không gửi cookie credentials. Placeholder cookie cũ bị từ chối; người dùng đăng nhập lại.

Backend dùng refresh token một lần và thu hồi mọi phiên nếu phát hiện reuse. Mọi lỗi sau dispatch refresh đều xóa phiên local và yêu cầu đăng nhập lại; không có thời gian recovery. Marker fingerprint được lưu trước dispatch và chỉ xóa sau khi cặp token mới được persist thành công. Marker từ protocol recovery cũ cũng được kiểm tra để không replay token chưa rõ kết quả.

Nếu storage từ chối ghi, memory không bị ghi đè bằng phiên cũ. Refresh cần lưu marker trước gửi; không lưu được thì báo lỗi, không xoay token. Không bảo đảm đồng bộ tab khi storage/Web Locks bị cấm.

## Kiểm chứng

Các ca auth hiện tại kiểm tra JSON/Bearer, không refresh khi 403, refresh đồng thời, mất phản hồi/timeout/5xx, marker sau reload, storage lỗi trước dispatch, migration marker cũ và logout với access token hết hạn. Browser tests kiểm tra chia sẻ phiên, refresh tuần tự và đăng xuất giữa tab.

Test FE dùng phản hồi mock theo contract, không xác nhận tích hợp backend deploy thật. Các con số kiểm thử và khẳng định BE cookie/recovery trong bản ghi cũ không phải bằng chứng cho backend hiện tại. Xem `docs/verification.md` cho kết quả kiểm tra mới nhất.
