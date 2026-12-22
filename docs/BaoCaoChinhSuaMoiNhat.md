# Báo cáo chỉnh sửa mới nhất — Nói Mỗi Ngày

## 1. Thương hiệu và điều hướng
- Đổi tên sản phẩm thành My Daily English.
- Thêm nguồn thương hiệu `src/config/brand.ts`.
- Sắp xếp điều hướng theo kiểu TID cho người dùng cá nhân.
- Thêm hub Luyện Speaking và chuyển hướng route cũ bằng `Navigate ... replace`.

## 2. Nhắc nhở và Google Calendar
- Thêm kho dữ liệu `mydailyenglish_reminders_v1`.
- Thêm trang `/cai-dat/nhac-nho`.
- Hỗ trợ 3 mức:
  - A: link Thêm vào Google Calendar.
  - B: xuất file `.ics`.
  - C: kết nối trực tiếp Google Calendar API (tùy chọn).
- Thêm thông báo trong trình duyệt khi app đang mở.
- Sự kiện lịch chỉ chứa tiêu đề chung, giờ và link quay lại app.

## 3. Bảo mật backend
- Kiểm tra JWT header `alg`/`typ`.
- Kiểm tra CORS, Google audience/payload.
- Giới hạn kích thước payload.
- Kiểm tra dữ liệu sao lưu.

## 4. Thiết kế
- Đồng bộ hệ màu học thuật (navy/giấy/brass).
- Bổ sung token ngữ nghĩa còn thiếu từ Stitch design system.

## 5. Kiểm tra
- `npm test`: 80/80 pass.
- `npm run build`: thành công.
- `npx tsc --noEmit`: chỉ còn 3 lỗi unused import có sẵn.

## 6. Triển khai
- Web đã deploy: https://noi-moi-ngay1.thanhanvu797.workers.dev
- Đã đẩy lên GitHub main.