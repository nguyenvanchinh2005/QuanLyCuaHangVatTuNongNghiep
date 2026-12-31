<?php
declare(strict_types=1);

final class PaymentData
{
    public function __construct(private PDO $database)
    {
    }

    /**
     * Tạo một lần thanh toán mới cho hóa đơn của chính khách hàng đang đăng nhập.
     * Mỗi lần thử thanh toán có MaGiaoDichVNPay riêng.
     */
    public function taoGiaoDich(string $maHD, string $maTK): array
    {
        $this->database->beginTransaction();

        try {
            $timHoaDon = $this->database->prepare(
                'SELECT h.MaHD, h.MaKH, h.TongTien, h.TrangThai,
                        h.TrangThaiThanhToan, h.PhuongThucThanhToan,
                        h.NgayTao <= DATE_SUB(NOW(), INTERVAL 1 HOUR) AS DaQuaHan
                 FROM hoadon h
                 INNER JOIN taikhoan t ON t.MaKH = h.MaKH
                 WHERE h.MaHD = :maHD AND t.MaTK = :maTK
                 FOR UPDATE'
            );
            $timHoaDon->execute([
                'maHD' => $maHD,
                'maTK' => $maTK,
            ]);

            $hoaDon = $timHoaDon->fetch();

            if ($hoaDon === false) {
                throw new OrderException(
                    'order_not_found',
                    404,
                    'Không tìm thấy hóa đơn thuộc tài khoản này.'
                );
            }

            if ((string) $hoaDon['PhuongThucThanhToan'] !== 'vnpay') {
                throw new OrderException(
                    'invalid_payment_method',
                    409,
                    'Hóa đơn không sử dụng phương thức VNPay.'
                );
            }

            if ((string) $hoaDon['TrangThaiThanhToan'] !== 'cho_thanh_toan') {
                throw new OrderException(
                    'order_not_payable',
                    409,
                    'Hóa đơn không ở trạng thái chờ thanh toán.'
                );
            }

            if ((int) $hoaDon['DaQuaHan'] === 1) {
                throw new OrderException(
                    'order_payment_expired',
                    409,
                    'Đơn VNPay đã quá hạn thanh toán. Vui lòng tạo đơn hàng mới.'
                );
            }

            if (in_array((string) $hoaDon['TrangThai'], ['da_huy', 'da_hoan_hang', 'giao_that_bai'], true)) {
                throw new OrderException(
                    'order_cancelled',
                    409,
                    'Không thể thanh toán hóa đơn đã hủy hoặc hoàn hàng.'
                );
            }

            $soTien = (int) round((float) $hoaDon['TongTien']);
            if ($soTien < 1) {
                throw new OrderException(
                    'invalid_order_amount',
                    409,
                    'Tổng tiền hóa đơn không hợp lệ.'
                );
            }

            $maGiaoDichVNPay = strtoupper(bin2hex(random_bytes(10)));

            // Đóng các lần thử thanh toán cũ còn treo của hóa đơn này
            $dongGiaoDichCu = $this->database->prepare(
                'UPDATE thanhtoan
                SET TrangThai = :trangThaiMoi, NgayCapNhat = NOW()
                WHERE MaHD = :maHD AND TrangThai = :trangThaiCu'
            );
            $dongGiaoDichCu->execute([
                'trangThaiMoi' => 'that_bai',
                'maHD' => $maHD,
                'trangThaiCu' => 'cho_thanh_toan',
            ]);

            $taoGiaoDich = $this->database->prepare(
                'INSERT INTO thanhtoan (
                    MaHD,
                    MaGiaoDichVNPay,
                    SoTien,
                    PhuongThuc,
                    TrangThai,
                    MaNganHang,
                    MaGiaoDichNganHang,
                    MaPhanHoi,
                    LoaiGiaoDich,
                    ThoiGianThanhToan,
                    NgayTao,
                    NgayCapNhat
                ) VALUES (
                    :maHD,
                    :maGiaoDichVNPay,
                    :soTien,
                    :phuongThuc,
                    :trangThai,
                    NULL,
                    NULL,
                    NULL,
                    :loaiGiaoDich,
                    NULL,
                    NOW(),
                    NOW()
                )'
            );

            $taoGiaoDich->execute([
                'maHD' => $maHD,
                'maGiaoDichVNPay' => $maGiaoDichVNPay,
                'soTien' => $soTien,
                'phuongThuc' => 'vnpay',
                'trangThai' => 'cho_thanh_toan',
                'loaiGiaoDich' => 'PAY',
            ]);

            $maGiaoDich = (int) $this->database->lastInsertId();

            $this->database->commit();

            return [
                'MaHD' => (string) $hoaDon['MaHD'],
                'MaGiaoDich' => $maGiaoDich,
                'MaGiaoDichVNPay' => $maGiaoDichVNPay,
                'SoTien' => $soTien,
            ];
        } catch (Throwable $loi) {
            if ($this->database->inTransaction()) {
                $this->database->rollBack();
            }
            throw $loi;
        }
    }

    /**
     * Lấy thông tin giao dịch theo mã giao dịch VNPay (vnp_TxnRef).
     */
    public function layThongTinGiaoDich(string $maGiaoDichVNPay): ?array
    {
        $truyVan = $this->database->prepare(
            'SELECT MaHD, TrangThai, MaPhanHoi
            FROM thanhtoan
            WHERE MaGiaoDichVNPay = :ma'
        );
        $truyVan->execute(['ma' => $maGiaoDichVNPay]);

        $ketQua = $truyVan->fetch();

        return $ketQua === false ? null : $ketQua;
    }

    /**
     * Xử lý thông báo IPN từ VNPay.
     * Trả về mã phản hồi theo định dạng VNPay yêu cầu.
     */
    public function xuLyIpn(array $thamSo): array
    {
        $maGiaoDichVNPay = (string) ($thamSo['vnp_TxnRef'] ?? '');
        $maPhanHoi = (string) ($thamSo['vnp_ResponseCode'] ?? '');
        $maKetQua = (string) ($thamSo['vnp_TransactionStatus'] ?? '');
        $soTienNhan = (int) ($thamSo['vnp_Amount'] ?? 0);
        $maNganHang = (string) ($thamSo['vnp_BankCode'] ?? '');
        $maGiaoDichNganHang = (string) ($thamSo['vnp_TransactionNo'] ?? '');

        if ($maGiaoDichVNPay === '' || $soTienNhan < 1) {
            return ['RspCode' => '99', 'Message' => 'Invalid request'];
        }

        $this->database->beginTransaction();

        try {
            $timGiaoDich = $this->database->prepare(
                'SELECT tt.MaGiaoDich, tt.MaHD, tt.SoTien, tt.TrangThai,
                        h.TrangThaiThanhToan, h.TrangThai AS TrangThaiDonHang
                 FROM thanhtoan tt
                 INNER JOIN hoadon h ON h.MaHD = tt.MaHD
                 WHERE tt.MaGiaoDichVNPay = :maGiaoDichVNPay
                 FOR UPDATE'
            );
            $timGiaoDich->execute([
                'maGiaoDichVNPay' => $maGiaoDichVNPay,
            ]);

            $giaoDich = $timGiaoDich->fetch();

            if ($giaoDich === false) {
                $this->database->rollBack();
                return ['RspCode' => '01', 'Message' => 'Order not found'];
            }

            if ((int) round((float) $giaoDich['SoTien'] * 100) !== $soTienNhan) {
                $this->database->rollBack();
                return ['RspCode' => '04', 'Message' => 'Invalid amount'];
            }

            // VNPay có thể gửi IPN nhiều lần. Nếu giao dịch đã xử lý thì không xử lý lại.
            if ((string) $giaoDich['TrangThai'] === 'da_thanh_toan') {
                $this->database->commit();
                return ['RspCode' => '02', 'Message' => 'Order already confirmed'];
            }

            $thanhCong = $maPhanHoi === '00' && $maKetQua === '00';

            if ($thanhCong) {
                if (in_array(
                    (string) $giaoDich['TrangThaiDonHang'],
                    ['da_huy', 'da_hoan_hang', 'giao_that_bai'],
                    true
                )) {
                    $this->database->rollBack();
                    return ['RspCode' => '09', 'Message' => 'Order already cancelled'];
                }

                $capNhatGiaoDich = $this->database->prepare(
                    'UPDATE thanhtoan
                     SET TrangThai = :trangThai,
                         MaNganHang = :maNganHang,
                         MaGiaoDichNganHang = :maGiaoDichNganHang,
                         MaPhanHoi = :maPhanHoi,
                         ThoiGianThanhToan = NOW(),
                         NgayCapNhat = NOW()
                     WHERE MaGiaoDich = :maGiaoDich'
                );

                $capNhatGiaoDich->execute([
                    'trangThai' => 'da_thanh_toan',
                    'maNganHang' => $maNganHang !== '' ? $maNganHang : null,
                    'maGiaoDichNganHang' => $maGiaoDichNganHang !== '' ? $maGiaoDichNganHang : null,
                    'maPhanHoi' => $maPhanHoi,
                    'maGiaoDich' => $giaoDich['MaGiaoDich'],
                ]);

                $capNhatHoaDon = $this->database->prepare(
                    'UPDATE hoadon
                     SET TrangThaiThanhToan = :trangThaiThanhToan,
                         TrangThai = CASE
                             WHEN TrangThai = \'cho_xac_nhan\' THEN \'dang_xu_ly\'
                             ELSE TrangThai
                         END,
                         NgayThanhToan = COALESCE(NgayThanhToan, NOW())
                     WHERE MaHD = :maHD
                       AND TrangThaiThanhToan = :trangThaiCu'
                );

                $capNhatHoaDon->execute([
                    'trangThaiThanhToan' => 'da_thanh_toan',
                    'maHD' => $giaoDich['MaHD'],
                    'trangThaiCu' => 'cho_thanh_toan',
                ]);

                if ($capNhatHoaDon->rowCount() === 0) {
                    // Hóa đơn đã được thanh toán bởi giao dịch khác
                    error_log('VNPay: THANH TOAN TRUNG cho hoa don ' . $giaoDich['MaHD']
                        . ', giao dich ' . $maGiaoDichVNPay . ' can hoan tien.');
                }
            } else {
                $capNhatGiaoDich = $this->database->prepare(
                    'UPDATE thanhtoan
                     SET TrangThai = :trangThai,
                         MaNganHang = :maNganHang,
                         MaGiaoDichNganHang = :maGiaoDichNganHang,
                         MaPhanHoi = :maPhanHoi,
                         NgayCapNhat = NOW()
                     WHERE MaGiaoDich = :maGiaoDich
                       AND TrangThai = :trangThaiCu'
                );

                $capNhatGiaoDich->execute([
                    'trangThai' => 'that_bai',
                    'maNganHang' => $maNganHang !== '' ? $maNganHang : null,
                    'maGiaoDichNganHang' => $maGiaoDichNganHang !== '' ? $maGiaoDichNganHang : null,
                    'maPhanHoi' => $maPhanHoi,
                    'maGiaoDich' => $giaoDich['MaGiaoDich'],
                    'trangThaiCu' => 'cho_thanh_toan',
                ]);
            }

            $this->database->commit();

            return ['RspCode' => '00', 'Message' => 'Confirm Success'];
        } catch (Throwable $loi) {
            if ($this->database->inTransaction()) {
                $this->database->rollBack();
            }
            error_log('VNPay IPN error: ' . $loi->getMessage());

            return ['RspCode' => '99', 'Message' => 'Unknown error'];
        }
    }
}
