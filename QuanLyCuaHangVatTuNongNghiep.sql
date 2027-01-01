/*
SQLyog Community v13.3.1 (64 bit)
MySQL - 9.5.0 : Database - quanlycuahangvattunongnghiep
*********************************************************************
*/

/*!40101 SET NAMES utf8 */;

/*!40101 SET SQL_MODE=''*/;

/*!40014 SET @OLD_UNIQUE_CHECKS=@@UNIQUE_CHECKS, UNIQUE_CHECKS=0 */;
/*!40014 SET @OLD_FOREIGN_KEY_CHECKS=@@FOREIGN_KEY_CHECKS, FOREIGN_KEY_CHECKS=0 */;
/*!40101 SET @OLD_SQL_MODE=@@SQL_MODE, SQL_MODE='NO_AUTO_VALUE_ON_ZERO' */;
/*!40111 SET @OLD_SQL_NOTES=@@SQL_NOTES, SQL_NOTES=0 */;
CREATE DATABASE /*!32312 IF NOT EXISTS*/`quanlycuahangvattunongnghiep` /*!40100 DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_general_ci */ /*!80016 DEFAULT ENCRYPTION='N' */;

USE `quanlycuahangvattunongnghiep`;

/*Table structure for table `benh_sanpham` */

DROP TABLE IF EXISTS `benh_sanpham`;

CREATE TABLE `benh_sanpham` (
  `ID` int NOT NULL AUTO_INCREMENT,
  `MaBenh` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci NOT NULL,
  `TenBenh` varchar(150) CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci NOT NULL,
  `MaSP` varchar(6) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  PRIMARY KEY (`ID`),
  UNIQUE KEY `uq_benh_sanpham` (`MaBenh`,`MaSP`),
  KEY `idx_benh` (`MaBenh`),
  KEY `idx_sanpham` (`MaSP`),
  CONSTRAINT `FK_benh_sanpham_sanpham` FOREIGN KEY (`MaSP`) REFERENCES `sanpham` (`MaSP`) ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=18 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

/*Data for the table `benh_sanpham` */

insert  into `benh_sanpham`(`ID`,`MaBenh`,`TenBenh`,`MaSP`) values 
(1,'caChuaDomVong','Bệnh đốm vòng trên cà chua','SP029'),
(2,'caChuaChayLaSom','Bệnh cháy lá sớm trên cà chua','SP029'),
(3,'khoaiTayMocSuong','Bệnh mốc sương trên khoai tây','SP032'),
(4,'khoaiTayChayLaSom','Bệnh cháy lá sớm trên khoai tây','SP029'),
(5,'luaDaoOn','Bệnh đạo ôn lúa','SP031'),
(6,'luaKhoVan','Bệnh khô vằn lúa','SP030'),
(7,'luaBacLa','Bệnh bạc lá lúa','SP033'),
(8,'luaChayBiaLa','Bệnh cháy bìa lá lúa','SP034'),
(9,'ngoDomLaXam','Bệnh đốm lá xám trên ngô','SP029'),
(10,'ngoGiSat','Bệnh gỉ sắt thông thường trên ngô','SP030');

/*Table structure for table `cthoadon` */

DROP TABLE IF EXISTS `cthoadon`;

CREATE TABLE `cthoadon` (
  `MaHD` varchar(20) COLLATE utf8mb4_unicode_ci NOT NULL,
  `MaSP` varchar(6) COLLATE utf8mb4_unicode_ci NOT NULL,
  `SlBan` int NOT NULL,
  `GiaBan` decimal(18,2) NOT NULL,
  `Giamgia` decimal(5,2) NOT NULL DEFAULT '0.00',
  `ThanhTien` decimal(18,2) NOT NULL,
  PRIMARY KEY (`MaHD`,`MaSP`),
  KEY `IX_cthoadon_masp` (`MaSP`),
  CONSTRAINT `FK_cthoadon_hoadon` FOREIGN KEY (`MaHD`) REFERENCES `hoadon` (`MaHD`) ON DELETE CASCADE,
  CONSTRAINT `FK_cthoadon_sanpham` FOREIGN KEY (`MaSP`) REFERENCES `sanpham` (`MaSP`),
  CONSTRAINT `CK_cthoadon_giamgia` CHECK (((`Giamgia` >= 0) and (`Giamgia` <= 100))),
  CONSTRAINT `CK_cthoadon_slban` CHECK ((`SlBan` > 0))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

/*Data for the table `cthoadon` */

insert  into `cthoadon`(`MaHD`,`MaSP`,`SlBan`,`GiaBan`,`Giamgia`,`ThanhTien`) values 
('8457C9','SP023',1,72000.00,0.00,72000.00),
('CF269B','SP029',1,43000.00,0.00,43000.00),
('E2E8FB','SP011',1,99000.00,0.00,99000.00),
('F2DE38','SP015',2,105000.00,0.00,210000.00),
('F772DD','SP029',1,43000.00,0.00,43000.00),
('FBD61C','SP015',1,105000.00,0.00,105000.00),
('HD001','SP001',2,42000.00,0.00,84000.00),
('HD002','SP002',1,45000.00,0.00,45000.00),
('HD003','SP003',3,72000.00,0.00,216000.00);

/*Table structure for table `ctpnhap` */

DROP TABLE IF EXISTS `ctpnhap`;

CREATE TABLE `ctpnhap` (
  `MaPN` varchar(8) COLLATE utf8mb4_unicode_ci NOT NULL,
  `MaSP` varchar(6) COLLATE utf8mb4_unicode_ci NOT NULL,
  `SlNhap` int NOT NULL,
  `Gianhap` decimal(18,2) NOT NULL,
  `TongGT` decimal(18,2) NOT NULL,
  PRIMARY KEY (`MaPN`,`MaSP`),
  KEY `IX_ctpnhap_masp` (`MaSP`),
  CONSTRAINT `FK_ctpnhap_pnhap` FOREIGN KEY (`MaPN`) REFERENCES `pnhap` (`MaPN`) ON DELETE CASCADE,
  CONSTRAINT `FK_ctpnhap_sanpham` FOREIGN KEY (`MaSP`) REFERENCES `sanpham` (`MaSP`),
  CONSTRAINT `CK_ctpnhap_slnhap` CHECK ((`SlNhap` > 0))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

/*Data for the table `ctpnhap` */

insert  into `ctpnhap`(`MaPN`,`MaSP`,`SlNhap`,`Gianhap`,`TongGT`) values 
('PN001','SP001',100,42000.00,4200000.00),
('PN002','SP002',150,45000.00,6750000.00),
('PN003','SP003',80,72000.00,5760000.00);

/*Table structure for table `doanhthu` */

DROP TABLE IF EXISTS `doanhthu`;

CREATE TABLE `doanhthu` (
  `Thang` date NOT NULL,
  `MaSP` varchar(6) COLLATE utf8mb4_unicode_ci NOT NULL,
  `Doanhthu` decimal(18,2) NOT NULL DEFAULT '0.00',
  `Loinhuan` decimal(18,2) NOT NULL DEFAULT '0.00',
  PRIMARY KEY (`Thang`,`MaSP`),
  KEY `IX_doanhthu_masp` (`MaSP`),
  CONSTRAINT `FK_doanhthu_sanpham` FOREIGN KEY (`MaSP`) REFERENCES `sanpham` (`MaSP`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

/*Data for the table `doanhthu` */

insert  into `doanhthu`(`Thang`,`MaSP`,`Doanhthu`,`Loinhuan`) values 
('2026-10-01','SP001',84000.00,0.00),
('2026-10-01','SP002',45000.00,0.00),
('2026-10-01','SP003',216000.00,0.00),
('2026-12-01','SP015',105000.00,105000.00),
('2026-12-01','SP023',72000.00,72000.00),
('2026-12-01','SP029',86000.00,86000.00);

/*Table structure for table `hinhanhsanpham` */

DROP TABLE IF EXISTS `hinhanhsanpham`;

CREATE TABLE `hinhanhsanpham` (
  `MaAnh` varchar(10) COLLATE utf8mb4_unicode_ci NOT NULL,
  `MaSP` varchar(6) COLLATE utf8mb4_unicode_ci NOT NULL,
  `DuongDan` varchar(500) COLLATE utf8mb4_unicode_ci NOT NULL,
  `MoTa` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  PRIMARY KEY (`MaAnh`),
  KEY `IX_hinhanh_masp` (`MaSP`),
  CONSTRAINT `FK_hinhanh_sanpham` FOREIGN KEY (`MaSP`) REFERENCES `sanpham` (`MaSP`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

/*Data for the table `hinhanhsanpham` */

insert  into `hinhanhsanpham`(`MaAnh`,`MaSP`,`DuongDan`,`MoTa`) values 
('HA001','SP001','images/products/SP001_1.jpg','Ảnh sản phẩm SP001'),
('HA002','SP002','images/products/SP002_1.jpg','Ảnh sản phẩm SP002'),
('HA003','SP003','images/products/SP003_1.jpg','Ảnh sản phẩm SP003'),
('HA004','SP004','images/products/SP004_1.jpg','Ảnh sản phẩm SP004'),
('HA005','SP005','images/products/SP005_1.jpg','Ảnh sản phẩm SP005'),
('HA006','SP006','images/products/SP006_1.jpg','Ảnh sản phẩm SP006'),
('HA007','SP007','images/products/SP007_1.jpg','Ảnh sản phẩm SP007'),
('HA008','SP008','images/products/SP008_1.jpg','Ảnh sản phẩm SP008'),
('HA009','SP009','images/products/SP009_1.jpg','Ảnh sản phẩm SP009'),
('HA010','SP010','images/products/SP010_1.jpg','Ảnh sản phẩm SP010'),
('HA011','SP011','images/products/SP011_1.jpg','Ảnh sản phẩm SP011'),
('HA012','SP012','images/products/SP012_1.jpg','Ảnh sản phẩm SP012'),
('HA013','SP013','images/products/SP013_1.jpg','Ảnh sản phẩm SP013'),
('HA014','SP014','images/products/SP014_1.jpg','Ảnh sản phẩm SP014'),
('HA015','SP015','images/products/SP015_1.jpg','Ảnh sản phẩm SP015'),
('HA016','SP016','images/products/SP016_1.jpg','Ảnh sản phẩm SP016'),
('HA017','SP017','images/products/SP017_1.jpg','Ảnh sản phẩm SP017'),
('HA018','SP018','images/products/SP018_1.jpg','Ảnh sản phẩm SP018'),
('HA019','SP019','images/products/SP019_1.jpg','Ảnh sản phẩm SP019'),
('HA020','SP020','images/products/SP020_1.jpg','Ảnh sản phẩm SP020'),
('HA021','SP021','images/products/SP021_1.jpg','Ảnh sản phẩm SP021'),
('HA022','SP022','images/products/SP022_1.jpg','Ảnh sản phẩm SP022'),
('HA023','SP023','images/products/SP023_1.jpg','Ảnh sản phẩm SP023'),
('HA024','SP024','images/products/SP024_1.jpg','Ảnh sản phẩm SP024'),
('HA025','SP025','images/products/SP025_1.jpg','Ảnh sản phẩm SP025'),
('HA026','SP026','images/products/SP026_1.jpg','Ảnh sản phẩm SP026'),
('HA027','SP027','images/products/SP027_1.jpg','Ảnh sản phẩm SP027'),
('HA028','SP028','images/products/SP028_1.jpg','Ảnh sản phẩm SP028'),
('HA029','SP029','images/products/SP029_1.jpg','Ảnh sản phẩm SP029'),
('HA030','SP030','images/products/SP030_1.jpg','Ảnh sản phẩm SP030'),
('HA031','SP031','images/products/SP031_1.jpg','Ảnh sản phẩm SP031'),
('HA032','SP032','images/products/SP032_1.jpg','Ảnh sản phẩm SP032'),
('HA033','SP033','images/products/SP033_1.jpg','Ảnh sản phẩm SP033'),
('HA034','SP034','images/products/SP034_1.jpg','Ảnh sản phẩm SP034');

/*Table structure for table `hoadon` */

DROP TABLE IF EXISTS `hoadon`;

CREATE TABLE `hoadon` (
  `MaHD` varchar(20) COLLATE utf8mb4_unicode_ci NOT NULL,
  `Ngaylap` date NOT NULL,
  `NgayTao` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `MaKH` varchar(6) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `MaNv` varchar(6) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `TenNguoiNhan` varchar(100) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `SDTNhan` varchar(20) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `DiaChiGiao` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `ViDo` decimal(10,7) DEFAULT NULL,
  `KinhDo` decimal(10,7) DEFAULT NULL,
  `KhoangCachKm` decimal(6,2) DEFAULT NULL,
  `PhiVanChuyen` decimal(12,0) NOT NULL DEFAULT '0',
  `TongTien` decimal(18,2) NOT NULL DEFAULT '0.00',
  `PhuongThucThanhToan` varchar(50) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'cod',
  `TrangThai` varchar(50) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'cho_xac_nhan',
  `TrangThaiThanhToan` varchar(50) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'cho_thanh_toan',
  `NgayThanhToan` datetime DEFAULT NULL,
  `NgayHoanTien` datetime DEFAULT NULL,
  PRIMARY KEY (`MaHD`),
  KEY `IX_hoadon_makh` (`MaKH`),
  KEY `IX_hoadon_manv` (`MaNv`),
  KEY `IX_hoadon_tu_dong` (`PhuongThucThanhToan`,`TrangThai`,`TrangThaiThanhToan`,`NgayTao`),
  CONSTRAINT `FK_hoadon_khachhang` FOREIGN KEY (`MaKH`) REFERENCES `khachhang` (`MaKH`),
  CONSTRAINT `FK_hoadon_nhanvien` FOREIGN KEY (`MaNv`) REFERENCES `nhanvien` (`MaNv`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

/*Data for the table `hoadon` */

insert  into `hoadon`(`MaHD`,`Ngaylap`,`NgayTao`,`MaKH`,`MaNv`,`TenNguoiNhan`,`SDTNhan`,`DiaChiGiao`,`ViDo`,`KinhDo`,`KhoangCachKm`,`PhiVanChuyen`,`TongTien`,`PhuongThucThanhToan`,`TrangThai`,`TrangThaiThanhToan`,`NgayThanhToan`,`NgayHoanTien`) values 
('8457C9','2026-12-01','2026-12-16 23:10:00','KH001',NULL,'Khach1','04251154522','xã gia lâm',NULL,NULL,NULL,0,72000.00,'cod','hoan_thanh','da_thanh_toan',NULL,NULL),
('CF269B','2026-12-01','2026-12-16 23:10:00','KH001',NULL,'Khach1','04251154522','xã gia lâm',NULL,NULL,NULL,0,43000.00,'vnpay','hoan_thanh','da_thanh_toan',NULL,NULL),
('E2E8FB','2026-12-16','2026-12-16 23:10:48','KH001',NULL,'Khach1','034534534','xã gia lâm',NULL,NULL,NULL,0,99000.00,'vnpay','cho_xac_nhan','cho_thanh_toan',NULL,NULL),
('F2DE38','2026-12-24','2026-12-24 09:01:20','KH001',NULL,'Khach1','04251154522','xã gia lâm',NULL,NULL,NULL,0,210000.00,'vnpay','cho_xac_nhan','cho_thanh_toan',NULL,NULL),
('F772DD','2026-12-01','2026-12-16 23:10:00','KH001',NULL,'Khach1','04251154522','xã gia lâm',NULL,NULL,NULL,0,43000.00,'cod','hoan_thanh','da_thanh_toan',NULL,NULL),
('FBD61C','2026-12-01','2026-12-16 23:10:00','KH001',NULL,'Khach1','04251154522','xã gia lâm',NULL,NULL,NULL,0,105000.00,'vnpay','hoan_thanh','da_thanh_toan',NULL,NULL),
('HD001','2026-10-01','2026-12-16 23:10:00','KH001','NV001','Nguyễn Văn An','0912345678','Quận Thanh Xuân, Hà Nội',NULL,NULL,NULL,0,84000.00,'cod','hoan_thanh','da_thanh_toan',NULL,NULL),
('HD002','2026-10-02','2026-12-16 23:10:00','KH002','NV002','Trần Thị Mai','0987654321','Quận Tân Bình, TP.HCM',NULL,NULL,NULL,0,45000.00,'cod','hoan_thanh','da_thanh_toan',NULL,NULL),
('HD003','2026-10-03','2026-12-16 23:10:00','KH003','NV001','Lê Hoàng Long','0909112233','Quận Hải Châu, Đà Nẵng',NULL,NULL,NULL,0,216000.00,'cod','hoan_thanh','da_thanh_toan',NULL,NULL);

/*Table structure for table `khachhang` */

DROP TABLE IF EXISTS `khachhang`;

CREATE TABLE `khachhang` (
  `MaKH` varchar(6) COLLATE utf8mb4_unicode_ci NOT NULL,
  `TenKH` varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL,
  `DiaChi` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `SDT` varchar(15) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  PRIMARY KEY (`MaKH`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

/*Data for the table `khachhang` */

insert  into `khachhang`(`MaKH`,`TenKH`,`DiaChi`,`SDT`) values 
('KH001','Nguyễn Văn An','Quận Thanh Xuân, Hà Nội','0912345678'),
('KH002','Trần Thị Mai','Quận Tân Bình, TP.HCM','0987654321'),
('KH003','Lê Hoàng Long','Quận Hải Châu, Đà Nẵng','0909112233'),
('KH004','Nguyễn Trung Hiếu','Phường Xuân Hòa, Phú Thọ','0836464855'),
('KH005','Dương Giang Huy','Đại Mỗ, Hà Đông, Hà Nội','0956486237'),
('KH006','Đào Nguyên Vũ','Tây Hồ, Hà Nội','0836512985'),
('KH007','Lê Thanh Hoàng','Lĩnh Nam, Hà Nội','0958743612'),
('KH008','Dương Quốc Ánh','Quận 1, TP.HCM','0865975823'),
('KH009','Nguyễn Đức Anh','Thanh Khê, Đà Nẵng','0812546920'),
('KH010','Đinh Văn Thành','Lâm Hà, Lâm Đồng','0936598216');

/*Table structure for table `lichsu_tuongtac` */

DROP TABLE IF EXISTS `lichsu_tuongtac`;

CREATE TABLE `lichsu_tuongtac` (
  `ID` int NOT NULL AUTO_INCREMENT,
  `MaKH` varchar(6) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `MaKhach` varchar(36) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `MaSP` varchar(6) COLLATE utf8mb4_unicode_ci NOT NULL,
  `LoaiTuongTac` enum('xem','tim_kiem','them_gio','mua') COLLATE utf8mb4_unicode_ci NOT NULL,
  `SoLan` int NOT NULL DEFAULT '1',
  `ThoiGian` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`ID`),
  KEY `idx_lstuongtac_makh` (`MaKH`),
  KEY `idx_lstuongtac_makhach` (`MaKhach`),
  KEY `idx_lstuongtac_masp` (`MaSP`),
  KEY `idx_lstuongtac_loai` (`LoaiTuongTac`),
  KEY `idx_lstuongtac_thoigian` (`ThoiGian`),
  CONSTRAINT `fk_lstuongtac_khachhang` FOREIGN KEY (`MaKH`) REFERENCES `khachhang` (`MaKH`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `fk_lstuongtac_sanpham` FOREIGN KEY (`MaSP`) REFERENCES `sanpham` (`MaSP`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=41 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

/*Data for the table `lichsu_tuongtac` */

insert  into `lichsu_tuongtac`(`ID`,`MaKH`,`MaKhach`,`MaSP`,`LoaiTuongTac`,`SoLan`,`ThoiGian`) values 
(1,'KH001',NULL,'SP029','xem',1,'2026-12-02 13:59:14'),
(2,'KH001',NULL,'SP029','xem',1,'2026-12-02 14:01:46'),
(3,'KH001',NULL,'SP015','xem',1,'2026-12-02 14:06:33'),
(4,'KH001',NULL,'SP015','xem',1,'2026-12-02 14:06:36'),
(5,'KH001',NULL,'SP029','xem',1,'2026-12-02 14:08:36'),
(6,'KH001',NULL,'SP020','xem',1,'2026-12-02 14:11:02'),
(7,'KH001',NULL,'SP022','xem',1,'2026-12-02 14:11:04'),
(8,'KH001',NULL,'SP002','xem',1,'2026-12-02 14:11:05'),
(9,'KH001',NULL,'SP015','xem',1,'2026-12-02 14:11:09'),
(10,'KH001',NULL,'SP027','xem',1,'2026-12-02 14:11:12'),
(11,NULL,'dc32a896-7cad-f7ae-5053-529ca6c0fe14','SP009','xem',1,'2026-12-02 14:13:23'),
(12,'KH001',NULL,'SP032','xem',1,'2026-12-06 20:16:03'),
(13,NULL,'dc32a896-7cad-f7ae-5053-529ca6c0fe14','SP015','xem',1,'2026-12-07 12:40:13'),
(14,NULL,'dc32a896-7cad-f7ae-5053-529ca6c0fe14','SP011','xem',1,'2026-12-07 15:18:09'),
(15,NULL,'2f70ca64-dc01-0c3e-5573-cfb8793fe772','SP029','xem',1,'2026-12-12 15:36:43'),
(16,NULL,'93f7097a-60a1-f53d-a09e-124a1a6d9b4e','SP015','xem',1,'2026-12-16 13:59:39'),
(17,NULL,'93f7097a-60a1-f53d-a09e-124a1a6d9b4e','SP015','xem',1,'2026-12-16 13:59:55'),
(18,NULL,'93f7097a-60a1-f53d-a09e-124a1a6d9b4e','SP023','xem',1,'2026-12-16 13:59:56'),
(19,NULL,'93f7097a-60a1-f53d-a09e-124a1a6d9b4e','SP019','xem',1,'2026-12-16 13:59:57'),
(20,NULL,'93f7097a-60a1-f53d-a09e-124a1a6d9b4e','SP029','xem',1,'2026-12-16 13:59:58'),
(21,NULL,'93f7097a-60a1-f53d-a09e-124a1a6d9b4e','SP018','xem',1,'2026-12-16 14:00:01'),
(22,NULL,'93f7097a-60a1-f53d-a09e-124a1a6d9b4e','SP022','xem',1,'2026-12-16 14:08:39'),
(23,NULL,'93f7097a-60a1-f53d-a09e-124a1a6d9b4e','SP015','xem',1,'2026-12-16 15:00:30'),
(24,NULL,'93f7097a-60a1-f53d-a09e-124a1a6d9b4e','SP015','xem',1,'2026-12-16 15:00:40'),
(25,NULL,'93f7097a-60a1-f53d-a09e-124a1a6d9b4e','SP015','xem',1,'2026-12-16 15:00:58'),
(26,NULL,'93f7097a-60a1-f53d-a09e-124a1a6d9b4e','SP016','xem',1,'2026-12-16 15:01:01'),
(27,NULL,'93f7097a-60a1-f53d-a09e-124a1a6d9b4e','SP019','xem',1,'2026-12-16 15:01:02'),
(28,NULL,'93f7097a-60a1-f53d-a09e-124a1a6d9b4e','SP029','xem',1,'2026-12-16 15:10:35'),
(29,NULL,'93f7097a-60a1-f53d-a09e-124a1a6d9b4e','SP015','xem',1,'2026-12-16 17:03:23'),
(30,NULL,'93f7097a-60a1-f53d-a09e-124a1a6d9b4e','SP019','xem',1,'2026-12-16 17:03:46'),
(31,'KH001',NULL,'SP015','xem',1,'2026-12-16 21:52:18'),
(32,NULL,'dc32a896-7cad-f7ae-5053-529ca6c0fe14','SP011','xem',1,'2026-12-16 22:00:35'),
(33,'KH001',NULL,'SP015','xem',1,'2026-12-16 22:01:18'),
(34,NULL,'dc32a896-7cad-f7ae-5053-529ca6c0fe14','SP011','xem',1,'2026-12-16 23:10:05'),
(35,'KH001',NULL,'SP023','xem',1,'2026-12-20 18:25:34'),
(36,'KH001',NULL,'SP023','xem',1,'2026-12-20 18:25:37'),
(37,'KH001',NULL,'SP023','xem',1,'2026-12-20 18:25:38'),
(38,'KH001',NULL,'SP015','xem',1,'2026-12-24 09:00:51'),
(39,'KH001',NULL,'SP015','xem',1,'2026-12-27 15:48:00'),
(40,'KH001',NULL,'SP023','xem',1,'2026-12-27 15:48:08');

/*Table structure for table `ncc` */

DROP TABLE IF EXISTS `ncc`;

CREATE TABLE `ncc` (
  `MaNCC` varchar(6) COLLATE utf8mb4_unicode_ci NOT NULL,
  `TenNCC` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
  `Diachi` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `SDT` varchar(15) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  PRIMARY KEY (`MaNCC`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

/*Data for the table `ncc` */

insert  into `ncc`(`MaNCC`,`TenNCC`,`Diachi`,`SDT`) values 
('NCC01','CÔNG TY TNHH TM VÀ DV ĐỨC THUẬN','Số 33 Đường Số 1, Phường Phước Bình, Thành phố Thủ Đức, TP. Hồ Chí Minh','0837282555'),
('NCC02','Công ty TNHH SX - TM - DV Đặng Gia Trang','Tầng 1 – Phú Đông Building, Số 77 Lê Trung Nghĩa, P. Bảy Hiền, TP.HCM','0862594914'),
('NCC03','Công ty TNHH Công Nghệ Sinh Học Sài Gòn Xanh','127 Nguyễn Trọng Tuyển, Phường Cầu Kiệu, Quận Phú Nhuận, TP. Hồ Chí Minh','0839971869'),
('NCC04','SHOP CAY TRONG CO, LTD.','72 Nguyễn Ngọc Phương, Phường 19, Quận Bình Thạnh, TP. HCM','0901455789'),
('NCC05','Công ty TNHH Phước Lộc Tiền Giang','Tòa Nhà Vinafood1, 94 Lương Yên, Phường Hai Bà Trưng, TP. Hà Nội','0912005564'),
('NCC06','Công ty Nông Dược Hoàng Kim','Số 124/5M Thới Tam Thôn 5, ấp Tam Đông 2, Xã Thới Tam Thôn, Huyện Hóc Môn, TP. Hồ Chí Minh','0906718568'),
('NCC07','CÔNG TY CỔ PHẦN BÌNH ĐIỀN – MEKONG','Lô A10.1, Đường D3, KCN Thành Thành Công, Phường Trảng Bàng, Tỉnh Tây Ninh','0837564041'),
('NCC08','Hoàng Anh Agritech','Thôn Phú Ninh, xã Hội Thịnh, tỉnh Phú Thọ','0934545777'),
('NCC09','Công Ty Cổ Phần Nghiệp Nông','Số 92, Đường 19E, Phường An Lạc, Thành phố Hồ Chí Minh','0838238955'),
('NCC10','CÔNG TY TNHH TM & DV XNK ANH KIỀU','10E Đường số 8, Khu phố 4, Phường Hiệp Bình Phước, Thành phố Thủ Đức, TP. Hồ Chí Minh','0933334998'),
('NCC11','Công ty TNHH MTV hạt giống Rạng Đông','240/6/1 Đ. Phạm Văn Chiêu, Thông Tây Hội, Hồ Chí Minh','0968279339'),
('NCC12','Công ty TNHH Phú Nông','Quốc lộ 91, Khu vực Qui Thạnh 1, P. Thuận Hưng, Tp. Cần Thơ','0923610699'),
('NCC13','CÔNG TY TNHH HẠT GIỐNG HOA VIỆT NAM','31/78 Phan Huy Ích, P.15, Q. Tân Bình, TP. HCM','0854272155'),
('NCC14','CÔNG TY TNHH EAST- WEST SEED','Số 1 VSIP II-A, đường số 14, Phường Vĩnh Tân, Thành phố Hồ Chí Minh','0742220233'),
('NCC15','Công ty TNHH ADC','101 Phan Đình Phùng, Phường Ninh Kiều, TP. Cần Thơ','0923659999'),
('NCC16','Công ty TNHH MTV Sinh Hóa Nông Phú Lâm','2A/5 Đường số 10, Cư xá Đài Ra Đa Phú Lâm, Phường 13, Quận 6, TP.HCM','0838762958'),
('NCC17','Công ty TNHH UNIGREEN','Số 350 ĐT743A, KP. Đông An, P. Tân Đông Hiệp, TP. Dĩ An, Bình Dương','0838238989'),
('NCC18','Công ty Hóa Nông Lúa Vàng','Số 540, Ấp Thạnh Lợi, Xã Thạnh Lộc, Huyện Châu Thành, Tỉnh Kiên Giang','0983970780'),
('NCC19','Công Ty Cổ Phần Nông Dược HAI','28 Mạc Đĩnh Chi, Phường Đa Kao, Quận 1, TP.HCM','1800577768'),
('NCC20','Công ty TNHH Hồng Tiến Phát','Số 46, Đường Ngô Quyền, Phường Máy Chai, Quận Ngô Quyền, Hải Phòng','0253570688'),
('NCC21','Công ty TNHH Kinh Doanh Thương Mại Minh Nam','Số N-04-02, xóm 4, thôn Quỳnh Đô, Xã Vĩnh Quỳnh, Huyện Thanh Trì, Hà Nội','0983361188'),
('NCC22','Cửa hàng vật tư Nông Nghiệp Thiện Xanh','Quốc lộ 1A, Xã Hòa Phú, Huyện Long Hồ, Tỉnh Vĩnh Long','0939123798'),
('NCC23','Công ty TNHH Nhựa Đức Đạt','Lô 40-42 Đường Số 3, KCN Tân Tạo, P. Tân Tạo, Q. Bình Tân, TP.HCM','0903874874'),
('NCC24','Công ty TNHH SX TM DV Trồng cây 24H','121 Nguyễn Thị Kiểu, Phường Tân Thới Hiệp, Quận 12, TP.HCM','0938902488'),
('NCC25','Công ty TNHH FMC Việt Nam','29A Nguyễn Đình Chiểu, Phường Đa Kao, Quận 1, TP.HCM','1900886647'),
('NCC26','Công ty TNHH Tô Đăng Khoa','292 Phạm Văn Đồng, Phường 1, Quận Gò Vấp, TP.HCM','0835885678'),
('NCC27','Công ty TNHH Ngân Anh','378/4 Điện Biên Phủ, Phường 11, Quận 10, TP.HCM','0838327127'),
('NCC28','Công ty TNHH Corteva Agriscience','Lầu 14, Tòa nhà MPlaza Saigon, 39 Lê Duẩn, P. Bến Nghé, Quận 1, TP.HCM','1800588808'),
('NCC29','Công ty TNHH Bayer Việt Nam','Lô 118/4, KCN Amata, Phường Long Bình, TP. Biên Hòa, Đồng Nai','0838450828'),
('NCC30','Công ty CP Khử trùng Việt Nam (VFC)','Số 29 Tôn Đức Thắng, Phường Sài Gòn (Quận 1), TP.HCM','02838228097'),
('NCC31','CÔNG TY TNHH UPL VIỆT NAM','Zone 4, Tầng 11, Tòa nhà Thiso Fic, số 8–10 Mai Chí Thọ, Phường An Khánh (khu Thủ Thiêm), TP. Hồ Chí Minh','02835354632'),
('NCC32','CÔNG TY CỔ PHẦN VẬT TƯ TÂY ĐÔ LONG AN','Lô A59/I, đường số 7, KCN Vĩnh Lộc, Bình Tân, TP.HCM','02854254389');

/*Table structure for table `nhanvien` */

DROP TABLE IF EXISTS `nhanvien`;

CREATE TABLE `nhanvien` (
  `MaNv` varchar(6) COLLATE utf8mb4_unicode_ci NOT NULL,
  `HoTen` varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL,
  `GioLam` int DEFAULT NULL,
  `SDT` varchar(15) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `Luong` decimal(18,2) DEFAULT NULL,
  PRIMARY KEY (`MaNv`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

/*Data for the table `nhanvien` */

insert  into `nhanvien`(`MaNv`,`HoTen`,`GioLam`,`SDT`,`Luong`) values 
('NV001','Nguyễn Quang Dũng',160,'0836464800',8500000.00),
('NV002','Ngô Xuân Bách',160,'0977856492',8000000.00),
('NV003','Nguyễn Văn Chính',160,'0977856492',8300000.00),
('NV004','Vũ Đình Quý',160,'0977856492',8000000.00);

/*Table structure for table `nhatky_hoatdong` */

DROP TABLE IF EXISTS `nhatky_hoatdong`;

CREATE TABLE `nhatky_hoatdong` (
  `MaLog` bigint unsigned NOT NULL AUTO_INCREMENT,
  `MaTK` varchar(10) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `HanhDong` varchar(50) COLLATE utf8mb4_unicode_ci NOT NULL,
  `DoiTuong` varchar(50) COLLATE utf8mb4_unicode_ci NOT NULL,
  `MaDoiTuong` varchar(50) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `ChiTiet` text COLLATE utf8mb4_unicode_ci,
  `DiaChiIp` varchar(45) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `ThoiGian` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`MaLog`),
  KEY `IX_nhatky_thoigian` (`ThoiGian`),
  KEY `IX_nhatky_matk` (`MaTK`),
  CONSTRAINT `FK_nhatky_taikhoan` FOREIGN KEY (`MaTK`) REFERENCES `taikhoan` (`MaTK`) ON DELETE SET NULL
) ENGINE=InnoDB AUTO_INCREMENT=3 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

/*Data for the table `nhatky_hoatdong` */

insert  into `nhatky_hoatdong`(`MaLog`,`MaTK`,`HanhDong`,`DoiTuong`,`MaDoiTuong`,`ChiTiet`,`DiaChiIp`,`ThoiGian`) values 
(1,'TK003','don_hang.tao','hoadon','E2E8FB','{\"phuongThuc\":\"vnpay\"}','127.0.0.1','2026-12-16 23:10:48'),
(2,'TK003','don_hang.tao','hoadon','F2DE38','{\"phuongThuc\":\"vnpay\"}','127.0.0.1','2026-12-24 09:01:20');

/*Table structure for table `pnhap` */

DROP TABLE IF EXISTS `pnhap`;

CREATE TABLE `pnhap` (
  `MaPN` varchar(8) COLLATE utf8mb4_unicode_ci NOT NULL,
  `MaNCC` varchar(6) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `Ngaynhap` date NOT NULL,
  PRIMARY KEY (`MaPN`),
  KEY `IX_pnhap_mancc` (`MaNCC`),
  CONSTRAINT `FK_pnhap_ncc` FOREIGN KEY (`MaNCC`) REFERENCES `ncc` (`MaNCC`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

/*Data for the table `pnhap` */

insert  into `pnhap`(`MaPN`,`MaNCC`,`Ngaynhap`) values 
('PN001','NCC01','2026-09-25'),
('PN002','NCC02','2026-09-28'),
('PN003','NCC03','2026-09-30');

/*Table structure for table `sanpham` */

DROP TABLE IF EXISTS `sanpham`;

CREATE TABLE `sanpham` (
  `MaSP` varchar(6) COLLATE utf8mb4_unicode_ci NOT NULL,
  `TenSP` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
  `MaNCC` varchar(6) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `DviTinh` varchar(50) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `Giaban` decimal(18,2) NOT NULL DEFAULT '0.00',
  `Soluong` int NOT NULL DEFAULT '0',
  `DaAn` tinyint(1) NOT NULL DEFAULT '0' COMMENT '1 = đã ẩn khỏi cửa hàng (xóa mềm)',
  PRIMARY KEY (`MaSP`),
  KEY `IX_sanpham_mancc` (`MaNCC`),
  CONSTRAINT `FK_sanpham_ncc` FOREIGN KEY (`MaNCC`) REFERENCES `ncc` (`MaNCC`),
  CONSTRAINT `CK_sanpham_giaban` CHECK ((`Giaban` >= 0)),
  CONSTRAINT `CK_sanpham_soluong` CHECK ((`Soluong` >= 0))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

/*Data for the table `sanpham` */

insert  into `sanpham`(`MaSP`,`TenSP`,`MaNCC`,`DviTinh`,`Giaban`,`Soluong`,`DaAn`) values 
('SP001','Đất hữu cơ đa dụng POTTING SOIL LAVAMIX','NCC01','Bao',42000.00,148,0),
('SP002','Đá perlite trân châu Lavamix','NCC01','Bao',45000.00,199,0),
('SP003','Đất trồng cây đa dụng SFARM','NCC02','Bao',72000.00,97,0),
('SP004','Đất trồng cây Tribat giàu dinh dưỡng','NCC03','Bao',38000.00,80,0),
('SP005','Soil Mix - Giá thể','NCC04','Túi',164000.00,120,0),
('SP006','Viên nén xơ dừa ươm hạt','NCC05','Viên',1200.00,20000,0),
('SP007','Nấm 3 màu BIO-HK. INS (Chai 1 Lít)','NCC06','Chai',122000.00,198,0),
('SP008','Phân hữu cơ Đầu Trâu MK N.3 BIO-HUMIC','NCC07','Túi',45000.00,200,0),
('SP009','Phân bón lá vi lượng','NCC08','Lọ',33000.00,200,0),
('SP010','Phân bón Hỗn Hợp KALI Hữu Cơ','NCC09','Chai',96000.00,200,0),
('SP011','Phân Bón Hữu Cơ ANKI BALANCED','NCC10','Chai',99000.00,199,0),
('SP012','Hạt giống Cải Xoăn (Cải Kale) RADO 686','NCC11','Gói',15000.00,520,0),
('SP013','Hạt giống mồng tơi lá to PN 591','NCC12','Gói',12000.00,780,0),
('SP014','Hạt giống Hoa Mai Địa Thảo Kép Rũ Nhiều Màu FVN','NCC13','Gói',25000.00,460,0),
('SP015','ATONIK 1.8SL tăng sinh trưởng, kích chồi và rễ','NCC15','Lọ',105000.00,177,0),
('SP016','N3M kích rễ','NCC16','Lọ',35000.00,160,0),
('SP017','Phân bón lá VITAMIN B1 GROWMORE – Kích rễ','NCC17','Chai',22000.00,280,0),
('SP018','Comcat Lúa Vàng 150WP','NCC18','Gói',20000.00,185,0),
('SP019','Chất điều hòa sinh trưởng DEKAMON 22.43SL','NCC19','Chai',79000.00,380,0),
('SP020','Chậu Aquaponics 70L','NCC20','Cái',209000.00,360,0),
('SP021','Viên đất nung sỏi nhẹ VINATAP 10-15mm','NCC21','Bao',50000.00,860,0),
('SP022','Chậu Aquaponics 70L','NCC22','Cái',185000.00,400,0),
('SP023','Bình tưới cây DUDACO chuyên dụng - 2 Lít','NCC23','Cái',72000.00,579,0),
('SP024','Keo liền sẹo liền da LS50','NCC24','Lọ',32000.00,1020,0),
('SP025','Thuốc trừ sâu FMC BENEVIA 100OD 50ml','NCC25','Lọ',145000.00,500,0),
('SP026','Thuốc trị thối nhũn PONER - 40TB','NCC26','Gói',11000.00,1600,0),
('SP027','NeemNim Ấn Độ (100ml)','NCC27','Chai',69000.00,390,0),
('SP028','Thuốc trừ sâu RADIANT 60SC (15ml)','NCC28','Gói',44000.00,950,0),
('SP029','Antracol 70WP','NCC29','Gói',43000.00,877,0),
('SP030','Thuốc trừ bệnh ANVIL 5SC (100ML)','NCC30','Chai',47000.00,10,0),
('SP031','Thuốc trừ nấm bệnh Amistar Top 325SC (100ML)','NCC30','Chai',205000.00,10,0),
('SP032','Chế phẩm Trichoderma Humic Plus SFARM (1kg)','NCC02','Gói',89000.00,10,0),
('SP033','Thuốc trừ bệnh KASUMIN 2SL ','NCC31','Chai',89000.00,10,0),
('SP034','Thuốc trừ bệnh Kamycinusa 76WP (Gói 25 gram)','NCC32','Gói',18000.00,10,0);

/*Table structure for table `taikhoan` */

DROP TABLE IF EXISTS `taikhoan`;

CREATE TABLE `taikhoan` (
  `MaTK` varchar(10) COLLATE utf8mb4_unicode_ci NOT NULL,
  `TenTK` varchar(50) COLLATE utf8mb4_unicode_ci NOT NULL,
  `MatKhau` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
  `VaiTro` varchar(20) COLLATE utf8mb4_unicode_ci NOT NULL,
  `MaKH` varchar(10) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `MaNv` varchar(6) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `Email` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `EmailDaXacMinh` tinyint(1) NOT NULL DEFAULT '0',
  `TrangThai` tinyint(1) NOT NULL DEFAULT '1' COMMENT '1 = hoạt động, 0 = bị khóa',
  `LyDoKhoa` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT 'Lý do khóa tài khoản (NULL khi đang hoạt động)',
  `KhoaLuc` datetime DEFAULT NULL COMMENT 'Thời điểm khóa tài khoản gần nhất',
  PRIMARY KEY (`MaTK`),
  UNIQUE KEY `UQ_taikhoan_tentk` (`TenTK`),
  KEY `FK_taikhoan_khachhang` (`MaKH`),
  KEY `FK_taikhoan_nhanvien` (`MaNv`),
  CONSTRAINT `FK_taikhoan_khachhang` FOREIGN KEY (`MaKH`) REFERENCES `khachhang` (`MaKH`),
  CONSTRAINT `FK_taikhoan_nhanvien` FOREIGN KEY (`MaNv`) REFERENCES `nhanvien` (`MaNv`),
  CONSTRAINT `CK_taikhoan_vaitro` CHECK ((`VaiTro` in (_utf8mb4'khach_hang',_utf8mb4'nhan_vien',_utf8mb4'admin')))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

/*Data for the table `taikhoan` */

insert  into `taikhoan`(`MaTK`,`TenTK`,`MatKhau`,`VaiTro`,`MaKH`,`MaNv`,`Email`,`EmailDaXacMinh`,`TrangThai`,`LyDoKhoa`,`KhoaLuc`) values 
('TK001','admin','123456','admin',NULL,NULL,NULL,0,1,NULL,NULL),
('TK002','nhanvien','123456','nhan_vien',NULL,'NV001',NULL,0,1,NULL,NULL),
('TK003','Khach1','123456','khach_hang','KH001',NULL,NULL,0,1,NULL,NULL);

/*Table structure for table `thanhtoan` */

DROP TABLE IF EXISTS `thanhtoan`;

CREATE TABLE `thanhtoan` (
  `MaGiaoDich` bigint unsigned NOT NULL AUTO_INCREMENT,
  `MaHD` varchar(20) COLLATE utf8mb4_unicode_ci NOT NULL,
  `MaGiaoDichVNPay` varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL,
  `SoTien` decimal(18,2) NOT NULL,
  `PhuongThuc` varchar(20) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'vnpay',
  `TrangThai` varchar(30) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'cho_thanh_toan',
  `MaNganHang` varchar(50) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `MaGiaoDichNganHang` varchar(100) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `MaPhanHoi` varchar(10) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `LoaiGiaoDich` varchar(10) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `ThoiGianThanhToan` datetime DEFAULT NULL,
  `NgayTao` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `NgayCapNhat` datetime DEFAULT NULL,
  PRIMARY KEY (`MaGiaoDich`),
  UNIQUE KEY `UQ_thanhtoan_vnpay` (`MaGiaoDichVNPay`),
  KEY `IX_thanhtoan_mahd` (`MaHD`),
  KEY `IX_thanhtoan_trangthai` (`TrangThai`),
  CONSTRAINT `FK_thanhtoan_hoadon` FOREIGN KEY (`MaHD`) REFERENCES `hoadon` (`MaHD`),
  CONSTRAINT `CK_thanhtoan_sotien` CHECK ((`SoTien` > 0))
) ENGINE=InnoDB AUTO_INCREMENT=6 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

/*Data for the table `thanhtoan` */

insert  into `thanhtoan`(`MaGiaoDich`,`MaHD`,`MaGiaoDichVNPay`,`SoTien`,`PhuongThuc`,`TrangThai`,`MaNganHang`,`MaGiaoDichNganHang`,`MaPhanHoi`,`LoaiGiaoDich`,`ThoiGianThanhToan`,`NgayTao`,`NgayCapNhat`) values 
(1,'CF269B','E8DE1BCD9BBC6DD218DC',43000.00,'vnpay','that_bai',NULL,NULL,NULL,'PAY',NULL,'2026-12-01 16:20:57','2026-12-01 16:33:32'),
(2,'FBD61C','E62EFE43190713D8196C',105000.00,'vnpay','cho_thanh_toan',NULL,NULL,NULL,'PAY',NULL,'2026-12-01 16:31:28','2026-12-01 16:31:28'),
(3,'CF269B','7155638975649D8DC086',43000.00,'vnpay','cho_thanh_toan',NULL,NULL,NULL,'PAY',NULL,'2026-12-01 16:33:32','2026-12-01 16:33:32'),
(4,'E2E8FB','ADA31564EE4293402EB7',99000.00,'vnpay','cho_thanh_toan',NULL,NULL,NULL,'PAY',NULL,'2026-12-16 23:10:48','2026-12-16 23:10:48'),
(5,'F2DE38','5103ADAC434CB032221D',210000.00,'vnpay','cho_thanh_toan',NULL,NULL,NULL,'PAY',NULL,'2026-12-24 09:01:20','2026-12-24 09:01:20');

/*Table structure for table `tonkho` */

DROP TABLE IF EXISTS `tonkho`;

CREATE TABLE `tonkho` (
  `Namthang` date NOT NULL,
  `MaSP` varchar(6) COLLATE utf8mb4_unicode_ci NOT NULL,
  `SlBandau` int NOT NULL DEFAULT '0',
  `SlNhap` int NOT NULL DEFAULT '0',
  `SlBan` int NOT NULL DEFAULT '0',
  `SlConlai` int NOT NULL DEFAULT '0',
  PRIMARY KEY (`Namthang`,`MaSP`),
  KEY `IX_tonkho_masp` (`MaSP`),
  CONSTRAINT `FK_tonkho_sanpham` FOREIGN KEY (`MaSP`) REFERENCES `sanpham` (`MaSP`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

/*Data for the table `tonkho` */

insert  into `tonkho`(`Namthang`,`MaSP`,`SlBandau`,`SlNhap`,`SlBan`,`SlConlai`) values 
('2026-09-01','SP001',50,100,0,150),
('2026-09-01','SP002',50,150,0,200),
('2026-09-01','SP003',20,80,0,100),
('2026-10-01','SP001',150,0,2,148),
('2026-10-01','SP002',200,0,1,199),
('2026-10-01','SP003',100,0,3,97),
('2026-12-01','SP004',80,0,0,80),
('2026-12-01','SP005',120,0,0,120),
('2026-12-01','SP006',20000,0,0,20000),
('2026-12-01','SP007',198,0,0,198),
('2026-12-01','SP008',200,0,0,200),
('2026-12-01','SP009',200,0,0,200),
('2026-12-01','SP010',200,0,0,200),
('2026-12-01','SP011',200,0,0,200),
('2026-12-01','SP012',520,0,0,520),
('2026-12-01','SP013',780,0,0,780),
('2026-12-01','SP014',460,0,0,460),
('2026-12-01','SP015',180,0,1,179),
('2026-12-01','SP016',160,0,0,160),
('2026-12-01','SP017',280,0,0,280),
('2026-12-01','SP018',185,0,0,185),
('2026-12-01','SP019',380,0,0,380),
('2026-12-01','SP020',360,0,0,360),
('2026-12-01','SP021',860,0,0,860),
('2026-12-01','SP022',400,0,0,400),
('2026-12-01','SP023',580,0,1,579),
('2026-12-01','SP024',1020,0,0,1020),
('2026-12-01','SP025',500,0,0,500),
('2026-12-01','SP026',1600,0,0,1600),
('2026-12-01','SP027',390,0,0,390),
('2026-12-01','SP028',950,0,0,950),
('2026-12-01','SP029',879,0,2,877),
('2026-12-01','SP030',10,0,0,10),
('2026-12-01','SP031',10,0,0,10),
('2026-12-01','SP032',10,0,0,10),
('2026-12-01','SP033',10,0,0,10),
('2026-12-01','SP034',10,0,0,10),
('2027-01-01','SP001',148,0,0,148),
('2027-01-01','SP002',199,0,0,199),
('2027-01-01','SP003',97,0,0,97),
('2027-01-01','SP004',80,0,0,80),
('2027-01-01','SP005',120,0,0,120),
('2027-01-01','SP006',20000,0,0,20000),
('2027-01-01','SP007',198,0,0,198),
('2027-01-01','SP008',200,0,0,200),
('2027-01-01','SP009',200,0,0,200),
('2027-01-01','SP010',200,0,0,200),
('2027-01-01','SP011',200,0,0,200),
('2027-01-01','SP012',520,0,0,520),
('2027-01-01','SP013',780,0,0,780),
('2027-01-01','SP014',460,0,0,460),
('2027-01-01','SP015',179,0,0,179),
('2027-01-01','SP016',160,0,0,160),
('2027-01-01','SP017',280,0,0,280),
('2027-01-01','SP018',185,0,0,185),
('2027-01-01','SP019',380,0,0,380),
('2027-01-01','SP020',360,0,0,360),
('2027-01-01','SP021',860,0,0,860),
('2027-01-01','SP022',400,0,0,400),
('2027-01-01','SP023',579,0,0,579),
('2027-01-01','SP024',1020,0,0,1020),
('2027-01-01','SP025',500,0,0,500),
('2027-01-01','SP026',1600,0,0,1600),
('2027-01-01','SP027',390,0,0,390),
('2027-01-01','SP028',950,0,0,950),
('2027-01-01','SP029',877,0,0,877),
('2027-01-01','SP030',10,0,0,10),
('2027-01-01','SP031',10,0,0,10),
('2027-01-01','SP032',10,0,0,10),
('2027-01-01','SP033',10,0,0,10),
('2027-01-01','SP034',10,0,0,10);

/*Table structure for table `xacnhan_email` */

DROP TABLE IF EXISTS `xacnhan_email`;

CREATE TABLE `xacnhan_email` (
  `Email` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
  `token_hash` char(64) COLLATE utf8mb4_unicode_ci NOT NULL,
  `tao_luc` datetime NOT NULL,
  `het_han_luc` datetime NOT NULL,
  PRIMARY KEY (`Email`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

/*Data for the table `xacnhan_email` */

insert  into `xacnhan_email`(`Email`,`token_hash`,`tao_luc`,`het_han_luc`) values 
('chinhxipo01@gmail.com','8897da5f9922635f018933b784e5cf7fbfc0e5a48841fb2fd7ed1339fca0848a','2026-11-16 17:48:33','2026-11-16 17:58:33');

/* Trigger structure for table `cthoadon` */

DELIMITER $$

/*!50003 DROP TRIGGER*//*!50032 IF EXISTS */ /*!50003 `trg_cthoadon_bi` */$$

/*!50003 CREATE */ /*!50017 DEFINER = 'root'@'localhost' */ /*!50003 TRIGGER `trg_cthoadon_bi` BEFORE INSERT ON `cthoadon` FOR EACH ROW BEGIN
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
END */$$


DELIMITER ;

/* Trigger structure for table `cthoadon` */

DELIMITER $$

/*!50003 DROP TRIGGER*//*!50032 IF EXISTS */ /*!50003 `trg_cthoadon_ai` */$$

/*!50003 CREATE */ /*!50017 DEFINER = 'root'@'localhost' */ /*!50003 TRIGGER `trg_cthoadon_ai` AFTER INSERT ON `cthoadon` FOR EACH ROW BEGIN
    CALL sp_CapNhat(NEW.MaSP, (SELECT Ngaylap FROM hoadon WHERE MaHD = NEW.MaHD));
END */$$


DELIMITER ;

/* Trigger structure for table `cthoadon` */

DELIMITER $$

/*!50003 DROP TRIGGER*//*!50032 IF EXISTS */ /*!50003 `trg_cthoadon_tongtien_ai` */$$

/*!50003 CREATE */ /*!50017 DEFINER = 'root'@'localhost' */ /*!50003 TRIGGER `trg_cthoadon_tongtien_ai` AFTER INSERT ON `cthoadon` FOR EACH ROW BEGIN
    CALL sp_TinhTongTienHoaDon(NEW.MaHD);
END */$$


DELIMITER ;

/* Trigger structure for table `cthoadon` */

DELIMITER $$

/*!50003 DROP TRIGGER*//*!50032 IF EXISTS */ /*!50003 `trg_cthoadon_bu` */$$

/*!50003 CREATE */ /*!50017 DEFINER = 'root'@'localhost' */ /*!50003 TRIGGER `trg_cthoadon_bu` BEFORE UPDATE ON `cthoadon` FOR EACH ROW BEGIN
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
END */$$


DELIMITER ;

/* Trigger structure for table `cthoadon` */

DELIMITER $$

/*!50003 DROP TRIGGER*//*!50032 IF EXISTS */ /*!50003 `trg_cthoadon_au` */$$

/*!50003 CREATE */ /*!50017 DEFINER = 'root'@'localhost' */ /*!50003 TRIGGER `trg_cthoadon_au` AFTER UPDATE ON `cthoadon` FOR EACH ROW BEGIN
    CALL sp_CapNhat(OLD.MaSP, (SELECT Ngaylap FROM hoadon WHERE MaHD = OLD.MaHD));
    CALL sp_CapNhat(NEW.MaSP, (SELECT Ngaylap FROM hoadon WHERE MaHD = NEW.MaHD));
END */$$


DELIMITER ;

/* Trigger structure for table `cthoadon` */

DELIMITER $$

/*!50003 DROP TRIGGER*//*!50032 IF EXISTS */ /*!50003 `trg_cthoadon_tongtien_au` */$$

/*!50003 CREATE */ /*!50017 DEFINER = 'root'@'localhost' */ /*!50003 TRIGGER `trg_cthoadon_tongtien_au` AFTER UPDATE ON `cthoadon` FOR EACH ROW BEGIN
    CALL sp_TinhTongTienHoaDon(OLD.MaHD);
    IF OLD.MaHD <> NEW.MaHD THEN
        CALL sp_TinhTongTienHoaDon(NEW.MaHD);
    END IF;
END */$$


DELIMITER ;

/* Trigger structure for table `cthoadon` */

DELIMITER $$

/*!50003 DROP TRIGGER*//*!50032 IF EXISTS */ /*!50003 `trg_cthoadon_ad` */$$

/*!50003 CREATE */ /*!50017 DEFINER = 'root'@'localhost' */ /*!50003 TRIGGER `trg_cthoadon_ad` AFTER DELETE ON `cthoadon` FOR EACH ROW BEGIN
    CALL sp_CapNhat(OLD.MaSP, (SELECT Ngaylap FROM hoadon WHERE MaHD = OLD.MaHD));
END */$$


DELIMITER ;

/* Trigger structure for table `cthoadon` */

DELIMITER $$

/*!50003 DROP TRIGGER*//*!50032 IF EXISTS */ /*!50003 `trg_cthoadon_tongtien_ad` */$$

/*!50003 CREATE */ /*!50017 DEFINER = 'root'@'localhost' */ /*!50003 TRIGGER `trg_cthoadon_tongtien_ad` AFTER DELETE ON `cthoadon` FOR EACH ROW BEGIN
    CALL sp_TinhTongTienHoaDon(OLD.MaHD);
END */$$


DELIMITER ;

/* Trigger structure for table `ctpnhap` */

DELIMITER $$

/*!50003 DROP TRIGGER*//*!50032 IF EXISTS */ /*!50003 `trg_ctpnhap_ai` */$$

/*!50003 CREATE */ /*!50017 DEFINER = 'root'@'localhost' */ /*!50003 TRIGGER `trg_ctpnhap_ai` AFTER INSERT ON `ctpnhap` FOR EACH ROW BEGIN
    CALL sp_CapNhat(NEW.MaSP, (SELECT Ngaynhap FROM pnhap WHERE MaPN = NEW.MaPN));
END */$$


DELIMITER ;

/* Trigger structure for table `ctpnhap` */

DELIMITER $$

/*!50003 DROP TRIGGER*//*!50032 IF EXISTS */ /*!50003 `trg_ctpnhap_au` */$$

/*!50003 CREATE */ /*!50017 DEFINER = 'root'@'localhost' */ /*!50003 TRIGGER `trg_ctpnhap_au` AFTER UPDATE ON `ctpnhap` FOR EACH ROW BEGIN
    CALL sp_CapNhat(OLD.MaSP, (SELECT Ngaynhap FROM pnhap WHERE MaPN = OLD.MaPN));
    CALL sp_CapNhat(NEW.MaSP, (SELECT Ngaynhap FROM pnhap WHERE MaPN = NEW.MaPN));
END */$$


DELIMITER ;

/* Trigger structure for table `ctpnhap` */

DELIMITER $$

/*!50003 DROP TRIGGER*//*!50032 IF EXISTS */ /*!50003 `trg_ctpnhap_ad` */$$

/*!50003 CREATE */ /*!50017 DEFINER = 'root'@'localhost' */ /*!50003 TRIGGER `trg_ctpnhap_ad` AFTER DELETE ON `ctpnhap` FOR EACH ROW BEGIN
    CALL sp_CapNhat(OLD.MaSP, (SELECT Ngaynhap FROM pnhap WHERE MaPN = OLD.MaPN));
END */$$


DELIMITER ;

/* Trigger structure for table `hoadon` */

DELIMITER $$

/*!50003 DROP TRIGGER*//*!50032 IF EXISTS */ /*!50003 `trg_hoadon_au` */$$

/*!50003 CREATE */ /*!50017 DEFINER = 'root'@'localhost' */ /*!50003 TRIGGER `trg_hoadon_au` AFTER UPDATE ON `hoadon` FOR EACH ROW BEGIN
    IF NOT (OLD.Ngaylap <=> NEW.Ngaylap) OR NOT (OLD.TrangThai <=> NEW.TrangThai) THEN
        CALL sp_CapNhatHoaDon(NEW.MaHD, OLD.Ngaylap);
        IF OLD.Ngaylap <> NEW.Ngaylap THEN
            CALL sp_CapNhatHoaDon(NEW.MaHD, NEW.Ngaylap);
        END IF;
    END IF;
END */$$


DELIMITER ;

/* Trigger structure for table `hoadon` */

DELIMITER $$

/*!50003 DROP TRIGGER*//*!50032 IF EXISTS */ /*!50003 `trg_hoadon_bd` */$$

/*!50003 CREATE */ /*!50017 DEFINER = 'root'@'localhost' */ /*!50003 TRIGGER `trg_hoadon_bd` BEFORE DELETE ON `hoadon` FOR EACH ROW BEGIN
    DELETE FROM cthoadon WHERE MaHD = OLD.MaHD;
END */$$


DELIMITER ;

/* Trigger structure for table `pnhap` */

DELIMITER $$

/*!50003 DROP TRIGGER*//*!50032 IF EXISTS */ /*!50003 `trg_pnhap_au` */$$

/*!50003 CREATE */ /*!50017 DEFINER = 'root'@'localhost' */ /*!50003 TRIGGER `trg_pnhap_au` AFTER UPDATE ON `pnhap` FOR EACH ROW BEGIN
    IF NOT (OLD.Ngaynhap <=> NEW.Ngaynhap) THEN
        CALL sp_CapNhatPhieuNhap(NEW.MaPN, OLD.Ngaynhap);
        CALL sp_CapNhatPhieuNhap(NEW.MaPN, NEW.Ngaynhap);
    END IF;
END */$$


DELIMITER ;

/* Trigger structure for table `pnhap` */

DELIMITER $$

/*!50003 DROP TRIGGER*//*!50032 IF EXISTS */ /*!50003 `trg_pnhap_bd` */$$

/*!50003 CREATE */ /*!50017 DEFINER = 'root'@'localhost' */ /*!50003 TRIGGER `trg_pnhap_bd` BEFORE DELETE ON `pnhap` FOR EACH ROW BEGIN
    DELETE FROM ctpnhap WHERE MaPN = OLD.MaPN;
END */$$


DELIMITER ;

/* Trigger structure for table `sanpham` */

DELIMITER $$

/*!50003 DROP TRIGGER*//*!50032 IF EXISTS */ /*!50003 `trg_sanpham_ai` */$$

/*!50003 CREATE */ /*!50017 DEFINER = 'root'@'localhost' */ /*!50003 TRIGGER `trg_sanpham_ai` AFTER INSERT ON `sanpham` FOR EACH ROW BEGIN
    INSERT IGNORE INTO tonkho (Namthang, MaSP, SlBandau)
    VALUES (DATE_SUB(CURDATE(), INTERVAL DAYOFMONTH(CURDATE()) - 1 DAY), NEW.MaSP, NEW.Soluong);
END */$$


DELIMITER ;

/* Trigger structure for table `tonkho` */

DELIMITER $$

/*!50003 DROP TRIGGER*//*!50032 IF EXISTS */ /*!50003 `trg_tonkho_bi` */$$

/*!50003 CREATE */ /*!50017 DEFINER = 'root'@'localhost' */ /*!50003 TRIGGER `trg_tonkho_bi` BEFORE INSERT ON `tonkho` FOR EACH ROW BEGIN
    SET NEW.Namthang = DATE_SUB(NEW.Namthang, INTERVAL DAYOFMONTH(NEW.Namthang) - 1 DAY);
    SET NEW.SlConlai = NEW.SlBandau + NEW.SlNhap - NEW.SlBan;
END */$$


DELIMITER ;

/* Trigger structure for table `tonkho` */

DELIMITER $$

/*!50003 DROP TRIGGER*//*!50032 IF EXISTS */ /*!50003 `trg_tonkho_bu` */$$

/*!50003 CREATE */ /*!50017 DEFINER = 'root'@'localhost' */ /*!50003 TRIGGER `trg_tonkho_bu` BEFORE UPDATE ON `tonkho` FOR EACH ROW BEGIN
    SET NEW.Namthang = DATE_SUB(NEW.Namthang, INTERVAL DAYOFMONTH(NEW.Namthang) - 1 DAY);
    SET NEW.SlConlai = NEW.SlBandau + NEW.SlNhap - NEW.SlBan;
END */$$


DELIMITER ;

/*!50106 set global event_scheduler = 1*/;

/* Event structure for event `ev_ChuyenThangTonKho` */

/*!50106 DROP EVENT IF EXISTS `ev_ChuyenThangTonKho`*/;

DELIMITER $$

/*!50106 CREATE DEFINER=`root`@`localhost` EVENT `ev_ChuyenThangTonKho` ON SCHEDULE EVERY 1 MONTH STARTS '2027-01-01 00:00:05' ON COMPLETION NOT PRESERVE ENABLE DO CALL sp_TaoTonKhoThang(CURDATE()) */$$
DELIMITER ;

/* Function  structure for function  `fn_TinhVaoKho` */

/*!50003 DROP FUNCTION IF EXISTS `fn_TinhVaoKho` */;
DELIMITER $$

/*!50003 CREATE DEFINER=`root`@`localhost` FUNCTION `fn_TinhVaoKho`(
    p_trangthai VARCHAR(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci) RETURNS tinyint
    NO SQL
    DETERMINISTIC
BEGIN
    RETURN IF(p_trangthai IN ('hoan_thanh'), 1, 0);
END */$$
DELIMITER ;

/* Procedure structure for procedure `sp_CapNhat` */

/*!50003 DROP PROCEDURE IF EXISTS  `sp_CapNhat` */;

DELIMITER $$

/*!50003 CREATE DEFINER=`root`@`localhost` PROCEDURE `sp_CapNhat`(
    IN p_masp VARCHAR(6) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
    IN p_ngay DATE)
BEGIN
    DECLARE v_thang DATE;
    IF p_masp IS NOT NULL AND p_ngay IS NOT NULL THEN
        SET v_thang = DATE_SUB(p_ngay, INTERVAL DAYOFMONTH(p_ngay) - 1 DAY);
        CALL sp_TinhLaiTonKho(p_masp, v_thang);
        CALL sp_TinhLaiDoanhThu(p_masp, v_thang);
    END IF;
END */$$
DELIMITER ;

/* Procedure structure for procedure `sp_CapNhatHoaDon` */

/*!50003 DROP PROCEDURE IF EXISTS  `sp_CapNhatHoaDon` */;

DELIMITER $$

/*!50003 CREATE DEFINER=`root`@`localhost` PROCEDURE `sp_CapNhatHoaDon`(
    IN p_mahd VARCHAR(20) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
    IN p_ngay DATE)
BEGIN
    DECLARE v_masp VARCHAR(6) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
    SET v_masp = (SELECT MIN(MaSP) FROM cthoadon WHERE MaHD = p_mahd);
    WHILE v_masp IS NOT NULL DO
        CALL sp_CapNhat(v_masp, p_ngay);
        SET v_masp = (SELECT MIN(MaSP) FROM cthoadon WHERE MaHD = p_mahd AND MaSP > v_masp);
    END WHILE;
END */$$
DELIMITER ;

/* Procedure structure for procedure `sp_CapNhatPhieuNhap` */

/*!50003 DROP PROCEDURE IF EXISTS  `sp_CapNhatPhieuNhap` */;

DELIMITER $$

/*!50003 CREATE DEFINER=`root`@`localhost` PROCEDURE `sp_CapNhatPhieuNhap`(
    IN p_mapn VARCHAR(8) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
    IN p_ngay DATE)
BEGIN
    DECLARE v_masp VARCHAR(6) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
    SET v_masp = (SELECT MIN(MaSP) FROM ctpnhap WHERE MaPN = p_mapn);
    WHILE v_masp IS NOT NULL DO
        CALL sp_CapNhat(v_masp, p_ngay);
        SET v_masp = (SELECT MIN(MaSP) FROM ctpnhap WHERE MaPN = p_mapn AND MaSP > v_masp);
    END WHILE;
END */$$
DELIMITER ;

/* Procedure structure for procedure `sp_TaoTonKhoThang` */

/*!50003 DROP PROCEDURE IF EXISTS  `sp_TaoTonKhoThang` */;

DELIMITER $$

/*!50003 CREATE DEFINER=`root`@`localhost` PROCEDURE `sp_TaoTonKhoThang`(IN p_thang DATE)
BEGIN
    SET p_thang = DATE_SUB(p_thang, INTERVAL DAYOFMONTH(p_thang) - 1 DAY);
    INSERT IGNORE INTO tonkho (Namthang, MaSP, SlBandau, SlNhap, SlBan)
    SELECT p_thang, t.MaSP, t.SlConlai, 0, 0
      FROM tonkho t
     WHERE t.Namthang = (SELECT MAX(x.Namthang) FROM tonkho x
                          WHERE x.MaSP = t.MaSP AND x.Namthang < p_thang);
END */$$
DELIMITER ;

/* Procedure structure for procedure `sp_TinhLaiDoanhThu` */

/*!50003 DROP PROCEDURE IF EXISTS  `sp_TinhLaiDoanhThu` */;

DELIMITER $$

/*!50003 CREATE DEFINER=`root`@`localhost` PROCEDURE `sp_TinhLaiDoanhThu`(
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
END */$$
DELIMITER ;

/* Procedure structure for procedure `sp_TinhLaiTatCa` */

/*!50003 DROP PROCEDURE IF EXISTS  `sp_TinhLaiTatCa` */;

DELIMITER $$

/*!50003 CREATE DEFINER=`root`@`localhost` PROCEDURE `sp_TinhLaiTatCa`()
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
END */$$
DELIMITER ;

/* Procedure structure for procedure `sp_TinhLaiTonKho` */

/*!50003 DROP PROCEDURE IF EXISTS  `sp_TinhLaiTonKho` */;

DELIMITER $$

/*!50003 CREATE DEFINER=`root`@`localhost` PROCEDURE `sp_TinhLaiTonKho`(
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
END */$$
DELIMITER ;

/* Procedure structure for procedure `sp_TinhTongTienHoaDon` */

/*!50003 DROP PROCEDURE IF EXISTS  `sp_TinhTongTienHoaDon` */;

DELIMITER $$

/*!50003 CREATE DEFINER=`root`@`localhost` PROCEDURE `sp_TinhTongTienHoaDon`(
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
END */$$
DELIMITER ;

/*!40101 SET SQL_MODE=@OLD_SQL_MODE */;
/*!40014 SET FOREIGN_KEY_CHECKS=@OLD_FOREIGN_KEY_CHECKS */;
/*!40014 SET UNIQUE_CHECKS=@OLD_UNIQUE_CHECKS */;
/*!40111 SET SQL_NOTES=@OLD_SQL_NOTES */;
