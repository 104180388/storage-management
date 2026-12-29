# Hệ thống Quản lý Kho hàng Nhà sách (Bookstore WMS)

Hệ thống Quản lý Kho hàng Nhà sách theo kiến trúc **Hybrid Monolith — API First**, sử dụng **Spring Boot 3.5** làm lõi Backend phục vụ song song hai tầng giao diện:
- **React 18 SPA** (`bookstore-warehouse-frontend`): giao diện quản trị đầy đủ (Dashboard biểu đồ, Quản lý Sách & Thẻ kho, Phiếu Nhập/Xuất, Kiểm kê & Điều chỉnh, Báo cáo Slow-moving/Giá vốn, Quản trị Thể loại, Nhà cung cấp và Tài khoản RBAC) qua REST API `/api/v1/**` (JWT Access + Refresh Token).
- **Spring MVC + Thymeleaf + jQuery/AJAX** (`/admin/**` và `/ajax/**`): trang tra cứu nhanh ISBN tại quầy, gợi ý tự động (autocomplete), cập nhật nhanh vị trí kệ qua AJAX và in chứng từ kho chuẩn A4 — sử dụng Session Stateful + `X-CSRF-TOKEN`.

> **Lưu ý thiết kế**: Thông tin **Nhà xuất bản (Publisher)** đã được loại bỏ hoàn toàn khỏi cơ sở dữ liệu, API và giao diện theo yêu cầu nghiệp vụ kho.

---

## Kiến trúc & Công nghệ chính

| Thành phần | Công nghệ |
| --- | --- |
| Backend Core | Spring Boot 3.5.16 (Java 21 target, tương thích JDK 21/25), Maven Wrapper (`mvnw`) |
| Security | Spring Security 6 — **Dual `SecurityFilterChain`**: `@Order(1)` `/api/**` (Stateless JWT + CORS) và `@Order(2)` `/**` (Session + Form Login + CSRF) |
| Data Access | Spring Data JPA (Hibernate 6), Flyway (`V1__init_schema.sql`, `V2__seed_master_data.sql`), `PESSIMISTIC_WRITE` (`SELECT ... FOR UPDATE`), `@Version` (Optimistic Lock), `@EntityGraph` |
| Database | MySQL 8.0 (`InnoDB`, `utf8mb4_unicode_ci`) chạy qua Docker Compose (cổng `3307`) |
| Frontend SPA | React 18, Vite 6, React Router 6, Axios (JWT Interceptor + tự động Refresh Token), Recharts, Lucide Icons |
| Frontend MVC | Thymeleaf + Spring Security Extras + WebJars jQuery 3.7.1 + AJAX (`X-CSRF-TOKEN`) |

---

## Tài khoản đăng nhập mẫu

| Vai trò | Tên đăng nhập | Mật khẩu | Quyền hạn chính |
| --- | --- | --- | --- |
| `ROLE_ADMIN` | `admin` | `admin123` | Toàn quyền (bao gồm quản trị tài khoản và xóa mềm đầu sách) |
| `ROLE_MANAGER` | `manager` | `manager123` | Thêm/sửa danh mục, tạo/duyệt/hủy phiếu kho & kiểm kê, xem thẻ kho & báo cáo |
| `ROLE_STAFF` | `staff` | `staff123` | Xem tồn kho, cập nhật nhanh vị trí kệ, tạo phiếu `PENDING`, tạo yêu cầu kiểm kê |

---

## Hướng dẫn khởi chạy bằng Docker Compose (Trọn bộ 3 service)

Chạy toàn bộ **MySQL 8.0 + Spring Boot Backend + React SPA (Nginx)** chỉ với 1 lệnh từ thư mục gốc dự án (không cần cài Java/Maven/Node trên máy):
```powershell
docker compose up -d --build
```
- **React SPA (Quản trị chính)**: `http://localhost:5173`
- **Spring MVC + jQuery (Quầy tra cứu & In phiếu)**: `http://localhost:8080/admin/login`
- **REST API**: `http://localhost:8080/api/v1/**`
- **MySQL 8.0**: `localhost:3307` (`bookstore_wms`, user `wms_user`, password `wms_password`)

Dừng toàn bộ container:
```powershell
docker compose down
```

---

## Hướng dẫn khởi chạy cục bộ (Local Development)

### 1. Chỉ khởi chạy MySQL 8.0 bằng Docker Compose
Từ thư mục gốc dự án:
```powershell
docker compose up -d mysql
```
MySQL 8.0 sẽ chạy ở `localhost:3307` (`bookstore_wms`, user `wms_user`, password `wms_password`).

### 2. Khởi chạy Backend (Spring Boot + Spring MVC)
```powershell
cd bookstore-warehouse-backend
.\mvnw.cmd spring-boot:run
```
- REST API: `http://localhost:8080/api/v1/**`
- Giao diện quầy Spring MVC + jQuery: `http://localhost:8080/admin/login` (sau khi đăng nhập chuyển vào `/admin/quick-check`)

### 3. Khởi chạy Frontend React SPA
```powershell
cd bookstore-warehouse-frontend
npm install
npm run dev
```
- Truy cập giao diện quản trị React SPA tại: `http://localhost:5173`

---

## Kiểm thử tự động (Unit, Security & Concurrency Testcontainers)

Chạy toàn bộ bộ kiểm thử backend (yêu cầu Docker Desktop đang bật để chạy Testcontainers MySQL 8.0):
```powershell
cd bookstore-warehouse-backend
.\mvnw.cmd test
```
Bộ test bao gồm:
- `StockTransactionServiceTest`: Unit test JUnit 5 + Mockito (từ chối xuất âm kho, chặn sửa phiếu đã duyệt/hủy, kiểm tra độ lệch kiểm kê, kiểm tra check-digit ISBN-13).
- `SecurityMatrixIntegrationTest`: kiểm tra Dual `SecurityFilterChain` (JWT 401/Login/Refresh, ma trận RBAC `STAFF`/`MANAGER`/`ADMIN`, bảo vệ Session & `X-CSRF-TOKEN` trên `/ajax/books/**`, `409 Conflict` trùng ISBN & `400 Bad Request` sai ISBN-13).
- `StockConcurrencyIntegrationTest`: mô phỏng 10 luồng xuất kho đồng thời trên cùng 1 đầu sách tồn 5 cuốn bằng `ExecutorService` + `CountDownLatch` trên MySQL 8.0 thật — đảm bảo chính xác 5 luồng thành công, 5 luồng bị chặn, tồn cuối bằng 0 (không âm kho).
