/* =====================================================================
   TỰ ĐỘNG TÍNH TỒN KHO (tonkho) VÀ DOANH THU - LỢI NHUẬN (doanhthu)
   Database: quanlycuahangvattunongnghiep  (MySQL 8.x / MariaDB 10.x)

   QUY ƯỚC
   - Cột tháng (Namthang / Thang) luôn là ngày mùng 1 của tháng.
   - Doanh thu - lợi nhuận: chỉ tính hóa đơn có TrangThai = 'hoan_thanh'.
   - Trừ kho: theo hàm fn_TinhVaoKho (mặc định cũng là 'hoan_thanh').
   - sanpham.Soluong luôn được trigger đồng bộ = tồn cuối của tháng mới nhất
     trong tonkho. Website KHÔNG nên tự cộng/trừ sanpham.Soluong nữa.
   - Sản phẩm mới: sanpham.Soluong lúc thêm = tồn đầu kỳ của tháng hiện tại.
   - Giá vốn = giá nhập bình quân gia quyền của tất cả phiếu nhập từ đầu
     đến hết tháng đang tính.
   - Lợi nhuận = Doanh thu - (SL bán x giá vốn).
   - cthoadon.ThanhTien tự tính = SlBan x GiaBan x (1 - Giamgia/100).
   ===================================================================== */

USE `quanlycuahangvattunongnghiep`;

DELIMITER $$

/* ---------------------------------------------------------------------
   0. TRẠNG THÁI HÓA ĐƠN NÀO ĐƯỢC TRỪ KHO
      Chỉ sửa tại đây. Mặc định chỉ 'hoan_thanh'. Nếu website trừ kho ngay khi
      đặt hàng, thêm các trạng thái đó vào, ví dụ:
          RETURN IF(p_trangthai IN ('cho_xac_nhan','dang_giao','hoan_thanh'), 1, 0);
      (Doanh thu - lợi nhuận luôn chỉ tính hóa đơn 'hoan_thanh'.)
   --------------------------------------------------------------------- */
DROP FUNCTION IF EXISTS fn_TinhVaoKho$$
CREATE FUNCTION fn_TinhVaoKho(
    p_trangthai VARCHAR(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci)
RETURNS TINYINT DETERMINISTIC NO SQL
BEGIN
    RETURN IF(p_trangthai IN ('hoan_thanh'), 1, 0);
END$$

/* ---------------------------------------------------------------------
   1. TÍNH LẠI TỒN KHO của 1 sản phẩm từ tháng p_thang trở đi
      (tính xong tháng này sẽ tự chuyển sang các tháng sau)
   --------------------------------------------------------------------- */
DROP PROCEDURE IF EXISTS sp_TinhLaiTonKho$$
CREATE PROCEDURE sp_TinhLaiTonKho(
    IN p_masp  VARCHAR(6) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
    IN p_thang DATE)
BEGIN
    DECLARE v_thang DATE;
    DECLARE v_dau, v_nhap, v_ban, v_goc INT;

    -- Đảm bảo tháng đang xét có dòng trong tonkho.
    -- Nếu tháng này sớm hơn dòng đầu tiên của sản phẩm (ghi nhận lùi ngày), dòng mới
    -- kế thừa tồn đầu kỳ gốc của dòng sớm nhất hiện có (không để bằng 0, tránh mất tồn đầu).
    SET v_goc = (SELECT SlBandau FROM tonkho WHERE MaSP = p_masp
                  ORDER BY Namthang LIMIT 1);
    INSERT IGNORE INTO tonkho (Namthang, MaSP, SlBandau)
    VALUES (p_thang, p_masp, IFNULL(v_goc, 0));

    SET v_thang = p_thang;
    WHILE v_thang IS NOT NULL DO
        -- Tồn đầu = tồn cuối của tháng gần nhất trước đó.
        -- Nếu chưa có tháng trước (tháng đầu tiên) thì giữ tồn đầu kỳ đã có.
        SET v_dau = (SELECT SlConlai FROM tonkho
                     WHERE MaSP = p_masp AND Namthang < v_thang
                     ORDER BY Namthang DESC LIMIT 1);
        IF v_dau IS NULL THEN
            SET v_dau = (SELECT SlBandau FROM tonkho
                         WHERE MaSP = p_masp AND Namthang = v_thang);
        END IF;

        SET v_nhap = (SELECT IFNULL(SUM(c.SlNhap), 0)
                      FROM ctpnhap c JOIN pnhap p ON p.MaPN = c.MaPN
                      WHERE c.MaSP = p_masp
                        AND p.Ngaynhap >= v_thang
                        AND p.Ngaynhap <  DATE_ADD(v_thang, INTERVAL 1 MONTH));

        SET v_ban = (SELECT IFNULL(SUM(ct.SlBan), 0)
                     FROM cthoadon ct JOIN hoadon h ON h.MaHD = ct.MaHD
                     WHERE ct.MaSP = p_masp
                       AND fn_TinhVaoKho(h.TrangThai) = 1
                       AND h.Ngaylap >= v_thang
                       AND h.Ngaylap <  DATE_ADD(v_thang, INTERVAL 1 MONTH));

        -- SlConlai do trigger BEFORE UPDATE tự tính
        UPDATE tonkho
           SET SlBandau = v_dau, SlNhap = v_nhap, SlBan = v_ban
         WHERE MaSP = p_masp AND Namthang = v_thang;

        -- sang tháng kế tiếp đã có dòng
        SET v_thang = (SELECT MIN(Namthang) FROM tonkho
                       WHERE MaSP = p_masp AND Namthang > v_thang);
    END WHILE;

    -- Đồng bộ số tồn hiện tại của sản phẩm = tồn cuối của tháng mới nhất trong tonkho
    UPDATE sanpham s
       SET s.Soluong = (SELECT t.SlConlai FROM tonkho t
                         WHERE t.MaSP = p_masp ORDER BY t.Namthang DESC LIMIT 1)
     WHERE s.MaSP = p_masp
       AND EXISTS (SELECT 1 FROM tonkho t2 WHERE t2.MaSP = p_masp);
END$$

/* ---------------------------------------------------------------------
   2. TÍNH LẠI DOANH THU - LỢI NHUẬN của 1 sản phẩm từ tháng p_thang
      (giá vốn bình quân thay đổi khi nhập hàng nên phải tính cả các tháng sau)
   --------------------------------------------------------------------- */
DROP PROCEDURE IF EXISTS sp_TinhLaiDoanhThu$$
CREATE PROCEDURE sp_TinhLaiDoanhThu(
    IN p_masp  VARCHAR(6) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
    IN p_thang DATE)
BEGIN
    DECLARE v_thang DATE;
    DECLARE v_dt, v_giavon DECIMAL(18,2);
    DECLARE v_sl INT;

    SET v_thang = p_thang;
    WHILE v_thang IS NOT NULL DO
        SELECT IFNULL(SUM(ct.ThanhTien), 0), IFNULL(SUM(ct.SlBan), 0)
          INTO v_dt, v_sl
          FROM cthoadon ct JOIN hoadon h ON h.MaHD = ct.MaHD
         WHERE ct.MaSP = p_masp
           AND h.TrangThai = 'hoan_thanh'
           AND h.Ngaylap >= v_thang
           AND h.Ngaylap <  DATE_ADD(v_thang, INTERVAL 1 MONTH);

        -- giá vốn bình quân gia quyền đến hết tháng v_thang
        SELECT IFNULL(SUM(c.SlNhap * c.Gianhap) / NULLIF(SUM(c.SlNhap), 0), 0)
          INTO v_giavon
          FROM ctpnhap c JOIN pnhap p ON p.MaPN = c.MaPN
         WHERE c.MaSP = p_masp
           AND p.Ngaynhap < DATE_ADD(v_thang, INTERVAL 1 MONTH);

        IF v_sl = 0 AND v_dt = 0 THEN
            DELETE FROM doanhthu WHERE Thang = v_thang AND MaSP = p_masp;
        ELSE
            INSERT INTO doanhthu (Thang, MaSP, Doanhthu, Loinhuan)
            VALUES (v_thang, p_masp, v_dt, v_dt - v_sl * v_giavon)
            ON DUPLICATE KEY UPDATE Doanhthu = VALUES(Doanhthu),
                                    Loinhuan = VALUES(Loinhuan);
        END IF;

        -- tháng kế tiếp có doanh thu hoặc có bán hàng
        SET v_thang = (SELECT MIN(m) FROM (
                          SELECT Thang AS m FROM doanhthu WHERE MaSP = p_masp
                          UNION
                          SELECT DATE_SUB(h.Ngaylap, INTERVAL DAYOFMONTH(h.Ngaylap) - 1 DAY)
                            FROM hoadon h JOIN cthoadon ct ON ct.MaHD = h.MaHD
                           WHERE ct.MaSP = p_masp
                             AND h.TrangThai = 'hoan_thanh'
                       ) x WHERE m > v_thang);
    END WHILE;
END$$

/* ---------------------------------------------------------------------
   3. Hàm gộp: cập nhật cả tồn kho lẫn doanh thu cho (sản phẩm, ngày)
   --------------------------------------------------------------------- */
DROP PROCEDURE IF EXISTS sp_CapNhat$$
CREATE PROCEDURE sp_CapNhat(
    IN p_masp VARCHAR(6) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
    IN p_ngay DATE)
BEGIN
    DECLARE v_thang DATE;
    IF p_masp IS NOT NULL AND p_ngay IS NOT NULL THEN
        SET v_thang = DATE_SUB(p_ngay, INTERVAL DAYOFMONTH(p_ngay) - 1 DAY);
        CALL sp_TinhLaiTonKho(p_masp, v_thang);
        CALL sp_TinhLaiDoanhThu(p_masp, v_thang);
    END IF;
END$$

/* Cập nhật mọi sản phẩm của 1 hóa đơn (dùng khi đổi ngày/trạng thái hóa đơn) */
DROP PROCEDURE IF EXISTS sp_CapNhatHoaDon$$
CREATE PROCEDURE sp_CapNhatHoaDon(
    IN p_mahd VARCHAR(20) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
    IN p_ngay DATE)
BEGIN
    DECLARE v_masp VARCHAR(6) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
    SET v_masp = (SELECT MIN(MaSP) FROM cthoadon WHERE MaHD = p_mahd);
    WHILE v_masp IS NOT NULL DO
        CALL sp_CapNhat(v_masp, p_ngay);
        SET v_masp = (SELECT MIN(MaSP) FROM cthoadon WHERE MaHD = p_mahd AND MaSP > v_masp);
    END WHILE;
END$$

/* Cập nhật mọi sản phẩm của 1 phiếu nhập */
DROP PROCEDURE IF EXISTS sp_CapNhatPhieuNhap$$
CREATE PROCEDURE sp_CapNhatPhieuNhap(
    IN p_mapn VARCHAR(8) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
    IN p_ngay DATE)
BEGIN
    DECLARE v_masp VARCHAR(6) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
    SET v_masp = (SELECT MIN(MaSP) FROM ctpnhap WHERE MaPN = p_mapn);
    WHILE v_masp IS NOT NULL DO
        CALL sp_CapNhat(v_masp, p_ngay);
        SET v_masp = (SELECT MIN(MaSP) FROM ctpnhap WHERE MaPN = p_mapn AND MaSP > v_masp);
    END WHILE;
END$$

/* ---------------------------------------------------------------------
   4. TRIGGER TRÊN tonkho: SlConlai luôn = SlBandau + SlNhap - SlBan
      (người dùng có gõ tay cũng bị ghi đè bằng công thức này)
   --------------------------------------------------------------------- */
DROP TRIGGER IF EXISTS trg_tonkho_bi$$
CREATE TRIGGER trg_tonkho_bi BEFORE INSERT ON tonkho FOR EACH ROW
BEGIN
    SET NEW.Namthang = DATE_SUB(NEW.Namthang, INTERVAL DAYOFMONTH(NEW.Namthang) - 1 DAY);
    SET NEW.SlConlai = NEW.SlBandau + NEW.SlNhap - NEW.SlBan;
END$$

DROP TRIGGER IF EXISTS trg_tonkho_bu$$
CREATE TRIGGER trg_tonkho_bu BEFORE UPDATE ON tonkho FOR EACH ROW
BEGIN
    SET NEW.Namthang = DATE_SUB(NEW.Namthang, INTERVAL DAYOFMONTH(NEW.Namthang) - 1 DAY);
    SET NEW.SlConlai = NEW.SlBandau + NEW.SlNhap - NEW.SlBan;
END$$

/* ---------------------------------------------------------------------
   4b. SẢN PHẨM MỚI: Soluong khai báo lúc thêm sản phẩm chính là tồn đầu kỳ
       của tháng hiện tại (không mặc định bằng 0).
   --------------------------------------------------------------------- */
DROP TRIGGER IF EXISTS trg_sanpham_ai$$
CREATE TRIGGER trg_sanpham_ai AFTER INSERT ON sanpham FOR EACH ROW
BEGIN
    INSERT IGNORE INTO tonkho (Namthang, MaSP, SlBandau)
    VALUES (DATE_SUB(CURDATE(), INTERVAL DAYOFMONTH(CURDATE()) - 1 DAY), NEW.MaSP, NEW.Soluong);
END$$

/* ---------------------------------------------------------------------
   5. TRIGGER KHI BÁN HÀNG (cthoadon, hoadon)
   --------------------------------------------------------------------- */
-- Tự tính ThanhTien = SlBan x GiaBan x (1 - Giamgia/100); Giamgia là phần trăm (0-100).
-- Trigger BEFORE chạy trước các trigger AFTER nên doanh thu luôn dùng ThanhTien đúng.
DROP TRIGGER IF EXISTS trg_cthoadon_bi$$
CREATE TRIGGER trg_cthoadon_bi BEFORE INSERT ON cthoadon FOR EACH ROW
BEGIN
    -- Nếu giảm giá bị NULL thì mặc định bằng 0
    IF NEW.Giamgia IS NULL THEN
        SET NEW.Giamgia = 0;
    END IF;

    -- Kiểm tra mức giảm giá hợp lệ
    IF NEW.Giamgia < 0 OR NEW.Giamgia > 100 THEN
        SIGNAL SQLSTATE '45000'
        SET MESSAGE_TEXT = 'Giam gia phai tu 0 den 100';
    END IF;

    -- Tự động tính thành tiền
    SET NEW.ThanhTien = ROUND(NEW.SlBan * NEW.GiaBan * (1 - NEW.Giamgia / 100), 2);
END$$

DROP TRIGGER IF EXISTS trg_cthoadon_bu$$
CREATE TRIGGER trg_cthoadon_bu BEFORE UPDATE ON cthoadon FOR EACH ROW
BEGIN
    -- Nếu giảm giá bị NULL thì mặc định bằng 0
    IF NEW.Giamgia IS NULL THEN
        SET NEW.Giamgia = 0;
    END IF;

    -- Kiểm tra mức giảm giá hợp lệ
    IF NEW.Giamgia < 0 OR NEW.Giamgia > 100 THEN
        SIGNAL SQLSTATE '45000'
        SET MESSAGE_TEXT = 'Giam gia phai tu 0 den 100';
    END IF;

    -- Tự động tính thành tiền
    SET NEW.ThanhTien = ROUND(NEW.SlBan * NEW.GiaBan * (1 - NEW.Giamgia / 100), 2);
END$$

DROP TRIGGER IF EXISTS trg_cthoadon_ai$$
CREATE TRIGGER trg_cthoadon_ai AFTER INSERT ON cthoadon FOR EACH ROW
BEGIN
    CALL sp_CapNhat(NEW.MaSP, (SELECT Ngaylap FROM hoadon WHERE MaHD = NEW.MaHD));
END$$

DROP TRIGGER IF EXISTS trg_cthoadon_au$$
CREATE TRIGGER trg_cthoadon_au AFTER UPDATE ON cthoadon FOR EACH ROW
BEGIN
    CALL sp_CapNhat(OLD.MaSP, (SELECT Ngaylap FROM hoadon WHERE MaHD = OLD.MaHD));
    CALL sp_CapNhat(NEW.MaSP, (SELECT Ngaylap FROM hoadon WHERE MaHD = NEW.MaHD));
END$$

DROP TRIGGER IF EXISTS trg_cthoadon_ad$$
CREATE TRIGGER trg_cthoadon_ad AFTER DELETE ON cthoadon FOR EACH ROW
BEGIN
    CALL sp_CapNhat(OLD.MaSP, (SELECT Ngaylap FROM hoadon WHERE MaHD = OLD.MaHD));
END$$

-- Đổi ngày lập hoặc trạng thái hóa đơn (vd: cho_xac_nhan -> hoan_thanh, hoặc hủy đơn)
DROP TRIGGER IF EXISTS trg_hoadon_au$$
CREATE TRIGGER trg_hoadon_au AFTER UPDATE ON hoadon FOR EACH ROW
BEGIN
    IF NOT (OLD.Ngaylap <=> NEW.Ngaylap) OR NOT (OLD.TrangThai <=> NEW.TrangThai) THEN
        CALL sp_CapNhatHoaDon(NEW.MaHD, OLD.Ngaylap);
        IF OLD.Ngaylap <> NEW.Ngaylap THEN
            CALL sp_CapNhatHoaDon(NEW.MaHD, NEW.Ngaylap);
        END IF;
    END IF;
END$$

-- Xóa hóa đơn: khóa ngoại ON DELETE CASCADE KHÔNG kích hoạt trigger của cthoadon,
-- nên phải tự xóa chi tiết trước để trigger trg_cthoadon_ad chạy.
DROP TRIGGER IF EXISTS trg_hoadon_bd$$
CREATE TRIGGER trg_hoadon_bd BEFORE DELETE ON hoadon FOR EACH ROW
BEGIN
    DELETE FROM cthoadon WHERE MaHD = OLD.MaHD;
END$$

/* ---------------------------------------------------------------------
   6. TRIGGER KHI NHẬP HÀNG (ctpnhap, pnhap)
   --------------------------------------------------------------------- */
DROP TRIGGER IF EXISTS trg_ctpnhap_ai$$
CREATE TRIGGER trg_ctpnhap_ai AFTER INSERT ON ctpnhap FOR EACH ROW
BEGIN
    CALL sp_CapNhat(NEW.MaSP, (SELECT Ngaynhap FROM pnhap WHERE MaPN = NEW.MaPN));
END$$

DROP TRIGGER IF EXISTS trg_ctpnhap_au$$
CREATE TRIGGER trg_ctpnhap_au AFTER UPDATE ON ctpnhap FOR EACH ROW
BEGIN
    CALL sp_CapNhat(OLD.MaSP, (SELECT Ngaynhap FROM pnhap WHERE MaPN = OLD.MaPN));
    CALL sp_CapNhat(NEW.MaSP, (SELECT Ngaynhap FROM pnhap WHERE MaPN = NEW.MaPN));
END$$

DROP TRIGGER IF EXISTS trg_ctpnhap_ad$$
CREATE TRIGGER trg_ctpnhap_ad AFTER DELETE ON ctpnhap FOR EACH ROW
BEGIN
    CALL sp_CapNhat(OLD.MaSP, (SELECT Ngaynhap FROM pnhap WHERE MaPN = OLD.MaPN));
END$$

DROP TRIGGER IF EXISTS trg_pnhap_au$$
CREATE TRIGGER trg_pnhap_au AFTER UPDATE ON pnhap FOR EACH ROW
BEGIN
    IF NOT (OLD.Ngaynhap <=> NEW.Ngaynhap) THEN
        CALL sp_CapNhatPhieuNhap(NEW.MaPN, OLD.Ngaynhap);
        CALL sp_CapNhatPhieuNhap(NEW.MaPN, NEW.Ngaynhap);
    END IF;
END$$

DROP TRIGGER IF EXISTS trg_pnhap_bd$$
CREATE TRIGGER trg_pnhap_bd BEFORE DELETE ON pnhap FOR EACH ROW
BEGIN
    DELETE FROM ctpnhap WHERE MaPN = OLD.MaPN;
END$$

/* ---------------------------------------------------------------------
   7. (TÙY CHỌN) Chuyển tháng: tạo sẵn dòng tồn kho cho tháng mới với
      SlBandau = SlConlai tháng trước, kể cả sản phẩm không phát sinh gì.
   --------------------------------------------------------------------- */
DROP PROCEDURE IF EXISTS sp_TaoTonKhoThang$$
CREATE PROCEDURE sp_TaoTonKhoThang(IN p_thang DATE)
BEGIN
    SET p_thang = DATE_SUB(p_thang, INTERVAL DAYOFMONTH(p_thang) - 1 DAY);
    INSERT IGNORE INTO tonkho (Namthang, MaSP, SlBandau, SlNhap, SlBan)
    SELECT p_thang, t.MaSP, t.SlConlai, 0, 0
      FROM tonkho t
     WHERE t.Namthang = (SELECT MAX(x.Namthang) FROM tonkho x
                          WHERE x.MaSP = t.MaSP AND x.Namthang < p_thang);
END$$

/* Cần bật: SET GLOBAL event_scheduler = ON;  (hoặc event_scheduler=ON trong my.ini) */
DROP EVENT IF EXISTS ev_ChuyenThangTonKho$$
CREATE EVENT ev_ChuyenThangTonKho
    ON SCHEDULE EVERY 1 MONTH STARTS '2027-01-01 00:00:05'
    DO CALL sp_TaoTonKhoThang(CURDATE())$$

/* ---------------------------------------------------------------------
   8. CHẠY MỘT LẦN: khởi tạo tồn đầu kỳ + tính lại toàn bộ dữ liệu cũ
   --------------------------------------------------------------------- */
DROP PROCEDURE IF EXISTS sp_TinhLaiTatCa$$
CREATE PROCEDURE sp_TinhLaiTatCa()
BEGIN
    DECLARE v_masp VARCHAR(6) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
    DECLARE v_thang DATE;

    -- (a) Khởi tạo tồn đầu kỳ: với mỗi sản phẩm chưa có dòng tồn kho nào ở tháng
    --     phát sinh đầu tiên (hoặc trước đó), tạo dòng ở tháng đó. Tồn đầu được suy
    --     ngược từ sanpham.Soluong (số tồn hiện tại):
    --       tồn đầu = Soluong hiện tại + tổng đã bán - tổng đã nhập
    INSERT INTO tonkho (Namthang, MaSP, SlBandau)
    SELECT q.thang, q.MaSP, q.dau
      FROM (SELECT COALESCE(LEAST(b.thang, n.thang), b.thang, n.thang,
                            DATE_SUB(CURDATE(), INTERVAL DAYOFMONTH(CURDATE()) - 1 DAY)) AS thang,
                   s.MaSP,
                   s.Soluong + IFNULL(b.sl, 0) - IFNULL(n.sl, 0) AS dau
              FROM sanpham s
              LEFT JOIN (SELECT ct.MaSP,
                                MIN(DATE_SUB(h.Ngaylap, INTERVAL DAYOFMONTH(h.Ngaylap) - 1 DAY)) AS thang,
                                SUM(ct.SlBan) AS sl
                           FROM cthoadon ct JOIN hoadon h ON h.MaHD = ct.MaHD
                          WHERE fn_TinhVaoKho(h.TrangThai) = 1
                          GROUP BY ct.MaSP) b ON b.MaSP = s.MaSP
              LEFT JOIN (SELECT c.MaSP,
                                MIN(DATE_SUB(p.Ngaynhap, INTERVAL DAYOFMONTH(p.Ngaynhap) - 1 DAY)) AS thang,
                                SUM(c.SlNhap) AS sl
                           FROM ctpnhap c JOIN pnhap p ON p.MaPN = c.MaPN
                          GROUP BY c.MaSP) n ON n.MaSP = s.MaSP) q
     WHERE NOT EXISTS (SELECT 1 FROM tonkho t
                        WHERE t.MaSP = q.MaSP AND t.Namthang <= q.thang);

    -- (a2) Chuẩn hóa ThanhTien dữ liệu cũ (trigger BEFORE UPDATE tự tính lại).
    --      Phải chạy SAU bước (a) để tồn đầu kỳ đã được khởi tạo đúng.
    UPDATE cthoadon SET ThanhTien = ROUND(SlBan * GiaBan * (1 - IFNULL(Giamgia, 0) / 100), 2);

    -- (b) Tính lại tồn kho + doanh thu cho mọi (sản phẩm, tháng đầu tiên)
    SET v_masp = (SELECT MIN(MaSP) FROM sanpham);
    WHILE v_masp IS NOT NULL DO
        SET v_thang = (SELECT MIN(m) FROM (
                          SELECT Namthang AS m FROM tonkho WHERE MaSP = v_masp
                          UNION SELECT Thang FROM doanhthu WHERE MaSP = v_masp
                          UNION SELECT DATE_SUB(h.Ngaylap, INTERVAL DAYOFMONTH(h.Ngaylap) - 1 DAY)
                                  FROM hoadon h JOIN cthoadon ct ON ct.MaHD = h.MaHD
                                 WHERE ct.MaSP = v_masp
                          UNION SELECT DATE_SUB(p.Ngaynhap, INTERVAL DAYOFMONTH(p.Ngaynhap) - 1 DAY)
                                  FROM pnhap p JOIN ctpnhap c ON c.MaPN = p.MaPN
                                 WHERE c.MaSP = v_masp
                       ) z);
        IF v_thang IS NOT NULL THEN
            CALL sp_TinhLaiTonKho(v_masp, v_thang);
            CALL sp_TinhLaiDoanhThu(v_masp, v_thang);
        END IF;
        SET v_masp = (SELECT MIN(MaSP) FROM sanpham WHERE MaSP > v_masp);
    END WHILE;
END$$

DELIMITER ;

-- CHẠY ĐÚNG 1 LẦN sau khi tạo xong các trigger, TRƯỚC khi hệ thống phát sinh giao dịch mới:
-- CALL sp_TinhLaiTatCa();   -- khởi tạo tồn đầu kỳ, chuẩn hóa ThanhTien, tính lại tồn kho + doanh thu
