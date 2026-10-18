# Git và pull request

## Nhánh

- `main`: base sau khi review.
- `chore/frontend-base`: nhánh thiết lập đầu tiên.
- `feature/<task>`: chức năng mới.
- `fix/<issue>`: sửa lỗi.

Mỗi người làm nhánh riêng, không đẩy trực tiếp vào main.

```bash
git switch main
git pull --ff-only
git switch -c feature/court-search-ui
# sửa code
npm run check
npm run test:e2e
git add <các file của task>
git commit -m "feat(court): add search filters"
git push -u origin feature/court-search-ui
```

Mở PR vào main, mô tả thay đổi/cách test/ảnh UI/giới hạn.
Nhờ thành viên còn lại review; sửa lỗi CI trước khi merge.
Mỗi PR FE thuộc repo FE. PR backend vẫn ở sports-booking-be.

## Repository của dự án

Remote: https://github.com/VoPhuPhong76/sports-booking-fe

Repo được tạo riêng tư. Chủ repo có thể mời thành viên trong Settings > Collaborators.

Nhánh main ban đầu chứa cấu hình Git tối thiểu; base React nằm ở PR từ
chore/frontend-base vào main. Review và merge PR trước khi các thành viên tạo nhánh mới
từ main. Trong lúc PR chưa merge, có thể checkout chore/frontend-base để xem/chạy base.

```bash
git clone https://github.com/VoPhuPhong76/sports-booking-fe.git
cd sports-booking-fe
git switch chore/frontend-base
npm ci
cp .env.example .env.local
npm run dev
```

## Trước khi commit

Không commit node_modules, dist, .env.local, token, mật khẩu hoặc ảnh kiểm thử.
package-lock.json phải được commit cùng package.json.
Dùng npm ci ở máy mới/CI; dùng npm install khi thay dependency.
Các cảnh báo LF/CRLF sẽ được chuẩn hóa bởi .gitattributes; source dùng LF.
