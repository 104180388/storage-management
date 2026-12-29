INSERT INTO categories (name, code, description) VALUES
('Văn học', 'CAT-VH', 'Tiểu thuyết, truyện ngắn, văn học Việt Nam và nước ngoài'),
('Kinh tế & Quản trị', 'CAT-KT', 'Sách quản trị doanh nghiệp, tài chính, khởi nghiệp'),
('Công nghệ thông tin', 'CAT-CNTT', 'Lập trình, kiến trúc hệ thống, khoa học máy tính'),
('Kỹ năng sống', 'CAT-KNS', 'Phát triển bản thân, tư duy, giao tiếp'),
('Thiếu nhi', 'CAT-TN', 'Truyện tranh, sách giáo dục và kiến thức cho trẻ em');

INSERT INTO suppliers (name, phone, email, address, tax_code) VALUES
('Công ty Cổ phần Phát hành Sách Fahasa', '02838225798', 'nhaphang@fahasa.vn', '60-62 Lê Lợi, Quận 1, TP. Hồ Chí Minh', '0304132047'),
('Công ty TNHH Văn hóa & Truyền thông Nhã Nam', '02435146876', 'supply@nhanam.vn', '59 Đỗ Quang, Cầu Giấy, Hà Nội', '0101645526'),
('Công ty Cổ phần Sách Alpha (Alpha Books)', '02437226234', 'kinhdoanh@alphabooks.vn', '176 Thái Hà, Đống Đa, Hà Nội', '0101606020'),
('Nhà Phân Phối Sách Công Nghệ TechBook VN', '02839104567', 'orders@techbook.vn', '123 Nguyễn Đình Chiểu, Quận 3, TP. Hồ Chí Minh', '0312987654');

INSERT INTO books (isbn_13, sku, title, author, category_id, shelf_location, stock_quantity, min_stock_level, unit_price, version, is_deleted) VALUES
('9786041000018', 'BK-VH-001', 'Cho Tôi Xin Một Vé Đi Tuổi Thơ', 'Nguyễn Nhật Ánh', 1, 'A1-01', 42, 15, 65000.00, 0, FALSE),
('9786041000025', 'BK-VH-002', 'Mắt Biếc', 'Nguyễn Nhật Ánh', 1, 'A1-02', 8, 15, 78000.00, 0, FALSE),
('9786041000032', 'BK-VH-003', 'Nhà Giả Kim', 'Paulo Coelho', 1, 'A2-01', 55, 20, 59000.00, 0, FALSE),
('9786041000049', 'BK-KT-001', 'Tư Duy Nhanh Và Chậm', 'Daniel Kahneman', 2, 'B1-01', 12, 12, 145000.00, 0, FALSE),
('9786041000056', 'BK-KT-002', 'Từ Tốt Đến Vĩ Đại', 'Jim Collins', 2, 'B1-02', 26, 10, 120000.00, 0, FALSE),
('9780132350884', 'BK-IT-001', 'Clean Code: A Handbook of Agile Software Craftsmanship', 'Robert C. Martin', 3, 'C1-01', 6, 10, 320000.00, 0, FALSE),
('9780134685991', 'BK-IT-002', 'Effective Java (3rd Edition)', 'Joshua Bloch', 3, 'C1-02', 19, 8, 380000.00, 0, FALSE),
('9786041000063', 'BK-KNS-001', 'Đắc Nhân Tâm', 'Dale Carnegie', 4, 'D1-01', 64, 25, 58000.00, 0, FALSE),
('9786041000070', 'BK-KNS-002', 'Thói Quen Nguyên Tử (Atomic Habits)', 'James Clear', 4, 'D1-02', 4, 15, 112000.00, 0, FALSE),
('9786041000087', 'BK-TN-001', 'Dế Mèn Phiêu Lưu Ký', 'Tô Hoài', 5, 'E1-01', 35, 12, 48000.00, 0, FALSE),
('9786041000094', 'BK-TN-002', 'Hoàng Tử Bé', 'Antoine de Saint-Exupéry', 5, 'E1-02', 9, 10, 52000.00, 0, FALSE),
('9786041000100', 'BK-KT-003', 'Tâm Lý Học Về Tiền', 'Morgan Housel', 2, 'B2-01', 28, 10, 108000.00, 0, FALSE);
