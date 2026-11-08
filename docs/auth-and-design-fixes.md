# Khắc phục audit — 07/11/2026

| Mục  | Thay đổi                                                                                                               |
| ---- | ---------------------------------------------------------------------------------------------------------------------- |
| 1    | Kiểm tra user/session trước dispatch/retry và khi callback hoàn tất.                                                   |
| 2    | BE Idempotency-Key + Lua atomic lưu kết quả refresh mã hóa AES-GCM; phục hồi trong 120 giây, FE retry tối đa 110 giây. |
| 3    | Tách snapshot đã persist khỏi memory; lỗi ghi không đưa phiên cũ trở lại sau refresh/logout.                           |
| 4    | Request deadline 20 giây, chờ khóa 30 giây.                                                                            |
| 5, 9 | Navigation intent chung chặn redirect hold/login/checkout khi bắt đầu rời trang, kể cả route lazy chưa tải xong.       |
| 6    | Upload giữ user/session; component remount khi đổi phiên; callback/cleanup kiểm tra ownership.                         |
| 7    | Restore có nguyên nhân lỗi và nút đăng nhập lại; không refresh thiếu Web Locks.                                        |
| 8    | Checkout bắt buộc đọc mới booking/payment thành công trước chuyển sang SePay.                                          |
| 10   | Hold journal theo fingerprint, dùng chung nhiều tab và khóa đọc/tạo, không ghi đè A bằng B.                            |
| 11   | Ảnh cập nhật invalidate court detail, list và owned views.                                                             |
| 12   | Chuẩn hóa format toàn repo; chạy lại quality gate.                                                                     |
| 13   | Cookie HttpOnly cho refresh; access memory; storage chỉ metadata trong protocol mới.                                   |
| 14   | Schema runtime booking/payment/court/upload; sai contract trả INVALID_RESPONSE.                                        |
| 15   | Refetch khi focus; query giao dịch staleTime=0, payment-result giữ deadline riêng.                                     |
| 16   | Title theo trang, focus main/hash, ScrollRestoration; smooth scroll tôn trọng reduced motion.                          |
| 17   | CSS dùng weight 400/700 đúng asset.                                                                                    |
| 18   | Utility ngày chuyển xuống shared; feature không import router singleton; cập nhật kiến trúc/auth.                      |

## Áp dụng

Có thay đổi ở cả sports-booking-fe và sports-booking-be. Cần build/restart BE mới trước khi thử FE. Binary BE cũ chưa có cookie/recovery. Không tự restart dịch vụ đang dùng trong quá trình sửa code.

Production dùng HTTPS, reverse proxy cùng origin `/api/v1`, giữ đúng Host/scheme. Cookie HttpOnly, SameSite=Lax, Secure ngoài loopback; cookie phiên không đặt Max-Age khi login. API JSON legacy vẫn hoạt động để migration/client khác.

Sau 110 giây kể từ refresh chưa rõ kết quả, FE yêu cầu đăng nhập lại, không tiếp tục replay token có thể đã dùng. Recovery BE hết hiệu lực sau 120 giây, bị thay thế ở rotation kế tiếp và không còn sau logout/revoke. Không cam kết giữ phiên vô hạn khi mất mạng.

Nếu storage từ chối ghi, memory không bị ghi đè bằng phiên cũ. Refresh cần lưu operation trước gửi; không lưu được thì báo lỗi, không xoay token. Không bảo đảm đồng bộ tab khi storage/Web Locks bị cấm.

## Kiểm chứng

Các ca mới: sai tài khoản, storage lỗi, mất phản hồi refresh, recovery quá hạn, cookie nhiều tab, journal A/B, checkout khi route lazy đang tải và khi lần đọc xác minh lỗi. Backend kiểm thử với Redis container riêng, không dùng Redis dữ liệu ứng dụng.

- `npm run check`: format, lint, typecheck, 74 unit test và production build đạt.
- Playwright Chrome: toàn bộ 100 E2E đạt.
- BE: `AuthSessionServiceTest`, `AuthServiceTest`, 3 test cookie controller và 7 test recovery/Redis đạt; không skip các test mới.
- Chưa chạy giao dịch SePay thật và chưa restart backend đang phục vụ người dùng.
