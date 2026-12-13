-- Tính tổng tiền hóa đơn từ các dòng chi tiết
DROP PROCEDURE IF EXISTS sp_TinhTongTienHoaDon$$

CREATE PROCEDURE sp_TinhTongTienHoaDon(
    IN p_mahd VARCHAR(20)
)
BEGIN
    UPDATE hoadon
    SET TongTien = (
        SELECT IFNULL(SUM(ThanhTien), 0)
        FROM cthoadon
        WHERE MaHD = p_mahd
    )
    WHERE MaHD = p_mahd;
END$$


-- Khi thêm chi tiết hóa đơn
DROP TRIGGER IF EXISTS trg_cthoadon_tongtien_ai$$

CREATE TRIGGER trg_cthoadon_tongtien_ai
AFTER INSERT ON cthoadon
FOR EACH ROW
BEGIN
    CALL sp_TinhTongTienHoaDon(NEW.MaHD);
END$$


-- Khi sửa chi tiết hóa đơn
DROP TRIGGER IF EXISTS trg_cthoadon_tongtien_au$$

CREATE TRIGGER trg_cthoadon_tongtien_au
AFTER UPDATE ON cthoadon
FOR EACH ROW
BEGIN
    CALL sp_TinhTongTienHoaDon(OLD.MaHD);

    IF OLD.MaHD <> NEW.MaHD THEN
        CALL sp_TinhTongTienHoaDon(NEW.MaHD);
    END IF;
END$$


-- Khi xóa chi tiết hóa đơn
DROP TRIGGER IF EXISTS trg_cthoadon_tongtien_ad$$

CREATE TRIGGER trg_cthoadon_tongtien_ad
AFTER DELETE ON cthoadon
FOR EACH ROW
BEGIN
    CALL sp_TinhTongTienHoaDon(OLD.MaHD);
END$$

-- Tính lại tổng tiền của tất cả hóa đơn đã có
UPDATE hoadon h
SET h.TongTien = (
    SELECT IFNULL(SUM(ct.ThanhTien), 0)
    FROM cthoadon ct
    WHERE ct.MaHD = h.MaHD
);

-- lệnh kiểm tra tổng tiền từng hóa đơn nếu không có kết quả trả về thì tổng tiền hóa đơn đã khớp với tổng tiền chi tiết.
SELECT
    h.MaHD,
    h.TongTien AS TongTienHoaDon,
    IFNULL(SUM(ct.ThanhTien), 0) AS TongTienChiTiet,
    h.TongTien - IFNULL(SUM(ct.ThanhTien), 0) AS ChenhLech
FROM hoadon h
LEFT JOIN cthoadon ct ON h.MaHD = ct.MaHD
GROUP BY h.MaHD, h.TongTien
HAVING ChenhLech <> 0;

-- lệnh kiểm tra doanh thu theo tháng
SELECT
    x.Thang,
    x.DoanhThuHoaDon,
    IFNULL(y.DoanhThuBangDoanhThu, 0) AS DoanhThuBangDoanhThu,
    x.DoanhThuHoaDon - IFNULL(y.DoanhThuBangDoanhThu, 0) AS ChenhLech
FROM (
    SELECT
        DATE_FORMAT(Ngaylap, '%Y-%m-01') AS Thang,
        SUM(TongTien) AS DoanhThuHoaDon
    FROM hoadon
    WHERE TrangThai = 'hoan_thanh'
    GROUP BY DATE_FORMAT(Ngaylap, '%Y-%m-01')
) x
LEFT JOIN (
    SELECT
        DATE_FORMAT(Thang, '%Y-%m-01') AS Thang,
        SUM(Doanhthu) AS DoanhThuBangDoanhThu
    FROM doanhthu
    GROUP BY DATE_FORMAT(Thang, '%Y-%m-01')
) y ON x.Thang = y.Thang;