/* =====================================================================
   TỰ ĐỘNG TÍNH hoadon.TongTien = tổng cthoadon.ThanhTien
   Chạy SAU file TriggerTonKho_DoanhThu.sql (file đó có trigger tự tính ThanhTien
   và trigger xóa hóa đơn có đặt cờ @dang_xoa_hoadon).
   ===================================================================== */
USE `quanlycuahangvattunongnghiep`;

DELIMITER $$

-- Tính tổng tiền hóa đơn từ các dòng chi tiết
DROP PROCEDURE IF EXISTS sp_TinhTongTienHoaDon$$
CREATE PROCEDURE sp_TinhTongTienHoaDon(
    -- bắt buộc khai báo bảng mã, nếu không sẽ lỗi "Illegal mix of collations"
    IN p_mahd VARCHAR(20) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci
)
BEGIN
    -- Đang xóa hóa đơn thì bỏ qua (không được UPDATE chính hóa đơn đó)
    IF @dang_xoa_hoadon IS NULL THEN
        UPDATE hoadon
           SET TongTien = (SELECT IFNULL(SUM(ThanhTien), 0)
                             FROM cthoadon
                            WHERE MaHD = p_mahd)
         WHERE MaHD = p_mahd;
    END IF;
END$$

-- Khi thêm chi tiết hóa đơn
DROP TRIGGER IF EXISTS trg_cthoadon_tongtien_ai$$
CREATE TRIGGER trg_cthoadon_tongtien_ai AFTER INSERT ON cthoadon
FOR EACH ROW
BEGIN
    CALL sp_TinhTongTienHoaDon(NEW.MaHD);
END$$

-- Khi sửa chi tiết hóa đơn
DROP TRIGGER IF EXISTS trg_cthoadon_tongtien_au$$
CREATE TRIGGER trg_cthoadon_tongtien_au AFTER UPDATE ON cthoadon
FOR EACH ROW
BEGIN
    CALL sp_TinhTongTienHoaDon(OLD.MaHD);
    IF OLD.MaHD <> NEW.MaHD THEN
        CALL sp_TinhTongTienHoaDon(NEW.MaHD);
    END IF;
END$$

-- Khi xóa chi tiết hóa đơn
DROP TRIGGER IF EXISTS trg_cthoadon_tongtien_ad$$
CREATE TRIGGER trg_cthoadon_tongtien_ad AFTER DELETE ON cthoadon
FOR EACH ROW
BEGIN
    CALL sp_TinhTongTienHoaDon(OLD.MaHD);
END$$

DELIMITER ;

-- Tính lại tổng tiền của tất cả hóa đơn đã có (chạy 1 lần)
UPDATE hoadon h
   SET h.TongTien = (SELECT IFNULL(SUM(ct.ThanhTien), 0)
                       FROM cthoadon ct
                      WHERE ct.MaHD = h.MaHD);

/* ---------------------------- CÁC LỆNH KIỂM TRA ----------------------------
   Cả hai lệnh dưới đây: không có dòng kết quả nào = dữ liệu khớp. */

-- 1) Tổng tiền hóa đơn so với tổng chi tiết
SELECT h.MaHD,
       h.TongTien                                AS TongTienHoaDon,
       IFNULL(SUM(ct.ThanhTien), 0)              AS TongTienChiTiet,
       h.TongTien - IFNULL(SUM(ct.ThanhTien), 0) AS ChenhLech
  FROM hoadon h
  LEFT JOIN cthoadon ct ON ct.MaHD = h.MaHD
 GROUP BY h.MaHD, h.TongTien
HAVING ChenhLech <> 0;

-- 2) Doanh thu theo tháng: hóa đơn hoàn thành so với bảng doanhthu
--    (bắt cả trường hợp có tháng chỉ tồn tại ở một bên)
SELECT u.Thang,
       SUM(u.hd) AS DoanhThuHoaDon,
       SUM(u.dt) AS DoanhThuBangDoanhThu,
       SUM(u.hd) - SUM(u.dt) AS ChenhLech
  FROM (SELECT DATE_FORMAT(Ngaylap, '%Y-%m-01') AS Thang, SUM(TongTien) AS hd, 0 AS dt
          FROM hoadon WHERE TrangThai = 'hoan_thanh'
         GROUP BY DATE_FORMAT(Ngaylap, '%Y-%m-01')
        UNION ALL
        SELECT DATE_FORMAT(Thang, '%Y-%m-01'), 0, SUM(Doanhthu)
          FROM doanhthu
         GROUP BY DATE_FORMAT(Thang, '%Y-%m-01')) u
 GROUP BY u.Thang
HAVING ChenhLech <> 0;
