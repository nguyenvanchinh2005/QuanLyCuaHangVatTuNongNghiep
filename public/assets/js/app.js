const KHOA_YEU_THICH = "vuon_pho_yeu_thich_v1";
const KHOA_TAI_KHOAN_GAN_NHAT = "vuon_pho_tai_khoan_gan_nhat_v1";
const TIEN_TO_KHOA_GIO_HANG = "vuon_pho_gio_hang_v1_";
let duLieuLuu = null;
let danhSachGoiYCaNhan = [];
let loiTaiGoiYCaNhan = false;

function apDungGiaoDien(giaoDien) {
  const dangSang = giaoDien === "light";
  document.documentElement.dataset.theme = giaoDien;
  document.documentElement.classList.toggle("dark", !dangSang);
  document.body.dataset.theme = giaoDien;
  document.querySelectorAll("[data-doi-giao-dien]").forEach((nut) => {
    const icon = nut.querySelector(".material-symbols-outlined");
    const nhan = dangSang
      ? "Chuyển sang giao diện tối"
      : "Chuyển sang giao diện sáng";
    if (icon) icon.textContent = dangSang ? "dark_mode" : "light_mode";
    nut.setAttribute("aria-label", nhan);
    nut.setAttribute("aria-pressed", dangSang ? "true" : "false");
    const sr = nut.querySelector(".sr-only");
    if (sr) sr.textContent = dangSang ? "Giao diện tối" : "Giao diện sáng";
  });
  document
    .querySelector('meta[name="theme-color"]')
    ?.setAttribute("content", dangSang ? "#f6f7f3" : "#0c1512");
}

document.querySelectorAll("[data-doi-giao-dien]").forEach((nut) => {
  nut.addEventListener("click", () => {
    const tiepTheo =
      document.documentElement.dataset.theme === "light" ? "dark" : "light";
    try {
      localStorage.setItem("vuon_pho_theme", tiepTheo);
    } catch {}
    apDungGiaoDien(tiepTheo);
  });
});
apDungGiaoDien(document.documentElement.dataset.theme || "dark");

// ============================================================================
// LUỒNG QUẢN LÝ LƯU TRỮ GIỎ HÀNG THEO TÀI KHOẢN (KHÔNG DÙNG SQL)
// ============================================================================

// 1. Xác định mã định danh tài khoản đang đăng nhập hoặc tài khoản gần nhất
function layDinhDanhTaiKhoanHienTai() {
  if (duLieuLuu && duLieuLuu.taiKhoan) {
    return duLieuLuu.taiKhoan.id || duLieuLuu.taiKhoan.tenTaiKhoan || "";
  }
  try {
    return localStorage.getItem(KHOA_TAI_KHOAN_GAN_NHAT) || "";
  } catch {
    return "";
  }
}

// 2. Tạo khóa định danh riêng cho từng tài khoản trong localStorage
function layKhoaGioHangHienTai() {
  const dinhDanh = layDinhDanhTaiKhoanHienTai();
  return dinhDanh
    ? `${TIEN_TO_KHOA_GIO_HANG}${dinhDanh}`
    : `${TIEN_TO_KHOA_GIO_HANG}khach`;
}

// 3. Đọc dữ liệu giỏ hàng từ localStorage theo khóa tài khoản
function docGioHangTuStorage(khoa = layKhoaGioHangHienTai()) {
  try {
    const raw = localStorage.getItem(khoa);
    if (!raw) return [];
    const duLieu = JSON.parse(raw);
    return Array.isArray(duLieu)
      ? duLieu.filter(
          (mon) =>
            mon && typeof mon.MaSP === "string" && Number(mon.soLuong) > 0,
        )
      : [];
  } catch {
    return [];
  }
}

// 4. Lưu dữ liệu giỏ hàng hiện tại vào localStorage theo tài khoản
function luuGioHangVaoStorage() {
  try {
    const khoa = layKhoaGioHangHienTai();
    localStorage.setItem(khoa, JSON.stringify(duLieuLuu.gioHang || []));
  } catch {
    // Bỏ qua nếu localStorage bị đầy hoặc bị trình duyệt chặn
  }
}

// 5. Đồng bộ giỏ hàng khi người dùng đăng nhập (gộp giỏ hàng khách vào tài khoản)
function dongBoGioHangKhiDangNhap(taiKhoanMoi) {
  // Tài khoản không có quyền giỏ hàng (nhân viên/admin): không gộp, giữ nguyên giỏ khách.
  if (
    !(
      Array.isArray(taiKhoanMoi?.quyen) &&
      taiKhoanMoi.quyen.includes("gio_hang.dung")
    )
  ) {
    duLieuLuu.gioHang = [];
    capNhatHienThiGioHang();
    return;
  }
  const khoaKhach = `${TIEN_TO_KHOA_GIO_HANG}khach`;
  const gioHangKhach = docGioHangTuStorage(khoaKhach);

  const dinhDanhMoi = taiKhoanMoi?.id || taiKhoanMoi?.tenTaiKhoan || "";
  const khoaTaiKhoan = dinhDanhMoi
    ? `${TIEN_TO_KHOA_GIO_HANG}${dinhDanhMoi}`
    : khoaKhach;
  const gioHangTaiKhoan = docGioHangTuStorage(khoaTaiKhoan);

  // Nếu khách có chọn hàng trước khi đăng nhập, gộp hàng đó vào tài khoản
  if (gioHangKhach.length > 0 && khoaTaiKhoan !== khoaKhach) {
    gioHangKhach.forEach((monKhach) => {
      const monDaCo = gioHangTaiKhoan.find((m) => m.MaSP === monKhach.MaSP);
      if (monDaCo) {
        monDaCo.soLuong += monKhach.soLuong;
      } else {
        gioHangTaiKhoan.push(monKhach);
      }
    });
    // Xóa giỏ hàng khách tạm thời sau khi đã gộp
    try {
      localStorage.removeItem(khoaKhach);
    } catch {}
  }

  duLieuLuu.gioHang = gioHangTaiKhoan;
  luuGioHangVaoStorage();
  capNhatHienThiGioHang();
}

// 6. Đồng bộ giỏ hàng khi người dùng đăng xuất (chuyển về giỏ hàng khách)
function dongBoGioHangKhiDangXuat() {
  const khoaKhach = `${TIEN_TO_KHOA_GIO_HANG}khach`;
  duLieuLuu.gioHang = docGioHangTuStorage(khoaKhach);
  capNhatHienThiGioHang();
}

function docDanhSachYeuThich() {
  try {
    const duLieu = JSON.parse(localStorage.getItem(KHOA_YEU_THICH) || "[]");
    return Array.isArray(duLieu) ? duLieu : [];
  } catch {
    return [];
  }
}

const duLieuMacDinh = {
  sanPham: [],
  benhCay: [],
  nguoiDung: [],
  gioHang: docGioHangTuStorage(),
  donHang: [],
  taiKhoan: null,
  yeuThich: docDanhSachYeuThich(),
};
duLieuLuu = structuredClone(duLieuMacDinh);
const duLieuQuanTri = { donHang: [], taiKhoan: [], nhaCungCap: [] };
let dangTaiNhaCungCapQuanTri = false;
let daTaiNhaCungCapQuanTri = false;
let dangTaiSanPham = true;
let loiTaiSanPham = false;
let dangTaiDuLieuQuanTri = false;
let daTaiDuLieuQuanTri = false;
let loiTaiDuLieuQuanTri = false;
let dangTaiDonHang = false;
let daTaiDonHang = false;
let loiTaiDonHang = false;
let dangTaoDonHang = false;
let cacPhuongThucThanhToan = [{ ma: "cod", ten: "Thanh toán khi nhận hàng" }];
let toaDoCuaHangMacDinh = [21.010753, 105.932203]; // Dùng let để nhận tọa độ từ API
const trangThaiGiaoHang = {
  viDo: null,
  kinhDo: null,
  diaChiBanDo: "",
  ketQuaShip: null,
};
let banDoGiaoHang = null;
let ghimGiaoHang = null;
let boHuyReverseGeocode = null;
let boHuyTinhShip = null;
const trangVao = document.body.dataset.trangVao || "cua-hang";
const vaiTroYeuCau = document.body.dataset.vaiTroYeuCau || "";
let trangHienTai = trangVao;
let tabQuanTri = "tong-quan";
let tokenCsrf = "";
let cheDoTaiKhoan = "dang-nhap";
let maSanPhamDangSua = null;
let maSanPhamGoiY = "";
let tepAnhSanPhamDaChon = null;
let urlAnhSanPhamXemTruoc = null;
let maNhaCungCapDangSua = null;
let maNhaCungCapGoiY = "";
let tuKhoaNhaCungCap = "";
let phienBanAnhSanPham = 0;
let tuKhoaKho = "";
let locDanhMucKho = "";
let locTonKho = "";
let sapXepKho = "mac-dinh";
let tuKhoaHoaDon = "";
let locTrangThaiHoaDon = "";
const soDonHangMoiTrang = 20;
let trangHoaDonQuanTri = 1;
let trangDonHangKhach = 1;
let tuKhoaTaiKhoan = "";
let tuKhoaBaiVietBenh = "";
let locVaiTroTaiKhoan = "";
let boLocHienTai = {
  tuKhoa: "",
  danhMuc: "",
  nhomDanhMuc: "",
  nhaCungCap: "",
  khoangGia: "",
  giaTu: "",
  giaDen: "",
  chiConHang: false,
  chiYeuThich: false,
};
let thuTuSapXep = "mac-dinh";
const soSanPhamMoiTrang = 8;
let trangSanPham = 1;
let danhMucDangMo = "Đất Sạch & Giá Thể";
let menuDanhMucDangMo = false;
let urlAnhCayXemTruoc = null;
let tepAnhCayDaChon = null;
let boDemGuiOtp = null;
const danhSachDanhMuc = [
  {
    ten: "Đất Sạch & Giá Thể",
    nhom: [
      "Đất sạch trồng rau",
      "Đất trồng cây",
      "Giá thể trồng cây",
      "Xơ dừa & mụn dừa",
      "Đá perlite & vermiculite",
    ],
  },
  {
    ten: "Phân Bón",
    nhom: [
      "Phân hữu cơ",
      "Phân NPK",
      "Phân bón lá",
      "Phân vi sinh",
      "Phân tan chậm",
    ],
  },
  {
    ten: "Hạt Giống",
    nhom: [
      "Hạt giống rau",
      "Hạt giống hoa",
      "Hạt giống củ quả",
      "Hạt giống gia vị",
    ],
  },
  {
    ten: "Kích Thích Sinh Trưởng",
    nhom: ["Kích rễ", "Kích chồi", "Dưỡng lá", "Dưỡng hoa & trái"],
  },
  {
    ten: "Vật Tư Aquaponics",
    nhom: [
      "Máy bơm & sục khí",
      "Ống và phụ kiện",
      "Vật liệu lọc",
      "Dung dịch thủy canh",
    ],
  },
  {
    ten: "Thuốc Bảo Vệ Thực Vật",
    nhom: ["Trừ sâu", "Trừ bệnh", "Trừ nấm", "Chế phẩm sinh học"],
  },
  {
    ten: "Dụng Cụ Làm Vườn",
    nhom: ["Bình tưới", "Dụng cụ chăm sóc", "Kéo cắt tỉa"],
  },
  { ten: "Vật Tư Khác", nhom: ["Vật tư khác"] },
];
let henThongBao;
const oNoiDung = document.getElementById("noi-dung");
const oTimKiem = document.getElementById("oTimKiem");
const oHopTaiKhoan = document.getElementById("hopTaiKhoan");
const oHopBaiViet = document.getElementById("hopBaiViet");
const oHopChiTietSanPham = document.getElementById("hopChiTietSanPham");
const oHopSanPham = document.getElementById("hopSanPham");
const oHopNhaCungCap = document.getElementById("hopNhaCungCap");

function luuDuLieu() {
  capNhatSoGio();
  luuGioHangVaoStorage();
  try {
    localStorage.setItem(KHOA_YEU_THICH, JSON.stringify(duLieuLuu.yeuThich));
  } catch {
    // Bỏ qua nếu trình duyệt chặn localStorage
  }
}

function dongBoBoLocLenUrl() {
  if (vaiTroYeuCau) return;
  const params = new URLSearchParams();
  if (boLocHienTai.tuKhoa) params.set("tu-khoa", boLocHienTai.tuKhoa);
  if (boLocHienTai.danhMuc) params.set("danh-muc", boLocHienTai.danhMuc);
  if (boLocHienTai.nhomDanhMuc) params.set("nhom", boLocHienTai.nhomDanhMuc);
  if (boLocHienTai.nhaCungCap) params.set("ncc", boLocHienTai.nhaCungCap);
  if (boLocHienTai.khoangGia) params.set("muc-gia", boLocHienTai.khoangGia);
  if (boLocHienTai.giaTu) params.set("gia-tu", boLocHienTai.giaTu);
  if (boLocHienTai.giaDen) params.set("gia-den", boLocHienTai.giaDen);
  if (boLocHienTai.chiConHang) params.set("con-hang", "1");
  if (boLocHienTai.chiYeuThich) params.set("yeu-thich", "1");
  if (thuTuSapXep !== "mac-dinh") params.set("sap-xep", thuTuSapXep);

  const chuoiQuery = params.toString();
  const urlMoi = `${window.location.pathname}${chuoiQuery ? `?${chuoiQuery}` : ""}`;
  window.history.replaceState({}, "", urlMoi);
}

function docBoLocTuUrl() {
  if (vaiTroYeuCau) return;
  const params = new URLSearchParams(window.location.search);
  boLocHienTai.tuKhoa = params.get("tu-khoa") || "";
  boLocHienTai.danhMuc = params.get("danh-muc") || "";
  boLocHienTai.nhomDanhMuc = params.get("nhom") || "";
  boLocHienTai.nhaCungCap = params.get("ncc") || "";
  boLocHienTai.khoangGia = params.get("muc-gia") || "";
  boLocHienTai.giaTu = params.get("gia-tu") || "";
  boLocHienTai.giaDen = params.get("gia-den") || "";
  boLocHienTai.chiConHang = params.get("con-hang") === "1";
  boLocHienTai.chiYeuThich = params.get("yeu-thich") === "1";
  thuTuSapXep = params.get("sap-xep") || "mac-dinh";
  if (oTimKiem && boLocHienTai.tuKhoa) {
    oTimKiem.value = boLocHienTai.tuKhoa;
  }
  capNhatNutXoaTimKiem();
}

function khoiTaoNutXoaTimKiem() {
  document.getElementById("nutXoaNhanhTimKiem")?.remove();
  if (!oTimKiem) return;
  oTimKiem.addEventListener("search", () => {
    if (!oTimKiem.value.trim()) {
      dongGoiYTimKiem();
      if (boLocHienTai.tuKhoa) {
        boLocHienTai.tuKhoa = "";
        trangSanPham = 1;
        veCuaHang();
        veIcon();
      }
    }
  });
}

function capNhatNutXoaTimKiem() {}

async function goiApi(duongDan, tuyChon = {}) {
  const phuongThuc = (tuyChon.method || "GET").toUpperCase();
  const headers = new Headers(tuyChon.headers || {});
  headers.set("Accept", "application/json");
  if (!["GET", "HEAD"].includes(phuongThuc)) {
    if (!tokenCsrf)
      throw new Error("Phiên làm việc chưa sẵn sàng. Hãy tải lại trang.");
    headers.set("X-CSRF-Token", tokenCsrf);
  }

  const phanHoi = await fetch(duongDan, {
    ...tuyChon,
    method: phuongThuc,
    credentials: "same-origin",
    headers,
  });
  let duLieu = null;
  if (phanHoi.status !== 204) {
    try {
      duLieu = await phanHoi.json();
    } catch {
      throw new Error("Máy chủ trả về dữ liệu không hợp lệ.");
    }
  }
  if (
    phanHoi.status === 401 &&
    vaiTroYeuCau &&
    !duongDan.startsWith("/api/auth/")
  ) {
    window.location.replace("/index.html?dang-nhap=1");
  }
  if (!phanHoi.ok) {
    const loi = new Error(
      duLieu?.error?.message ||
        duLieu?.thongBao ||
        `Yêu cầu thất bại (HTTP ${phanHoi.status}).`,
    );
    loi.code = duLieu?.error?.code;
    throw loi;
  }
  return duLieu;
}

// Dùng textContent để hiển thị an toàn cả lý do do quản trị viên nhập.
function hopNhanHang(tieuDe, noiDung, luaChon = [["dong", "Tôi đã hiểu"]]) {
  const hop = document.createElement("dialog");
  hop.className = "vp-nhan-hang";
  hop.setAttribute("aria-label", tieuDe);
  const ten = document.createElement("h2");
  ten.textContent = tieuDe;
  const chu = document.createElement("p");
  chu.textContent = noiDung;
  hop.append(ten, chu);
  for (const [ma, nhan] of luaChon) {
    const nut = document.createElement("button");
    nut.type = "button";
    nut.textContent = nhan;
    nut.dataset.luaChon = ma;
    nut.addEventListener("click", () => hop.close(ma));
    hop.append(nut);
  }
  return new Promise((resolve) => {
    hop.addEventListener("close", () => {
      hop.remove();
      resolve(hop.returnValue);
    }, { once: true });
    document.body.append(hop);
    hop.showModal();
    // Nhấn Enter khi vừa mở không được vô tình tính lỗi cho khách.
    hop.querySelector('[data-lua-chon=""]')?.focus();
  });
}

function moTaThuKhoa(trangThai) {
  return {
    da_gui: "Đã gửi email.",
    cho_gui: "Email đang chờ gửi.",
    dang_gui: "Đang gửi email.",
    loi: "Gửi email thất bại.",
    thieu_email: "Thiếu địa chỉ email hợp lệ.",
    chua_ro: "Cần kiểm tra kết quả gửi email.",
    bo_qua: "Đã bỏ qua yêu cầu gửi.",
  }[trangThai] || "";
}

// Chỉ phục vụ giao diện (ẩn/hiện nút). Máy chủ mới là nơi chặn quyền thật sự.
function coQuyenUI(quyen) {
  const danhSach = duLieuLuu.taiKhoan?.quyen;
  return Array.isArray(danhSach) && danhSach.includes(quyen);
}

function capNhatGiaoDienTaiKhoan() {
  const taiKhoan = duLieuLuu.taiKhoan;
  const laQuanTri =
    taiKhoan?.vaiTro === "nhan_vien" || taiKhoan?.vaiTro === "admin";
  const nutTaiKhoan = document.getElementById("nutTaiKhoan");
  nutTaiKhoan.textContent = taiKhoan ? taiKhoan.ten.split(" ")[0] : "Đăng nhập";
  nutTaiKhoan.setAttribute(
    "aria-label",
    taiKhoan ? `Tài khoản ${taiKhoan.ten}` : "Đăng nhập",
  );
  document.querySelectorAll('[data-xem="quan-tri"]').forEach((nut) => {
    nut.hidden = !laQuanTri;
    nut.classList.toggle("an", !laQuanTri);
  });
  // Ẩn nút giỏ hàng với tài khoản đã đăng nhập nhưng không có quyền gio_hang.dung.
  const duocDungGio = !taiKhoan || coQuyenUI("gio_hang.dung");
  document.querySelectorAll("#nutMoGio, #nutGioDiDong").forEach((nut) => {
    nut.style.display = duocDungGio ? "" : "none";
  });
  const tenAdmin = document.getElementById("adminTaiKhoanTen");
  if (tenAdmin)
    tenAdmin.textContent =
      taiKhoan?.ten || taiKhoan?.tenTaiKhoan || "Tài khoản";
  const vaiTroAdmin = document.getElementById("adminVaiTro");
  if (vaiTroAdmin)
    vaiTroAdmin.textContent =
      taiKhoan?.vaiTro === "admin" ? "Quản trị viên" : "Nhân viên";
  document
    .querySelector(".di-dong-nav")
    .classList.toggle("co-quan-tri", laQuanTri);
}

function dinhDangTien(soTien) {
  return new Intl.NumberFormat("vi-VN", {
    style: "currency",
    currency: "VND",
    maximumFractionDigits: 0,
  }).format(soTien);
}

function taoIcon(tenIcon, lop = "") {
  return `<i data-lucide="${tenIcon}" class="${lop}" aria-hidden="true"></i>`;
}

function thoatHTML(giaTri) {
  return String(giaTri ?? "").replace(
    /[&<>"']/g,
    (kyTu) =>
      ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;",
      })[kyTu],
  );
}

function toSangTuKhoa(vanBan, tuKhoa) {
  const chuoiGoc = String(vanBan ?? "");
  const tuKhoaSach = chuanHoaChuoiTimKiem(tuKhoa).trim();
  if (!tuKhoaSach || !chuoiGoc) return thoatHTML(chuoiGoc);

  let chuoiChuan = "";
  const mapViTri = [];
  for (let i = 0; i < chuoiGoc.length; i++) {
    const kyTuChuan = chuanHoaChuoiTimKiem(chuoiGoc[i]);
    for (let j = 0; j < kyTuChuan.length; j++) {
      chuoiChuan += kyTuChuan[j];
      mapViTri.push(i);
    }
  }

  const viTriTimThay = chuoiChuan.indexOf(tuKhoaSach);
  if (viTriTimThay === -1) return thoatHTML(chuoiGoc);

  const batDau = mapViTri[viTriTimThay];
  const ketThuc = mapViTri[viTriTimThay + tuKhoaSach.length - 1] + 1;

  return (
    thoatHTML(chuoiGoc.slice(0, batDau)) +
    '<mark class="rounded bg-emerald-500/30 px-0.5 font-bold text-emerald-200">' +
    thoatHTML(chuoiGoc.slice(batDau, ketThuc)) +
    "</mark>" +
    thoatHTML(chuoiGoc.slice(ketThuc))
  );
}

function veIcon() {
  if (window.lucide)
    window.lucide.createIcons({ attrs: { "stroke-width": 1.8 } });
}

function iconTheoDanhMuc(sanPham) {
  const chuoi =
    `${sanPham.DanhMuc || ""} ${sanPham.TenSP || ""}`.toLocaleLowerCase("vi");
  if (/hạt giống|hạt gieo/.test(chuoi)) return "sprout";
  if (/phân bón|phân hữu cơ|phân vi sinh/.test(chuoi)) return "leaf";
  if (/thuốc|trừ sâu|trừ bệnh|nấm/.test(chuoi)) return "flask-conical";
  if (/chậu|đất|giá thể|xơ dừa|perlite/.test(chuoi)) return "flower-2";
  if (/bình tưới|bơm|thủy canh|thuỷ canh/.test(chuoi)) return "spray-can";
  return "shovel";
}

function taoAnhThayThe(sanPham, biLoi = false) {
  const tenSanPham = thoatHTML(sanPham.TenSP || "Sản phẩm");
  const moTa = biLoi ? "Ảnh không tải được" : "Chưa có ảnh sản phẩm";
  return `<div class="san-pham-anh san-pham-anh-trong" role="img" aria-label="${tenSanPham}: ${moTa}">${taoIcon(iconTheoDanhMuc(sanPham))}<small>${moTa}</small></div>`;
}

function hienThongBao(noiDung) {
  const hopDangMo = document.querySelector("dialog[open]");
  if (hopDangMo) {
    let loiTrongHop = hopDangMo.querySelector(".thong-bao-hop-thoai");
    if (!loiTrongHop) {
      loiTrongHop = document.createElement("p");
      loiTrongHop.className = "thong-bao-hop-thoai ghi-chu";
      loiTrongHop.style.margin = "12px 0 0";
      hopDangMo.querySelector(".hop-thoai")?.appendChild(loiTrongHop);
    }
    loiTrongHop.textContent = noiDung;
    return;
  }

  const oThongBao = document.getElementById("thongBao");
  oThongBao.textContent = noiDung;
  oThongBao.classList.add("dang-hien");
  clearTimeout(henThongBao);
  henThongBao = setTimeout(() => oThongBao.classList.remove("dang-hien"), 3000);
}

function xuLyKetQuaVNPay(ketQua) {
  const trangThai = ketQua?.trangThai;

  // Không có kết quả thanh toán thì không xử lý
  if (!trangThai) return;

  // Dọn URL để F5 không hiện lại thông báo
  window.history.replaceState({}, "", window.location.pathname);

  const maDon = ketQua.maHD ? ` #${ketQua.maHD}` : "";
  const thongBao = {
    success: `Thanh toán VNPay thành công! Đơn hàng${maDon} đã được ghi nhận thanh toán.`,
    pending: `Giao dịch của đơn hàng${maDon} chưa có kết quả cuối cùng. Vui lòng kiểm tra lại sau ít phút.`,
    failed: `Thanh toán VNPay thất bại. Đơn hàng${maDon} vẫn được lưu, bạn có thể bấm "Thanh toán lại".`,
    cancelled: `Bạn đã hủy thanh toán VNPay. Đơn hàng${maDon} vẫn được lưu, bạn có thể bấm "Thanh toán lại".`,
    invalid:
      "Không thể xác thực kết quả thanh toán VNPay. Vui lòng kiểm tra lại giao dịch.",
  };

  // Chuyển sang lịch sử đơn hàng (chuyenTrang đã tự tải đơn hàng)
  chuyenTrang("don-hang");
  void taiDonHang(true);

  hienThongBao(
    thongBao[trangThai] || "Không xác định được kết quả thanh toán.",
  );
}

function veBannerGoiYCaNhan() {
  const cacSanPham = danhSachGoiYCaNhan
    .map((goiY) =>
      duLieuLuu.sanPham.find((sanPham) => sanPham.MaSP === goiY.MaSP),
    )
    .filter(Boolean)
    .slice(0, 4);

  const noiDung = cacSanPham.length
    ? `<div class="grid grid-cols-2 gap-3 sm:grid-cols-4">${cacSanPham
        .map(
          (sanPham) => `
            <button type="button" data-chi-tiet="${thoatHTML(sanPham.MaSP)}" class="flex flex-col rounded-lg border border-[#3f493f] bg-[#0f1915] p-2.5 text-left transition-colors hover:border-emerald-500">
              <div class="mb-2 flex aspect-square w-full items-center justify-center rounded bg-[#07100d] p-2">
                ${sanPham.anh ? `<img src="${thoatHTML(sanPham.anh)}" alt="" class="h-full w-full object-contain" loading="lazy">` : `<span class="text-emerald-400">${taoIcon(iconTheoDanhMuc(sanPham))}</span>`}
              </div>
              <strong class="line-clamp-2 min-h-8 text-xs font-semibold text-gray-100">${thoatHTML(sanPham.TenSP)}</strong>
              <span class="mt-1 text-xs font-extrabold text-emerald-300">${dinhDangTien(sanPham.Giaban)}</span>
            </button>
          `,
        )
        .join("")}</div>`
    : `<p class="rounded-lg border border-dashed border-[#3f493f] bg-[#0f1915] p-5 text-center text-xs text-gray-400">${loiTaiGoiYCaNhan ? "Chưa tải được gợi ý cá nhân." : "Hãy xem một vài sản phẩm để tạo gợi ý dành riêng cho bạn."}</p>`;

  return `<section class="st-recommendations rounded-xl border border-emerald-900/70 bg-gradient-to-r from-[#14241b] to-[#101915] p-4 sm:p-5" aria-labelledby="Gợi ý dành riêng cho bạn">
    <div class="mb-3 flex flex-wrap items-end justify-between gap-2">
      <div>
        <span class="text-[10.8px] font-bold uppercase tracking-wider text-emerald-400">Gợi ý dành riêng cho bạn</span>
      </div>
      <span class="text-[12px] text-gray-400">Dựa trên lịch sử xem của bạn</span>
    </div>
    ${noiDung}
  </section>`;
}

async function taiGoiYCaNhan() {
  try {
    const phanHoi = await goiApi("/api/goi-y");
    if (!Array.isArray(phanHoi?.data)) {
      throw new TypeError("API gợi ý không trả về danh sách sản phẩm hợp lệ.");
    }

    danhSachGoiYCaNhan = phanHoi.data
      .map((goiY) =>
        duLieuLuu.sanPham.find((sanPham) => sanPham.MaSP === goiY.MaSP),
      )
      .filter(Boolean)
      .slice(0, 4);
    loiTaiGoiYCaNhan = false;
  } catch (loi) {
    danhSachGoiYCaNhan = [];
    loiTaiGoiYCaNhan = true;
    console.error("Không thể tải gợi ý sản phẩm cá nhân.", loi);
  }

  if (trangHienTai === "cua-hang" && !dangTaiSanPham) {
    veCuaHang();
    veIcon();
  }
}

async function ghiNhanLuotXemVaTaiGoiY(maSanPham) {
  try {
    const phanHoi = await goiApi("/api/tuong-tac", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ MaSP: maSanPham }),
    });
    if (phanHoi?.data?.ghiNhan !== true) {
      throw new Error("Máy chủ không ghi nhận được lượt xem sản phẩm.");
    }
  } catch (loi) {
    console.error("Không thể ghi nhận lượt xem sản phẩm.", loi);
    return;
  }

  await taiGoiYCaNhan();
}

async function taiSanPham() {
  try {
    const duongDanApi =
      vaiTroYeuCau && coQuyenUI("quan_tri.xem")
        ? "/api/san-pham?tatca=1"
        : "/api/san-pham";
    const sanPham = await goiApi(duongDanApi);
    if (!Array.isArray(sanPham))
      throw new TypeError("API không trả về danh sách sản phẩm hợp lệ.");
    duLieuLuu.sanPham = sanPham;
    loiTaiSanPham = false;
  } catch (loi) {
    loiTaiSanPham = true;
    console.error("Không thể tải danh sách sản phẩm từ API.", loi);
    hienThongBao("Không thể kết nối dữ liệu sản phẩm.");
  } finally {
    dangTaiSanPham = false;
    if (
      trangHienTai === "cua-hang" ||
      trangHienTai === "quan-tri" ||
      trangHienTai === "gio-hang"
    )
      veTrang();
    veGioHang();
  }
  if (!loiTaiSanPham && trangHienTai === "cua-hang") {
    void taiGoiYCaNhan();
  }
}

function tinhMaSanPhamGoiYCucBo() {
  const maxSo = duLieuLuu.sanPham.reduce((lonNhat, sp) => {
    const khop = /^SP(\d+)$/i.exec(String(sp.MaSP || ""));
    return khop ? Math.max(lonNhat, Number(khop[1])) : lonNhat;
  }, 0);
  return `SP${String(maxSo + 1).padStart(3, "0")}`;
}

function tinhMaNhaCungCapGoiYCucBo() {
  const maxSo = duLieuQuanTri.nhaCungCap.reduce((lonNhat, ncc) => {
    const khop = /^NCC(\d+)$/i.exec(String(ncc.MaNCC || ""));
    return khop ? Math.max(lonNhat, Number(khop[1])) : lonNhat;
  }, 0);
  const tiepTheo = maxSo + 1;
  return `NCC${tiepTheo < 100 ? String(tiepTheo).padStart(2, "0") : tiepTheo}`;
}

function donDepAnhSanPhamTam() {
  tepAnhSanPhamDaChon = null;
  if (urlAnhSanPhamXemTruoc) {
    URL.revokeObjectURL(urlAnhSanPhamXemTruoc);
    urlAnhSanPhamXemTruoc = null;
  }
}

async function taiMaSanPhamGoiY() {
  maSanPhamGoiY = tinhMaSanPhamGoiYCucBo();
  if (!coQuyenUI("san_pham.them")) return;
  try {
    const phanHoi = await goiApi("/api/san-pham/ma-goi-y");
    if (typeof phanHoi?.maSP === "string" && phanHoi.maSP !== "") {
      maSanPhamGoiY = phanHoi.maSP;
      const oMa = document.getElementById("maSanPham");
      if (
        oHopSanPham?.open &&
        maSanPhamDangSua === "" &&
        oMa &&
        !oMa.dataset.daSuaTay
      ) {
        oMa.value = maSanPhamGoiY;
      }
    }
  } catch (loi) {
    console.error("Không thể lấy mã sản phẩm gợi ý từ máy chủ.", loi);
  }
}

async function taiMaNhaCungCapGoiY() {
  maNhaCungCapGoiY = tinhMaNhaCungCapGoiYCucBo();
  if (!coQuyenUI("nha_cung_cap.them")) return;
  try {
    const phanHoi = await goiApi("/api/nha-cung-cap/ma-goi-y");
    if (typeof phanHoi?.maNCC === "string" && phanHoi.maNCC !== "") {
      maNhaCungCapGoiY = phanHoi.maNCC;
      const oMa = document.getElementById("maNhaCungCap");
      if (
        oHopNhaCungCap?.open &&
        maNhaCungCapDangSua === "" &&
        oMa &&
        !oMa.dataset.daSuaTay
      ) {
        oMa.value = maNhaCungCapGoiY;
      }
    }
  } catch (loi) {
    console.error("Không thể lấy mã nhà cung cấp gợi ý từ máy chủ.", loi);
  }
}

async function taiNhaCungCapQuanTri(lamMoi = false) {
  if (
    dangTaiNhaCungCapQuanTri ||
    (!lamMoi && daTaiNhaCungCapQuanTri) ||
    (!coQuyenUI("nha_cung_cap.xem") &&
      !coQuyenUI("san_pham.them") &&
      !coQuyenUI("san_pham.sua"))
  ) {
    return;
  }
  dangTaiNhaCungCapQuanTri = true;
  try {
    const danhSach = await goiApi("/api/nha-cung-cap");
    if (Array.isArray(danhSach)) {
      duLieuQuanTri.nhaCungCap = danhSach;
      daTaiNhaCungCapQuanTri = true;
      if (oHopSanPham?.open && maSanPhamDangSua !== null) {
        const oSelect = document.getElementById("nhaCungCap");
        const giaTriHienTai = oSelect?.value || "";
        document.getElementById("noiDungHopSanPham").innerHTML =
          veFormSanPham();
        const oSelectMoi = document.getElementById("nhaCungCap");
        if (oSelectMoi && giaTriHienTai) oSelectMoi.value = giaTriHienTai;
      }
      if (trangHienTai === "quan-tri" && tabQuanTri === "nha-cung-cap") {
        veQuanTri();
      }
    }
  } catch (loi) {
    console.error("Không thể tải danh sách nhà cung cấp.", loi);
  } finally {
    dangTaiNhaCungCapQuanTri = false;
  }
}

async function taiDuLieuQuanTri() {
  if (dangTaiDuLieuQuanTri || daTaiDuLieuQuanTri) return;
  dangTaiDuLieuQuanTri = true;
  loiTaiDuLieuQuanTri = false;
  void taiNhaCungCapQuanTri();

  try {
    const duLieu = await goiApi("/api/quan-tri");
    if (!Array.isArray(duLieu.donHang) || !Array.isArray(duLieu.taiKhoan)) {
      throw new TypeError("API quản trị không trả về dữ liệu hợp lệ.");
    }
    duLieuQuanTri.donHang = duLieu.donHang;
    duLieuQuanTri.taiKhoan = duLieu.taiKhoan;
    daTaiDuLieuQuanTri = true;
  } catch (loi) {
    loiTaiDuLieuQuanTri = true;
    console.error("Không thể tải dữ liệu quản trị từ API.", loi);
    hienThongBao("Không thể tải dữ liệu quản trị.");
  } finally {
    dangTaiDuLieuQuanTri = false;
    if (trangHienTai === "quan-tri") {
      veQuanTri();
      veIcon();
    }
  }
}

async function taiDonHang(lamMoi = false) {
  if (
    dangTaiDonHang ||
    (!lamMoi && daTaiDonHang) ||
    !coQuyenUI("don_hang.xem_cua_minh")
  ) {
    return;
  }

  dangTaiDonHang = true;
  loiTaiDonHang = false;
  veDonHang();

  try {
    const phanHoi = await goiApi("/api/don-hang");
    if (!Array.isArray(phanHoi.donHang)) {
      throw new TypeError("API không trả về danh sách đơn hàng hợp lệ.");
    }
    duLieuLuu.donHang = phanHoi.donHang;
    daTaiDonHang = false;
  } catch (loi) {
    loiTaiDonHang = true;
    console.error("Không thể tải đơn hàng của tài khoản.", loi);
  } finally {
    dangTaiDonHang = false;
    if (trangHienTai === "don-hang") veTrang();
  }
}

async function taiPhuongThucThanhToan() {
  try {
    const phanHoi = await goiApi("/api/don-hang/phuong-thuc");
    if (
      !Array.isArray(phanHoi.phuongThuc) ||
      !phanHoi.phuongThuc.some((phuongThuc) => phuongThuc.ma === "cod")
    ) {
      throw new TypeError("API không trả về phương thức thanh toán hợp lệ.");
    }
    cacPhuongThucThanhToan = phanHoi.phuongThuc;
    // [THÊM TẠI ĐÂY] Đồng bộ tọa độ gốc cửa hàng từ .env nếu Backend trả về
    if (
      Number.isFinite(Number(phanHoi.toaDoCuaHang?.viDo)) &&
      Number.isFinite(Number(phanHoi.toaDoCuaHang?.kinhDo))
    ) {
      toaDoCuaHangMacDinh = [
        Number(phanHoi.toaDoCuaHang.viDo),
        Number(phanHoi.toaDoCuaHang.kinhDo),
      ];
    }
  } catch (loi) {
    console.error("Không thể tải phương thức thanh toán.", loi);
    if (trangHienTai === "gio-hang") {
      hienThongBao(
        "Không thể tải phương thức thanh toán; hiện chỉ có thể thử COD.",
      );
    }
  } finally {
    if (trangHienTai === "gio-hang") veTrang();
  }
}

async function capNhatDonHangQuanTri(maHD, duLieu) {
  try {
    const ketQua = await goiApi(`/api/don-hang/${encodeURIComponent(maHD)}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(duLieu),
    });
    daTaiDuLieuQuanTri = false;
    await taiDuLieuQuanTri();
    const vp = ketQua.viPham;
    let tin = `Đã cập nhật đơn hàng #${maHD}.`;
    if (vp) tin += ` Khách đã không nhận hàng ${vp.soLan} lần.`;
    if (vp?.canhCao) tin += ` Cảnh cáo lần ${vp.canhCao.lanCanhCao}.`;
    if (vp?.daKhoa) tin += ` Đã khóa tài khoản. ${moTaThuKhoa(vp.trangThaiThu)}`;
    hienThongBao(tin);
  } catch (loi) {
    console.error(`Không thể cập nhật đơn hàng ${maHD}.`, loi);
    hienThongBao(loi.message || "Không thể cập nhật đơn hàng.");
  }
}

document.addEventListener(
  "error",
  (suKien) => {
    const anh = suKien.target;
    if (!(anh instanceof HTMLImageElement)) return;

    if (anh.classList.contains("san-pham-anh")) {
      const theSanPham = anh.closest(".the-san-pham");
      const sanPham = duLieuLuu.sanPham.find(
        (mon) => String(mon.MaSP) === anh.dataset.maSanPham,
      );
      if (theSanPham && sanPham) {
        theSanPham
          .querySelector(".san-pham-anh")
          ?.replaceWith(
            document
              .createRange()
              .createContextualFragment(taoAnhThayThe(sanPham, true)),
          );
        veIcon();
        return;
      }
      const oTrong = document.createElement("div");
      oTrong.className = "san-pham-anh san-pham-anh-trong";
      oTrong.setAttribute("role", "img");
      oTrong.setAttribute(
        "aria-label",
        anh.alt || "Ảnh sản phẩm không khả dụng",
      );
      oTrong.innerHTML = `${taoIcon("package")}<small>Ảnh không tải được</small>`;
      anh.replaceWith(oTrong);
      veIcon();
    } else if (anh.closest(".dong-gio")) {
      const oTrong = document.createElement("div");
      oTrong.className = "anh-san-pham-trong";
      oTrong.setAttribute("aria-hidden", "true");
      oTrong.innerHTML = taoIcon("package");
      anh.replaceWith(oTrong);
      veIcon();
    } else if (anh.classList.contains("anh-quan-tri")) {
      const oTrong = document.createElement("div");
      oTrong.className = "anh-quan-tri-trong";
      oTrong.setAttribute("aria-hidden", "true");
      oTrong.innerHTML = taoIcon("package");
      anh.replaceWith(oTrong);
      veIcon();
    }
  },
  true,
);

// =============================================================================
// LUỒNG HIỂN THỊ SỐ ĐẾM GIỎ HÀNG TRÊN THANH HEADER
// =============================================================================
function capNhatSoGio() {
  // Tính tổng số lượng của toàn bộ các sản phẩm hiện có trong giỏ hàng
  const soLuong = duLieuLuu.gioHang.reduce(
    (tong, mon) => tong + mon.soLuong,
    0,
  );
  // Cập nhật số đếm lên huy hiệu (badge) icon giỏ hàng trên giao diện
  document.getElementById("soLuongGio").textContent = soLuong;
  document.getElementById("nhanSoGio").textContent = `(${soLuong})`;
}

function chuyenTrang(trangMoi) {
  if (
    trangMoi === "quan-tri" &&
    !["nhan_vien", "admin"].includes(duLieuLuu.taiKhoan?.vaiTro)
  ) {
    hienThongBao(
      "Bạn cần tài khoản nhân viên hoặc admin để mở trang quản trị.",
    );
    moHopTaiKhoan("dang-nhap");
    return;
  }
  if (trangMoi === "quan-tri" && !vaiTroYeuCau) {
    window.location.assign(duongDanTrangVaiTro(duLieuLuu.taiKhoan.vaiTro));
    return;
  }
  if (trangMoi === "cua-hang" && vaiTroYeuCau) {
    window.location.assign("/index.html");
    return;
  }
  const lopPhuGio = document.getElementById("lopPhu");
  const nganGio = document.getElementById("nganGio");
  if (lopPhuGio?.classList.contains("dang-mo")) {
    lopPhuGio.classList.remove("dang-mo");
    nganGio.classList.remove("dang-mo");
    lopPhuGio.setAttribute("aria-hidden", "true");
    nganGio.setAttribute("aria-hidden", "true");
  }
  if (trangHienTai === "gio-hang" && trangMoi !== "gio-hang") {
    huyBanDoGiaoHang();
  }
  trangHienTai = trangMoi;
  document.querySelectorAll("[data-xem]").forEach((nut) => {
    const dangChon = nut.dataset.xem === trangMoi;
    nut.classList.toggle("dang-chon", dangChon);
    if (
      nut.classList.contains("nut-nav") ||
      nut.closest(".store-primary-nav, .di-dong-nav")
    ) {
      nut.setAttribute("aria-current", dangChon ? "page" : "false");
    }
  });
  veTrang();
  if (trangMoi === "quan-tri") taiDuLieuQuanTri();
  if (trangMoi === "don-hang") void taiDonHang();
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function duongDanTrangVaiTro(vaiTro) {
  return vaiTro === "admin" ? "/pages/admin.html" : "/pages/nhan-vien.html";
}

function veTrang() {
  oNoiDung.dataset.trang = trangHienTai;
  oNoiDung.classList.toggle("trang-cua-hang", trangHienTai === "cua-hang");
  const hamVe = {
    "cua-hang": veCuaHang,
    "cam-nang": veCamNang,
    "gio-hang": veThanhToan,
    "don-hang": veDonHang,
    "tai-khoan": veTaiKhoan,
    "quan-tri": veQuanTri,
  };
  (hamVe[trangHienTai] || veCuaHang)();
  veIcon();
}

function veSanPham(sanPham) {
  const maSP = thoatHTML(sanPham.MaSP);
  const tenSP = thoatHTML(sanPham.TenSP);
  const tenHienThi = boLocHienTai.tuKhoa
    ? toSangTuKhoa(sanPham.TenSP, boLocHienTai.tuKhoa)
    : tenSP;
  const dangThich = duLieuLuu.yeuThich.includes(sanPham.MaSP);
  const soLuong = Number(sanPham.Soluong || 0);
  return `<article class="group flex flex-col rounded-lg border border-[#3f493f] bg-[#141d1a] p-3.5 transition-all duration-200 hover:border-emerald-400" data-chi-tiet="${maSP}">
    <div class="group relative mb-3 flex aspect-square items-center justify-center overflow-hidden rounded border border-[#3f493f]/30 bg-[#07100d] p-3">
      ${sanPham.anh ? `<img class="h-full w-full object-contain transition-transform duration-300 group-hover:scale-105" data-ma-san-pham="${maSP}" alt="${tenSP}" src="${thoatHTML(sanPham.anh)}" loading="lazy" decoding="async">` : `<div class="flex flex-col items-center gap-2 text-center text-emerald-400">${taoIcon(iconTheoDanhMuc(sanPham), "text-5xl")}<span class="text-[12px] text-gray-500">Chưa có ảnh sản phẩm</span></div>`}
      <span class="nhan-san-pham absolute left-2 top-2 rounded bg-amber-600 px-2 py-1 text-[10.8px] font-bold uppercase text-white">${thoatHTML(sanPham.DviTinh)}</span>
      <button class="nut-yeu-thich absolute right-2 top-2 grid h-8 w-8 place-items-center rounded-full border border-[#3f493f]/60 bg-[#07100d]/80 transition-colors hover:text-red-300 ${dangThich ? "da-thich border-red-500/60 bg-red-950/70 text-red-400" : "text-gray-300"}" data-thich="${maSP}" aria-label="${dangThich ? "Bỏ yêu thích" : "Thêm yêu thích"}">${taoIcon("heart")}</button>
    </div>
    <div class="flex flex-1 flex-col">
      <span class="mb-1 text-[10.8px] font-bold uppercase tracking-wider text-emerald-400">${thoatHTML(sanPham.TenNCC || "Vườn Phố")}</span>
      <h3 class="mb-2 line-clamp-2 min-h-10 text-sm font-bold leading-5 text-gray-100">${tenHienThi}</h3>
      <div class="mb-3 flex items-center justify-between gap-2 text-[12px] text-gray-400"><span>${soLuong > 0 ? `Còn ${thoatHTML(sanPham.Soluong)} ${thoatHTML(sanPham.DviTinh)}` : "Tạm hết hàng"}</span><span class="flex items-center gap-1 text-amber-300"><span class="material-symbols-outlined text-sm">verified</span>Thông tin rõ ràng</span></div>
      <div class="st-product-card-footer mt-auto flex items-center justify-between gap-2 border-t border-[#26352d] pt-3"><strong class="text-base font-extrabold text-emerald-300">${dinhDangTien(sanPham.Giaban)}</strong><button class="grid h-9 w-9 shrink-0 place-items-center rounded-lg border border-emerald-700 bg-emerald-700 text-white transition-colors hover:bg-emerald-600 disabled:cursor-not-allowed disabled:opacity-40" data-them-gio="${maSP}" aria-label="Thêm ${tenSP} vào giỏ" ${soLuong <= 0 ? "disabled" : ""}>${taoIcon("plus")}</button></div>
    </div>
  </article>`;
}

function chuanHoaChuoiTimKiem(giaTri) {
  return String(giaTri ?? "")
    .toLocaleLowerCase("vi")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d");
}

function layKhoangGiaDangApDung() {
  if (boLocHienTai.khoangGia === "duoi-50")
    return { min: 0, max: 50000, nhan: "Dưới 50.000đ" };
  if (boLocHienTai.khoangGia === "50-100")
    return { min: 50000, max: 100000, nhan: "50.000đ – 100.000đ" };
  if (boLocHienTai.khoangGia === "100-200")
    return { min: 100000, max: 200000, nhan: "100.000đ – 200.000đ" };
  if (boLocHienTai.khoangGia === "tren-200")
    return { min: 200000, max: Infinity, nhan: "Trên 200.000đ" };

  const giaTu = boLocHienTai.giaTu !== "" ? Number(boLocHienTai.giaTu) : null;
  const giaDen =
    boLocHienTai.giaDen !== "" ? Number(boLocHienTai.giaDen) : null;
  if (giaTu !== null || giaDen !== null) {
    const min = giaTu !== null && !Number.isNaN(giaTu) ? giaTu : 0;
    const max = giaDen !== null && !Number.isNaN(giaDen) ? giaDen : Infinity;
    const nhan =
      giaTu !== null && giaDen !== null
        ? `${dinhDangTien(min)} – ${dinhDangTien(max)}`
        : giaTu !== null
          ? `Từ ${dinhDangTien(min)}`
          : `Đến ${dinhDangTien(max)}`;
    return { min, max, nhan };
  }
  return null;
}

function locSanPham() {
  const khoangGia = layKhoangGiaDangApDung();
  const ketQua = duLieuLuu.sanPham.filter((sanPham) => {
    const noiDungTimKiem = `${sanPham.MaSP} ${sanPham.TenSP} ${sanPham.TenNCC} ${sanPham.DviTinh} ${sanPham.DanhMuc} ${sanPham.NhomDanhMuc}`;
    const khopTuKhoa = chuanHoaChuoiTimKiem(noiDungTimKiem).includes(
      chuanHoaChuoiTimKiem(boLocHienTai.tuKhoa),
    );
    const danhMucSanPham = (sanPham.DanhMuc || "").toLocaleLowerCase("vi");
    const nhomSanPham = (sanPham.NhomDanhMuc || "").toLocaleLowerCase("vi");
    const khopDanhMuc =
      !boLocHienTai.danhMuc ||
      (boLocHienTai.nhomDanhMuc
        ? nhomSanPham === boLocHienTai.nhomDanhMuc.toLocaleLowerCase("vi")
        : danhMucSanPham === boLocHienTai.danhMuc.toLocaleLowerCase("vi"));
    const khopNhaCungCap =
      !boLocHienTai.nhaCungCap ||
      (sanPham.TenNCC || "") === boLocHienTai.nhaCungCap;
    const giaBan = Number(sanPham.Giaban || 0);
    const khopGia =
      !khoangGia || (giaBan >= khoangGia.min && giaBan <= khoangGia.max);
    const khopConHang =
      !boLocHienTai.chiConHang || Number(sanPham.Soluong || 0) > 0;
    const khopYeuThich =
      !boLocHienTai.chiYeuThich || duLieuLuu.yeuThich.includes(sanPham.MaSP);

    return (
      khopTuKhoa &&
      khopDanhMuc &&
      khopNhaCungCap &&
      khopGia &&
      khopConHang &&
      khopYeuThich
    );
  });

  if (thuTuSapXep === "gia-tang") {
    ketQua.sort((a, b) => Number(a.Giaban) - Number(b.Giaban));
  } else if (thuTuSapXep === "gia-giam") {
    ketQua.sort((a, b) => Number(b.Giaban) - Number(a.Giaban));
  } else if (thuTuSapXep === "ten") {
    ketQua.sort((a, b) => a.TenSP.localeCompare(b.TenSP, "vi"));
  }

  return ketQua;
}

function dongGoiYTimKiem() {
  document.getElementById("goiYTimKiem")?.remove();
}

function hienThiGoiYTimKiem(tuKhoa) {
  const formTimKiem = document.getElementById("formTimKiem");
  if (!formTimKiem) return;

  const chuoiSach = tuKhoa.trim();
  if (chuoiSach.length < 2 || !duLieuLuu.sanPham.length) {
    dongGoiYTimKiem();
    return;
  }

  const tuKhoaChuan = chuanHoaChuoiTimKiem(chuoiSach);
  const goiY = duLieuLuu.sanPham
    .filter((sp) =>
      chuanHoaChuoiTimKiem(`${sp.TenSP} ${sp.TenNCC} ${sp.DanhMuc}`).includes(
        tuKhoaChuan,
      ),
    )
    .slice(0, 5);

  formTimKiem.style.position = "relative";
  let khungGoiY = document.getElementById("goiYTimKiem");
  if (!khungGoiY) {
    khungGoiY = document.createElement("div");
    khungGoiY.id = "goiYTimKiem";
    khungGoiY.className =
      "absolute left-0 right-0 top-full z-50 mt-1.5 overflow-hidden rounded-xl border border-[#3f493f] bg-[#141d1a] shadow-2xl";
    formTimKiem.appendChild(khungGoiY);
  }

  if (!goiY.length) {
    khungGoiY.innerHTML = `<div class="px-4 py-3 text-xs text-gray-400">Không tìm thấy sản phẩm phù hợp với “<strong class="text-gray-200">${thoatHTML(chuoiSach)}</strong>”.</div>`;
    return;
  }

  khungGoiY.innerHTML = `
    <div class="border-b border-[#26352d] px-3.5 py-2 text-[11px] font-bold uppercase tracking-wider text-gray-400">Gợi ý sản phẩm (${goiY.length})</div>
    <div class="divide-y divide-[#26352d]">
      ${goiY
        .map(
          (sp) => `
        <button type="button" data-chon-goi-y="${thoatHTML(sp.MaSP)}" class="flex w-full items-center gap-3 px-3.5 py-2.5 text-left transition-colors hover:bg-[#1d2b24]">
          ${
            sp.anh
              ? `<img src="${thoatHTML(sp.anh)}" alt="" class="h-10 w-10 shrink-0 rounded border border-[#3f493f] bg-[#07100d] object-contain p-1">`
              : `<span class="grid h-10 w-10 shrink-0 place-items-center rounded border border-[#3f493f] bg-[#07100d] text-emerald-400">${taoIcon(iconTheoDanhMuc(sp))}</span>`
          }
          <div class="min-w-0 flex-1">
            <strong class="block truncate text-xs font-semibold text-gray-100">${toSangTuKhoa(sp.TenSP, chuoiSach)}</strong>
            <span class="block truncate text-[11.5px] text-gray-400">${toSangTuKhoa(sp.TenNCC || "Vườn Phố", chuoiSach)} · ${thoatHTML(sp.DviTinh)}</span>
          </div>
          <strong class="shrink-0 text-xs font-extrabold text-emerald-300">${dinhDangTien(sp.Giaban)}</strong>
        </button>
      `,
        )
        .join("")}
    </div>
    <button type="submit" class="block w-full border-t border-[#26352d] bg-[#101915] px-3.5 py-2 text-center text-xs font-semibold text-emerald-300 hover:bg-[#182622]">
      Xem tất cả kết quả cho “${thoatHTML(chuoiSach)}” →
    </button>
  `;
  veIcon();
}

function veCuaHang() {
  dongBoBoLocLenUrl();
  capNhatNutXoaTimKiem();
  const ketQuaSanPham = locSanPham();
  const tongSoTrang = Math.max(
    1,
    Math.ceil(ketQuaSanPham.length / soSanPhamMoiTrang),
  );
  trangSanPham = Math.min(trangSanPham, tongSoTrang);
  const viTriBatDau = (trangSanPham - 1) * soSanPhamMoiTrang;
  const sanPhamTrangHienTai = ketQuaSanPham.slice(
    viTriBatDau,
    viTriBatDau + soSanPhamMoiTrang,
  );
  const khoangGiaDangChon = layKhoangGiaDangApDung();
  const dangLoc = Boolean(
    boLocHienTai.tuKhoa ||
    boLocHienTai.danhMuc ||
    boLocHienTai.nhaCungCap ||
    khoangGiaDangChon ||
    boLocHienTai.chiConHang ||
    boLocHienTai.chiYeuThich,
  );
  const tieuDeLoc = boLocHienTai.nhomDanhMuc || boLocHienTai.danhMuc;
  const danhSachNhaCungCap = [
    ...new Set(duLieuLuu.sanPham.map((sp) => sp.TenNCC).filter(Boolean)),
  ].sort((a, b) => a.localeCompare(b, "vi"));
  const soLuongYeuThich = duLieuLuu.yeuThich.filter((ma) =>
    duLieuLuu.sanPham.some((sp) => sp.MaSP === ma),
  ).length;
  const danhMucPhoBien = danhSachDanhMuc.map((danhMuc) => ({
    ...danhMuc,
    soSanPham: duLieuLuu.sanPham.filter(
      (sanPham) =>
        (sanPham.DanhMuc || "").toLocaleLowerCase("vi") ===
        danhMuc.ten.toLocaleLowerCase("vi"),
    ).length,
  }));
  const tenDangLocDanhMuc = boLocHienTai.nhomDanhMuc || boLocHienTai.danhMuc;

  const cacNhanDangLoc = [];
  if (boLocHienTai.tuKhoa)
    cacNhanDangLoc.push(`Từ khóa: “${thoatHTML(boLocHienTai.tuKhoa)}”`);
  if (boLocHienTai.danhMuc)
    cacNhanDangLoc.push(`Danh mục: ${thoatHTML(tieuDeLoc)}`);
  if (boLocHienTai.nhaCungCap)
    cacNhanDangLoc.push(`NCC: ${thoatHTML(boLocHienTai.nhaCungCap)}`);
  if (khoangGiaDangChon)
    cacNhanDangLoc.push(`Giá: ${thoatHTML(khoangGiaDangChon.nhan)}`);
  if (boLocHienTai.chiConHang) cacNhanDangLoc.push("Chỉ hiện còn hàng");
  if (boLocHienTai.chiYeuThich) cacNhanDangLoc.push("Sản phẩm đã thích");

  const tieuDeKhuVucSanPham = boLocHienTai.chiYeuThich
    ? "Sản phẩm đã thích"
    : boLocHienTai.tuKhoa
      ? `Kết quả tìm kiếm: “${thoatHTML(boLocHienTai.tuKhoa)}”`
      : dangLoc
        ? `Sản phẩm: ${thoatHTML(tieuDeLoc || "phù hợp")}`
        : "Sản phẩm";

  const phanGioiThieuDauTrang = !dangLoc
    ? `
      <section class="st-store-hero relative flex min-h-[380px] items-center overflow-hidden rounded-lg">
        <img class="st-store-hero__image absolute inset-0 h-full w-full object-cover" alt="Bao đất hữu cơ đa dụng dùng cho cây trồng" src="/images/products/SP001_1.jpg">
        <div class="st-store-hero__shade absolute inset-0"></div>
        <div class="st-store-hero__content relative z-10 flex max-w-2xl flex-col justify-between p-6 sm:p-10 lg:p-12"><div><span class="st-store-hero__eyebrow mb-4 inline-flex items-center gap-2 rounded px-3 py-1 text-[12px] font-bold">${taoIcon("sprout", "text-amber-400")} ĐẤT HỮU CƠ · VẬT TƯ CHỌN LỌC</span><h1 class="mb-4 text-3xl font-extrabold leading-tight tracking-tight md:text-4xl lg:text-5xl">Bắt đầu khu vườn khỏe từ đất tốt.</h1><p class="mb-6 max-w-xl text-sm leading-6 md:text-base">Đất hữu cơ và vật tư làm vườn được chọn lọc cho chậu cây ban công, sân thượng và vườn nhà.</p></div><div class="flex flex-wrap gap-3"><button class="st-store-hero__primary flex items-center gap-2 rounded-lg px-5 py-3 text-xs font-bold shadow-md transition-all" data-xuong="sanPhamNoiBat">Khám phá sản phẩm ${taoIcon("arrow-right")}</button><button class="st-store-hero__secondary flex items-center gap-2 rounded-lg px-5 py-3 text-xs font-semibold transition-colors" data-xem="cam-nang">${taoIcon("book-open-text")} Cẩm nang chăm cây</button></div><div class="st-store-hero__proof mt-6 flex items-center gap-2 text-[10.8px] font-bold uppercase tracking-wider">${taoIcon("badge-check")} Thông tin sản phẩm rõ ràng</div></div>
      </section>
      ${veBannerGoiYCaNhan()}
      <section class="grid grid-cols-2 gap-3 md:grid-cols-4" aria-label="Tiện ích cửa hàng">
        <article class="flex items-center gap-3 rounded-lg border border-[#3f493f] bg-[#141d1a] p-3.5"><span class="grid h-10 w-10 shrink-0 place-items-center rounded bg-[#232c29] text-emerald-400">${taoIcon("truck", "text-xl")}</span><div><h2 class="text-xs font-bold text-gray-100">Giao hàng toàn quốc</h2><p class="text-[12px] text-gray-400">Theo dõi đơn hàng tiện lợi</p></div></article>
        <article class="flex items-center gap-3 rounded-lg border border-[#3f493f] bg-[#141d1a] p-3.5"><span class="grid h-10 w-10 shrink-0 place-items-center rounded bg-[#232c29] text-emerald-400">${taoIcon("badge-check", "text-xl")}</span><div><h2 class="text-xs font-bold text-gray-100">Vật tư rõ nguồn gốc</h2><p class="text-[12px] text-gray-400">Thông tin dễ tra cứu</p></div></article>
        <article class="flex items-center gap-3 rounded-lg border border-[#3f493f] bg-[#141d1a] p-3.5"><span class="grid h-10 w-10 shrink-0 place-items-center rounded bg-[#232c29] text-emerald-300">${taoIcon("camera", "text-xl")}</span><div><h2 class="text-xs font-bold text-gray-100">Hỗ trợ xem ảnh cây</h2><p class="text-[12px] text-gray-400">Xem trước ngay trên thiết bị</p></div></article>
        <article class="flex items-center gap-3 rounded-lg border border-[#3f493f] bg-[#141d1a] p-3.5"><span class="grid h-10 w-10 shrink-0 place-items-center rounded bg-[#232c29] text-emerald-300">${taoIcon("shield-check", "text-xl")}</span><div><h2 class="text-xs font-bold text-gray-100">Cam kết chất lượng</h2><p class="text-[12px] text-gray-400">Kiểm tra kỹ trước khi giao</p></div></article>
        <article class="flex items-center gap-3 rounded-lg border border-[#3f493f] bg-[#141d1a] p-3.5"><span class="grid h-10 w-10 shrink-0 place-items-center rounded bg-[#232c29] text-amber-300">${taoIcon("book-open-text", "text-xl")}</span><div><h2 class="text-xs font-bold text-gray-100">Cẩm nang chăm cây</h2><p class="text-[12px] text-gray-400">Thông tin tham khảo</p></div></article>
        <article class="flex items-center gap-3 rounded-lg border border-[#3f493f] bg-[#141d1a] p-3.5"><span class="grid h-10 w-10 shrink-0 place-items-center rounded bg-[#232c29] text-amber-300">${taoIcon("headset", "text-xl")}</span><div><h2 class="text-xs font-bold text-gray-100">Tư vấn kỹ thuật</h2><p class="text-[12px] text-gray-400">Hỗ trợ lựa chọn vật tư phù hợp</p></div></article>
        <article class="flex items-center gap-3 rounded-lg border border-[#3f493f] bg-[#141d1a] p-3.5"><span class="grid h-10 w-10 shrink-0 place-items-center rounded bg-[#232c29] text-amber-300">${taoIcon("refresh-ccw", "text-xl")}</span><div><h2 class="text-xs font-bold text-gray-100">Chính sách đổi trả</h2><p class="text-[12px] text-gray-400">Hỗ trợ đổi trả theo quy định</p></div></article>
        <article class="flex items-center gap-3 rounded-lg border border-[#3f493f] bg-[#141d1a] p-3.5"><span class="grid h-10 w-10 shrink-0 place-items-center rounded bg-[#232c29] text-amber-300">${taoIcon("wallet", "text-xl")}</span><div><h2 class="text-xs font-bold text-gray-100">Thanh toán linh hoạt</h2><p class="text-[12px] text-gray-400">Đa dạng phương thức thanh toán</p></div></article>
      </section>
  `
    : "";

  oNoiDung.innerHTML = `<div class="mx-auto grid w-full max-w-7xl gap-5 px-4 py-5 sm:px-6 lg:grid-cols-[250px_minmax(0,1fr)] lg:gap-6 lg:px-8">
    ${cacNhanDangLoc.length ? `<div class="col-span-full -mb-2"><button type="button" class="text-[13.2px] font-semibold text-emerald-300 hover:underline" data-xoa-bo-loc>← Quay lại trang chủ / Xóa bộ lọc</button></div>` : ""}
    <aside class="store-category-sticky h-fit overflow-hidden rounded-lg border border-[#3f493f] bg-[#141d1a]" data-cua-hang-danh-muc aria-label="Lọc sản phẩm theo danh mục">
      <div class="flex items-center justify-between border-b border-emerald-800 bg-emerald-700 px-3 py-3"><h2 class="flex items-center gap-2 text-xs font-extrabold tracking-tight text-white"><span class="material-symbols-outlined text-lg">menu</span>DANH MỤC SẢN PHẨM</h2><span class="rounded border border-white/20 bg-emerald-900/50 px-2 py-1 text-[10.8px] font-bold text-emerald-50">${danhMucPhoBien.length} MỤC</span></div>
      <div class="border-b border-[#3f493f]/40 bg-[#141d1a]/60 px-4 py-2 text-[12px] uppercase tracking-wider text-gray-500">Vật tư nông nghiệp đô thị</div>
      <nav class="max-h-[calc(100vh-285px)] space-y-0.5 overflow-y-auto p-2" aria-label="Danh mục sản phẩm">
        <button class="flex min-h-10 w-full items-center justify-between rounded-lg px-2.5 text-left text-xs font-semibold transition-colors ${!boLocHienTai.danhMuc && !dangLoc ? "bg-emerald-700 text-emerald-50" : "text-gray-300 hover:bg-[#232c29]"}" data-xoa-loc-danh-muc><span class="flex items-center gap-2">${taoIcon("grid-2x2")}Tất cả sản phẩm</span>${taoIcon("chevron-right")}</button>
        ${danhMucPhoBien
          .map((danhMuc) => {
            const dangMo = menuDanhMucDangMo && danhMucDangMo === danhMuc.ten;
            return `<div class="border-b border-[#26352d]/60 last:border-0"><div class="flex items-center rounded-md transition-colors hover:bg-[#232c29]"><button class="flex min-h-9 min-w-0 flex-1 items-center gap-2 px-2.5 text-left text-[13.2px] ${danhMuc.ten === boLocHienTai.danhMuc ? "font-bold text-emerald-300" : "text-gray-300"}" data-chon-danh-muc="${thoatHTML(danhMuc.ten)}"><span class="shrink-0">${taoIcon(iconTheoDanhMuc({ DanhMuc: danhMuc.ten }))}</span><span class="truncate">${thoatHTML(danhMuc.ten)}</span></button><button class="grid h-9 w-8 shrink-0 place-items-center text-gray-500 hover:text-emerald-300" data-mo-danh-muc="${thoatHTML(danhMuc.ten)}" aria-label="${dangMo ? "Thu gọn" : "Mở"} danh mục ${thoatHTML(danhMuc.ten)}" aria-expanded="${dangMo}">${taoIcon("chevron-right", dangMo ? "rotate-90" : "")}</button></div>${dangMo ? `<div class="danh-muc-nhom ml-4 border-l border-[#30453b] pl-2"><button class="block min-h-8 w-full rounded px-2 text-left text-[12px] ${tenDangLocDanhMuc === danhMuc.ten ? "text-emerald-300" : "text-gray-400 hover:text-gray-100"}" data-chon-danh-muc="${thoatHTML(danhMuc.ten)}">Tất cả ${thoatHTML(danhMuc.ten)}</button>${danhMuc.nhom.map((nhom) => `<button class="block min-h-8 w-full rounded px-2 text-left text-[12px] ${tenDangLocDanhMuc === nhom ? "text-emerald-300" : "text-gray-400 hover:text-gray-100"}" data-danh-muc-cha="${thoatHTML(danhMuc.ten)}" data-chon-nhom-danh-muc="${thoatHTML(nhom)}">${thoatHTML(nhom)}</button>`).join("")}</div>` : ""}</div>`;
          })
          .join("")}
      </nav>
      <div class="border-t border-[#3f493f]/60 p-2.5"><button class="flex min-h-10 w-full items-center justify-between gap-2 rounded border border-[#3f493f] bg-[#18211e] px-3 text-[13.2px] font-semibold text-emerald-300 transition-colors hover:border-emerald-700 hover:bg-[#1d2b24]" data-xem="cam-nang">${taoIcon("book-open-text")} Cẩm nang chăm sóc ${taoIcon("arrow-right")}</button></div>
    </aside>
    <div class="noi-dung-cua-hang min-w-0 space-y-5">
      ${phanGioiThieuDauTrang}
      <section class="space-y-4" id="sanPhamNoiBat" aria-labelledby="tieuDeSanPham">
        <div class="flex flex-col justify-between gap-3 border-b border-[#3f493f]/60 pb-3 sm:flex-row sm:items-center">
          <div>
            <h2 id="tieuDeSanPham" class="flex flex-wrap items-center gap-2 text-lg font-bold text-white">${tieuDeKhuVucSanPham}<span class="text-[13.2px] font-normal text-gray-500">${ketQuaSanPham.length} sản phẩm phù hợp</span></h2>
            ${cacNhanDangLoc.length ? `<p class="mt-1 text-[12px] text-gray-400">${cacNhanDangLoc.join(" · ")}</p>` : ""}
          </div>
          <div class="flex flex-wrap items-center gap-2">
            <button type="button" id="nutLocYeuThich" class="inline-flex min-h-9 items-center gap-1.5 rounded-lg border px-3 text-xs font-semibold transition-colors ${boLocHienTai.chiYeuThich ? "border-red-500/60 bg-red-950/60 text-red-200" : "border-[#3f493f] bg-[#141d1a] text-gray-300 hover:border-emerald-500"}">
              ${taoIcon("heart")} Đã thích (${soLuongYeuThich})
            </button>
            <label class="flex items-center gap-2 text-[12px] text-gray-400" for="sapXepSanPham">Sắp xếp<select id="sapXepSanPham" class="rounded-lg border border-[#3f493f] bg-[#141d1a] px-3 py-2 text-xs text-gray-200 focus:border-emerald-400 focus:outline-none"><option value="mac-dinh" ${thuTuSapXep === "mac-dinh" ? "selected" : ""}>Mặc định</option><option value="ten" ${thuTuSapXep === "ten" ? "selected" : ""}>Tên A–Z</option><option value="gia-tang" ${thuTuSapXep === "gia-tang" ? "selected" : ""}>Giá thấp trước</option><option value="gia-giam" ${thuTuSapXep === "gia-giam" ? "selected" : ""}>Giá cao trước</option></select></label>
          </div>
        </div>

        <div class="rounded-xl border border-[#3f493f] bg-[#141d1a] p-3.5" aria-label="Bộ lọc sản phẩm nâng cao">
          <div class="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <label class="text-[12px] font-semibold text-gray-400">
              Nhà cung cấp
              <select id="locNhaCungCapCuaHang" class="mt-1.5 w-full rounded-lg border border-[#30453b] bg-[#0f1915] px-3 py-2 text-xs text-gray-200 focus:border-emerald-500 focus:outline-none">
                <option value="">Tất cả nhà cung cấp</option>
                ${danhSachNhaCungCap.map((ncc) => `<option value="${thoatHTML(ncc)}" ${boLocHienTai.nhaCungCap === ncc ? "selected" : ""}>${thoatHTML(ncc)}</option>`).join("")}
              </select>
            </label>

            <label class="text-[12px] font-semibold text-gray-400">
              Mức giá nhanh
              <select id="locKhoangGiaCuaHang" class="mt-1.5 w-full rounded-lg border border-[#30453b] bg-[#0f1915] px-3 py-2 text-xs text-gray-200 focus:border-emerald-500 focus:outline-none">
                <option value="" ${boLocHienTai.khoangGia === "" ? "selected" : ""}>Tất cả mức giá</option>
                <option value="duoi-50" ${boLocHienTai.khoangGia === "duoi-50" ? "selected" : ""}>Dưới 50.000đ</option>
                <option value="50-100" ${boLocHienTai.khoangGia === "50-100" ? "selected" : ""}>50.000đ – 100.000đ</option>
                <option value="100-200" ${boLocHienTai.khoangGia === "100-200" ? "selected" : ""}>100.000đ – 200.000đ</option>
                <option value="tren-200" ${boLocHienTai.khoangGia === "tren-200" ? "selected" : ""}>Trên 200.000đ</option>
              </select>
            </label>

            <div class="text-[12px] font-semibold text-gray-400">
              Khoảng giá tùy chỉnh (đ)
              <div class="mt-1.5 flex items-center gap-1.5">
                <input id="locGiaTuCuaHang" type="number" min="0" step="1000" value="${thoatHTML(boLocHienTai.giaTu)}" placeholder="Từ" class="w-full rounded-lg border border-[#30453b] bg-[#0f1915] px-2.5 py-2 text-xs text-gray-200 placeholder-gray-500 focus:border-emerald-500 focus:outline-none">
                <span class="text-gray-500">–</span>
                <input id="locGiaDenCuaHang" type="number" min="0" step="1000" value="${thoatHTML(boLocHienTai.giaDen)}" placeholder="Đến" class="w-full rounded-lg border border-[#30453b] bg-[#0f1915] px-2.5 py-2 text-xs text-gray-200 placeholder-gray-500 focus:border-emerald-500 focus:outline-none">
              </div>
            </div>

            <div class="flex flex-col justify-between gap-2 pt-1">
              <label class="flex cursor-pointer items-center gap-2 text-xs text-gray-300">
                <input id="locChiConHangCuaHang" type="checkbox" class="h-4 w-4 rounded accent-emerald-500" style="min-height:0" ${boLocHienTai.chiConHang ? "checked" : ""}>
                <span>Chỉ hiện sản phẩm còn hàng</span>
              </label>
              <div class="flex items-center gap-2">
                <button type="button" id="nutApDungGiaCuaHang" class="flex-1 rounded-lg bg-emerald-700 px-3 py-2 text-xs font-bold text-white transition-colors hover:bg-emerald-600">Lọc giá</button>
                ${dangLoc ? `<button type="button" data-xoa-bo-loc class="rounded-lg border border-[#30453b] bg-[#101915] px-3 py-2 text-xs font-semibold text-gray-300 hover:border-amber-500 hover:text-amber-300">Đặt lại</button>` : ""}
              </div>
            </div>
          </div>
        </div>

        <div class="grid grid-cols-2 gap-3 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-4">${ketQuaSanPham.length ? sanPhamTrangHienTai.map(veSanPham).join("") : `<div class="col-span-full rounded-xl border border-dashed border-[#3f493f] bg-[#141d1a] p-10 text-center text-sm text-gray-400"><strong class="block text-white">${dangLoc ? "Không tìm thấy sản phẩm phù hợp" : dangTaiSanPham ? "Đang tải sản phẩm" : loiTaiSanPham ? "Không thể tải sản phẩm" : "Chưa có sản phẩm"}</strong><span class="mt-1 block">${dangLoc ? "Thử thay đổi khoảng giá, nhà cung cấp hoặc bấm Đặt lại bộ lọc." : dangTaiSanPham ? "Đang kết nối đến hệ thống." : loiTaiSanPham ? "Kiểm tra kết nối máy chủ rồi thử lại." : "Danh mục chưa có dữ liệu."}</span>${dangLoc ? `<button type="button" data-xoa-bo-loc class="mt-4 inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-emerald-700 px-4 text-xs font-bold text-white hover:bg-emerald-600">Xóa bộ lọc</button>` : ""}</div>`}</div>
        ${vePhanTrangSanPham(ketQuaSanPham.length, tongSoTrang, viTriBatDau)}
      </section>
    </div>
  </div>`;
}

function vePhanTrangSanPham(tongSanPham, tongSoTrang, viTriBatDau) {
  if (tongSoTrang <= 1) return "";

  const trangDau = Math.max(1, Math.min(trangSanPham - 2, tongSoTrang - 4));
  const trangCuoi = Math.min(tongSoTrang, trangDau + 4);
  const trang = Array.from(
    { length: trangCuoi - trangDau + 1 },
    (_, viTri) => trangDau + viTri,
  );
  return `<nav class="flex flex-col items-center justify-between gap-3 border-t border-[#3f493f]/60 pt-4 sm:flex-row" aria-label="Phân trang sản phẩm">
    <span class="text-[13.2px] text-gray-500">Hiển thị ${viTriBatDau + 1}–${Math.min(viTriBatDau + soSanPhamMoiTrang, tongSanPham)} trong ${tongSanPham} sản phẩm</span>
    <div class="st-pagination-controls flex items-center gap-1">
      <button class="flex min-h-9 items-center gap-1 rounded-lg border border-[#3f493f] px-3 text-xs text-gray-300 hover:border-emerald-500 hover:text-emerald-300 disabled:opacity-40" data-trang-san-pham="${trangSanPham - 1}" aria-label="Trang trước" ${trangSanPham === 1 ? "disabled" : ""}>${taoIcon("chevron-left")} Trước</button>
      ${trang.map((soTrang) => `<button class="grid h-9 min-w-9 place-items-center rounded-lg border text-xs ${soTrang === trangSanPham ? "border-emerald-600 bg-emerald-700 text-white" : "border-[#3f493f] text-gray-300 hover:border-emerald-500 hover:text-emerald-300"}" data-trang-san-pham="${soTrang}" aria-label="Trang ${soTrang}" ${soTrang === trangSanPham ? 'aria-current="page"' : ""}>${soTrang}</button>`).join("")}
      <button class="flex min-h-9 items-center gap-1 rounded-lg border border-[#3f493f] px-3 text-xs text-gray-300 hover:border-emerald-500 hover:text-emerald-300 disabled:opacity-40" data-trang-san-pham="${trangSanPham + 1}" aria-label="Trang sau" ${trangSanPham === tongSoTrang ? "disabled" : ""}>Sau ${taoIcon("chevron-right")}</button>
    </div>
  </nav>`;
}

function duaSanPhamLenDau() {
  const mucSanPham = document.getElementById("sanPhamNoiBat");
  if (mucSanPham)
    mucSanPham.scrollIntoView({ behavior: "smooth", block: "start" });
}

function veCamNang() {
  const baiViet = duLieuLuu.benhCay;
  oNoiDung.innerHTML = `<div class="mx-auto flex w-full max-w-7xl flex-col gap-6 px-4 py-6 sm:px-6 lg:px-8">
    <nav class="flex flex-wrap items-center gap-2 text-xs text-gray-500" aria-label="Breadcrumb"><button class="text-gray-400 hover:text-emerald-300" data-xem="cua-hang">Cửa hàng</button><span>/</span><span>Chăm sóc cây trồng</span><span>/</span><span class="text-gray-200">Gợi ý thuốc cho cây quả</span></nav>
    <header class="flex flex-col justify-between gap-4 border-b border-[#3f493f]/60 pb-5 md:flex-row md:items-end"><div><span class="mb-2 inline-flex items-center gap-2 rounded border border-amber-700/40 bg-[#232c29] px-2.5 py-1 text-[12px] font-bold uppercase tracking-wider text-amber-300"><span class="material-symbols-outlined text-lg">psychiatry</span>Thư viện chăm sóc cây</span><h1 class="text-3xl font-extrabold tracking-tight text-white md:text-4xl">Cẩm nang bệnh cây</h1><p class="mt-2 max-w-3xl text-sm leading-6 text-gray-400">Tải ảnh và mô tả triệu chứng để nhận gợi ý xử lý tham khảo.</p></div></header>
    <section class="grid items-start gap-5" aria-label="Tải ảnh cây lên">
      <div class="flex flex-col gap-4 rounded-xl border border-[#3f493f] bg-[#141d1a] p-4 sm:p-5"><div class="flex items-start justify-between gap-3 border-b border-[#3f493f]/60 pb-3"><div><h2 class="flex items-center gap-2 text-base font-bold text-white"><span class="material-symbols-outlined text-emerald-400">photo_camera</span>Ảnh cây trồng cần quan sát</h2><p class="mt-1 text-xs text-gray-400">Chọn ảnh rõ vùng cây bị bệnh cần xem.</p></div></div>
        <div class="relative grid min-h-[300px] place-items-center overflow-hidden rounded-lg border border-dashed border-[#516258] bg-[#07100d] p-5 text-center" id="vungTaiAnh"><div class="w-full" id="noiDungTaiAnh"><span class="material-symbols-outlined mb-3 text-4xl text-emerald-400">add_a_photo</span><strong class="block text-base text-white">Chụp hoặc tải ảnh cây lên</strong><p class="mx-auto mt-2 max-w-md text-xs leading-5 text-gray-400">JPG, PNG hoặc WEBP. Ảnh được gửi đến AI để nhận diện và gợi ý sản phẩm phù hợp.</p><label class="mt-4 inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-lg bg-emerald-700 px-4 text-xs font-bold text-white hover:bg-emerald-600" for="tepAnhCay"><span class="material-symbols-outlined">upload</span>Chọn ảnh</label><input id="tepAnhCay" class="sr-only" type="file" accept="image/*" capture="environment" aria-label="Chọn hoặc chụp ảnh cây"></div></div>
        <p class="flex items-start gap-2 border-t border-[#3f493f]/50 pt-3 text-[13.2px] leading-5 text-gray-400"><span class="material-symbols-outlined text-base text-amber-300">info</span>Gợi ý mang tính tham khảo, chúng tôi không chịu trách nhiệm pháp lý cho hậu quả xảy ra.</p>
      </div>
    </section>
    <section class="space-y-4"><div class="border-b border-[#3f493f]/60 pb-3"><h2 class="text-lg font-bold text-white">Thư viện cẩm nang tra cứu bệnh cây</h2><p class="mt-1 text-xs text-gray-400">Nội dung có trong hệ thống; không hiển thị kết quả chẩn đoán minh họa.</p></div>
      ${baiViet.length ? `<div class="grid gap-4 sm:grid-cols-2">${baiViet.map((bai) => `<article class="group grid grid-cols-[88px_minmax(0,1fr)] gap-4 rounded-xl border border-[#3f493f] bg-[#141d1a] p-4 transition-colors hover:border-emerald-700">${bai.anh ? `<img class="h-[88px] w-[88px] rounded-lg border border-[#3f493f] object-cover" src="${thoatHTML(bai.anh)}" alt="" loading="lazy">` : `<span class="grid h-[88px] w-[88px] place-items-center rounded-lg border border-[#3f493f] bg-[#101915] text-emerald-400"><span class="material-symbols-outlined text-3xl">eco</span></span>`}<div><span class="text-[10.8px] font-bold uppercase tracking-wider text-emerald-400">${thoatHTML(bai.loai)}</span><h3 class="mt-1 text-sm font-bold text-white">${thoatHTML(bai.ten)}</h3><p class="mt-1 line-clamp-3 text-xs leading-5 text-gray-400">${thoatHTML(bai.moTa)}</p><button class="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-emerald-300 hover:text-emerald-200" data-doc-bai="${thoatHTML(bai.ma)}">Xem nội dung ${taoIcon("arrow-right")}</button></div></article>`).join("")}</div>` : ""}
    </section>
  </div>`;
}

function nhanTrangThaiDonHang(maTrangThai) {
  const nhan = {
    cho_xac_nhan: "Chờ xác nhận",
    dang_xu_ly: "Đang xử lý",
    dang_giao: "Đang giao",
    giao_that_bai: "Giao hàng thất bại",
    hoan_thanh: "Hoàn thành",
    da_huy: "Đã hủy",
    da_hoan_hang: "Đã hoàn hàng",
  };
  return nhan[maTrangThai] || "Chưa cập nhật";
}

function dinhDangNgayGio(ngayGio) {
  const giaTri = String(ngayGio || "").trim();
  if (!giaTri) return "Chưa ghi nhận";

  const chiCoNgay = /^\d{4}-\d{2}-\d{2}$/.test(giaTri);
  const phanNgay = chiCoNgay ? giaTri.split("-").map(Number) : null;
  const ngay = chiCoNgay
    ? new Date(phanNgay[0], phanNgay[1] - 1, phanNgay[2])
    : new Date(giaTri.includes("T") ? giaTri : giaTri.replace(" ", "T"));
  if (Number.isNaN(ngay.getTime())) return giaTri;
  return new Intl.DateTimeFormat("vi-VN", {
    dateStyle: "short",
    ...(chiCoNgay ? {} : { timeStyle: "short" }),
  }).format(ngay);
}

function dinhDangNgayGioGiay(giaTri) {
  const chuoi = String(giaTri || "").trim();
  if (!chuoi) return "Chưa có ngày";
  const khop = chuoi.match(
    /^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2})(?::(\d{2}))?)?/,
  );
  if (khop) {
    const [, nam, thang, ngay, gio, phut, giay] = khop;
    if (gio !== undefined && phut !== undefined) {
      return `${ngay}/${thang}/${nam} ${gio}:${phut}:${giay ?? "00"}`;
    }
    return `${ngay}/${thang}/${nam}`;
  }
  return dinhDangNgayGio(chuoi);
}

function veNoiDungChiTietDonHang(donHang) {
  const dongHang = Array.isArray(donHang.dongHang) ? donHang.dongHang : [];
  const maHD = thoatHTML(donHang.MaHD || "");
  const thoiGianDat = String(donHang.NgayTao || donHang.Ngaylap || "");
  const tamTinh = dongHang.reduce(
    (tong, dong) => tong + Number(dong.ThanhTien ?? dong.TongHD ?? 0),
    0,
  );
  const phiVanChuyen = Number(donHang.phiVanChuyen ?? 0);
  const khoangCachKm =
    donHang.khoangCachKm !== null &&
    donHang.khoangCachKm !== undefined &&
    donHang.khoangCachKm !== ""
      ? Number(donHang.khoangCachKm)
      : null;
  const chuoiPhiShip =
    phiVanChuyen > 0
      ? `${dinhDangTien(phiVanChuyen)}${khoangCachKm !== null ? ` (${khoangCachKm} km)` : ""}`
      : khoangCachKm !== null
        ? `Miễn phí (${khoangCachKm} km)`
        : "0 ₫";

  return `<div class="space-y-4">
    <header class="flex flex-wrap items-start justify-between gap-3">
      <div>
        <h3 class="text-base font-bold text-white">Chi tiết đơn hàng #${maHD}</h3>
        <p class="mt-1 text-sm text-gray-300">Ngày đặt:
          <time datetime="${thoatHTML(thoiGianDat)}">${thoatHTML(dinhDangNgayGioGiay(thoiGianDat))}</time>
        </p>
        ${donHang.diaChiGiao ? `<p class="mt-1 text-xs text-gray-400">Địa chỉ giao: ${thoatHTML(donHang.diaChiGiao)}</p>` : ""}
      </div>
      <div class="space-y-1 text-right text-xs text-gray-300">
        <p>Tạm tính: <strong class="font-semibold text-gray-200">${dinhDangTien(tamTinh)}</strong></p>
        <p>Phí vận chuyển: <strong class="font-semibold text-gray-200">${thoatHTML(chuoiPhiShip)}</strong></p>
        <p class="text-sm">Tổng thanh toán:
          <strong class="text-base font-extrabold text-emerald-300">${dinhDangTien(donHang.tong || tamTinh + phiVanChuyen)}</strong>
        </p>
      </div>
    </header>
    <section aria-label="Sản phẩm trong đơn hàng">
      <h4 class="mb-3 text-sm font-bold text-white">Sản phẩm đã mua</h4>
      ${
        dongHang.length
          ? `<ul class="divide-y divide-[#3f493f]/60 rounded-lg border border-[#3f493f]/70">
            ${dongHang
              .map((dong) => {
                const tenSP = dong.TenSP || `Sản phẩm ${dong.MaSP || ""}`;
                const spTrongKho = duLieuLuu.sanPham.find(
                  (sp) => sp.MaSP === dong.MaSP,
                );
                const duongDanAnh = dong.anh || spTrongKho?.anh || "";
                const anh = duongDanAnh
                  ? `<img class="h-16 w-16 shrink-0 rounded-lg border border-[#3f493f]/70 bg-[#141d1a] object-contain p-1" src="${thoatHTML(duongDanAnh)}" alt="${thoatHTML(tenSP)}" loading="lazy" decoding="async">`
                  : `<span class="grid h-16 w-16 shrink-0 place-items-center rounded-lg border border-[#3f493f]/70 bg-[#18211e] text-emerald-300" aria-hidden="true">${taoIcon("package")}</span>`;
                return `<li class="flex min-w-0 items-center gap-3 p-3 sm:gap-4">
                ${anh}
                <div class="min-w-0 flex-1">
                  <strong class="block break-words text-sm text-white">${thoatHTML(tenSP)}</strong>
                  <span class="mt-1 block text-xs text-gray-400">Mã: ${thoatHTML(dong.MaSP || "—")}${dong.DviTinh ? ` · ${thoatHTML(dong.DviTinh)}` : ""}</span>
                  <span class="mt-1 block text-xs text-gray-300">${dinhDangTien(dong.GiaBan || 0)} × ${thoatHTML(dong.SlBan)}</span>
                </div>
                <strong class="shrink-0 text-right text-xs font-bold text-emerald-300">${dinhDangTien(dong.ThanhTien ?? dong.TongHD ?? 0)}</strong>
              </li>`;
              })
              .join("")}
          </ul>`
          : `<p class="rounded-lg border border-dashed border-[#3f493f] p-4 text-sm text-gray-400">Đơn hàng chưa có thông tin sản phẩm.</p>`
      }
    </section>
  </div>`;
}

function nhanPhuongThucThanhToan(maPhuongThuc) {
  return (
    {
      cod: "Thanh toán khi nhận hàng",
      vnpay: "Thanh toán trực tuyến qua VNPay",
    }[maPhuongThuc] || "Chưa có thông tin"
  );
}

function nhanTrangThaiThanhToan(maTrangThai) {
  return (
    {
      cho_thanh_toan: "Chờ thanh toán",
      da_thanh_toan: "Đã thanh toán",
      khong_can_thanh_toan: "Không cần thanh toán",
      cho_hoan_tien: "Chờ hoàn tiền",
      da_hoan_tien: "Đã hoàn tiền",
    }[maTrangThai] || "Chưa xác định"
  );
}

function veThanhPhanTrangDon(
  trangHienTaiDon,
  tongTrang,
  tongDon,
  batDau,
  ketThuc,
  thuocTinhNut,
) {
  if (!tongDon) return "";
  const cacNutTrang =
    tongTrang > 1
      ? `<div class="flex flex-wrap items-center gap-1.5">
          <button type="button" class="inline-flex h-8 items-center rounded-lg border border-[#30453b] bg-[#0f1915] px-2.5 text-xs font-semibold text-gray-200 transition-colors hover:border-emerald-700 hover:text-emerald-300 disabled:cursor-not-allowed disabled:opacity-40" ${thuocTinhNut}="${Math.max(1, trangHienTaiDon - 1)}" ${trangHienTaiDon <= 1 ? "disabled" : ""}>Trước</button>
          ${Array.from({ length: tongTrang }, (_, i) => {
            const soTrang = i + 1;
            const dangChon = soTrang === trangHienTaiDon;
            return `<button type="button" class="inline-flex h-8 min-w-8 items-center justify-center rounded-lg border px-2 text-xs font-bold transition-colors ${dangChon ? "border-emerald-600 bg-emerald-700 text-white" : "border-[#30453b] bg-[#0f1915] text-gray-300 hover:border-emerald-700 hover:text-emerald-300"}" ${thuocTinhNut}="${soTrang}" ${dangChon ? 'aria-current="page"' : ""}>${soTrang}</button>`;
          }).join("")}
          <button type="button" class="inline-flex h-8 items-center rounded-lg border border-[#30453b] bg-[#0f1915] px-2.5 text-xs font-semibold text-gray-200 transition-colors hover:border-emerald-700 hover:text-emerald-300 disabled:cursor-not-allowed disabled:opacity-40" ${thuocTinhNut}="${Math.min(tongTrang, trangHienTaiDon + 1)}" ${trangHienTaiDon >= tongTrang ? "disabled" : ""}>Sau</button>
        </div>`
      : "";
  return `<div class="flex flex-wrap items-center justify-between gap-3 border-t border-[#1f332c] bg-[#101915] px-4 py-3 text-xs text-gray-400">
    <span>Hiển thị <strong class="text-gray-200">${batDau}–${ketThuc}</strong> / <strong class="text-gray-200">${tongDon}</strong> đơn hàng${tongTrang > 1 ? ` (Trang ${trangHienTaiDon}/${tongTrang})` : ""}</span>
    ${cacNutTrang}
  </div>`;
}

// =============================================================================
// LUỒNG HIỂN THỊ DANH SÁCH ĐƠN HÀNG CỦA KHÁCH HÀNG (ORDER HISTORY VIEW)
// =============================================================================
function veDonHang() {
  // 1. Kiểm tra trạng thái phiên và phân quyền
  const laKhachHang = coQuyenUI("don_hang.xem_cua_minh");
  const chuaDangNhap = duLieuLuu.taiKhoan === null;
  const danhSach = laKhachHang ? duLieuLuu.donHang : [];
  const tongTrangDon = Math.max(
    1,
    Math.ceil(danhSach.length / soDonHangMoiTrang),
  );
  if (trangDonHangKhach > tongTrangDon) trangDonHangKhach = tongTrangDon;
  if (trangDonHangKhach < 1) trangDonHangKhach = 1;
  const viTriBatDauDon = (trangDonHangKhach - 1) * soDonHangMoiTrang;
  const danhSachTrangHienTai = danhSach.slice(
    viTriBatDauDon,
    viTriBatDauDon + soDonHangMoiTrang,
  );

  // 2. Tính toán các chỉ số thống kê đơn hàng của tài khoản
  const tongChiTieu = danhSach.reduce(
    (tong, don) => tong + Number(don.tong || 0),
    0,
  );
  const soHoanTat = danhSach.filter(
    (don) => don.trangThai === "hoan_thanh",
  ).length;
  const tongSanPham = danhSach.reduce(
    (tong, don) =>
      tong +
      (don.dongHang || []).reduce(
        (so, dong) => so + Number(dong.SlBan || 0),
        0,
      ),
    0,
  );

  // 3. Xử lý các trạng thái hiển thị: Chưa đăng nhập, Đang tải dữ liệu, Lỗi mạng hoặc Hiển thị danh sách thẻ đơn hàng
  const noiDungDonHang = !laKhachHang
    ? `<div class="flex flex-col items-center rounded-xl border border-dashed border-[#3f493f] bg-[#141d1a] px-5 py-12 text-center"><strong class="text-sm text-white">${chuaDangNhap ? "Đăng nhập bằng tài khoản khách hàng" : "Tài khoản hiện tại không có quyền xem lịch sử mua hàng khách hàng"}</strong><span class="mt-2 text-xs text-gray-400">Đơn hàng chỉ được hiển thị cho đúng tài khoản đã đặt.</span>${chuaDangNhap ? `<button class="mt-4 inline-flex min-h-10 items-center gap-2 rounded-lg bg-emerald-700 px-4 text-xs font-bold text-white" id="nutMoDangNhap">${taoIcon("log-in")} Đăng nhập</button>` : ""}</div>`
    : dangTaiDonHang
      ? `<div class="rounded-xl border border-[#3f493f] bg-[#141d1a] p-8 text-center text-sm text-gray-400">Đang tải đơn hàng từ hệ thống...</div>`
      : loiTaiDonHang
        ? `<div class="rounded-xl border border-red-900/50 bg-[#141d1a] p-8 text-center" role="alert"><p class="text-sm text-red-300">Không thể tải lịch sử đơn hàng.</p><button class="mt-3 text-xs font-semibold text-emerald-300" data-tai-don-hang>Tải lại</button></div>`
        : danhSach.length
          ? `<div class="hidden items-center gap-3 px-4 pb-1 text-[11px] font-semibold uppercase tracking-wider text-gray-500 lg:grid lg:grid-cols-[235px_minmax(0,1fr)_120px_110px_172px] xl:grid-cols-[235px_minmax(0,1fr)_165px_120px_110px_172px]">
              <span>Mã đơn · Thời gian đặt</span>
              <span>Sản phẩm</span>
              <span class="hidden xl:block">Thanh toán</span>
              <span class="text-center">Trạng thái</span>
              <span class="text-right">Tổng tiền</span>
              <span class="text-left">Thao tác</span>
            </div>` +
            danhSachTrangHienTai
              .map((don) => {
                const trangThai = don.trangThai || "";
                const coTheHuy = ["cho_xac_nhan", "dang_xu_ly"].includes(
                  trangThai,
                );
                const dangGiao = trangThai === "dang_giao";
                const mauTrangThai = [
                  "da_huy",
                  "da_hoan_hang",
                  "giao_that_bai",
                ].includes(trangThai)
                  ? "border-red-800 bg-red-950/50 text-red-300"
                  : trangThai === "hoan_thanh"
                    ? "border-emerald-800 bg-emerald-950/40 text-emerald-300"
                    : "border-amber-800 bg-amber-950/40 text-amber-300";
                const maHD = thoatHTML(don.MaHD);
                const ngayLap = thoatHTML(
                  dinhDangNgayGioGiay(don.NgayTao || don.Ngaylap),
                );
                const nhanTT = nhanTrangThaiDonHang(don.trangThai);
                const cacDong = Array.isArray(don.dongHang) ? don.dongHang : [];
                const dongDau = cacDong[0];
                const tenSanPhamDau = dongDau
                  ? thoatHTML(dongDau.TenSP || dongDau.MaSP)
                  : `Đơn hàng #${maHD}`;
                const soLuongDau = dongDau ? thoatHTML(dongDau.SlBan) : "";
                const soMonConLai = Math.max(0, cacDong.length - 1);
                const phuongThucDayDu = nhanPhuongThucThanhToan(don.phuongThuc);
                const phuongThucNgan =
                  don.phuongThuc === "vnpay" ? "VNPay" : "COD";
                const trangThaiTT = nhanTrangThaiThanhToan(
                  don.trangThaiThanhToan,
                );
                const coThanhToanLai =
                  don.phuongThuc === "vnpay" &&
                  don.trangThaiThanhToan === "cho_thanh_toan" &&
                  !["da_huy", "da_hoan_hang", "giao_that_bai"].includes(
                    don.trangThai,
                  );
                return `<article data-order-card data-ma-don-hang="${maHD}" class="overflow-hidden rounded-xl border border-[#3f493f] bg-[#141d1a] transition-colors hover:border-emerald-700/70">
                  <div class="grid grid-cols-1 items-center gap-x-3 gap-y-2.5 px-4 py-3 lg:grid-cols-[235px_minmax(0,1fr)_120px_110px_172px] xl:grid-cols-[235px_minmax(0,1fr)_165px_120px_110px_172px]">
                    <div class="flex min-w-0 items-center justify-between gap-2 lg:justify-start">
                      <div class="flex items-center gap-1.5 whitespace-nowrap">
                        <span class="text-sm font-bold text-white">#${maHD}</span>
                        <span class="text-xs text-gray-400">· ${ngayLap}</span>
                      </div>
                      <span class="inline-flex items-center gap-1 whitespace-nowrap rounded-full border px-2.5 py-0.5 text-[11px] font-semibold lg:hidden ${mauTrangThai}">
                        <span class="h-1.5 w-1.5 rounded-full bg-current"></span>${nhanTT}
                      </span>
                    </div>
                    <div class="min-w-0">
                      <p class="truncate text-sm font-medium text-gray-200" title="${tenSanPhamDau}">
                        ${tenSanPhamDau}${dongDau ? `<span class="ml-1 text-xs font-normal text-gray-400">× ${soLuongDau}</span>` : ""}${soMonConLai > 0 ? `<span class="ml-1.5 text-xs font-semibold text-emerald-300">+${soMonConLai} SP</span>` : ""}
                      </p>
                    </div>
                    <div class="hidden min-w-0 xl:block">
                      <p class="truncate text-xs text-gray-400" title="${thoatHTML(phuongThucDayDu)} - ${thoatHTML(trangThaiTT)}">
                        ${phuongThucNgan} · ${trangThaiTT}
                      </p>
                    </div>
                    <div class="hidden justify-center lg:flex">
                      <span class="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-0.5 text-xs font-semibold ${mauTrangThai}">
                        <span class="h-1.5 w-1.5 rounded-full bg-current"></span>${nhanTT}
                      </span>
                    </div>
                    <div class="flex items-center justify-between gap-2 border-t border-[#3f493f]/60 pt-2 lg:contents">
                      <div class="whitespace-nowrap text-sm font-bold tabular-nums text-emerald-300 lg:text-right">
                        ${dinhDangTien(don.tong)}
                      </div>
                      <div class="flex items-center justify-end gap-2 lg:justify-start">
                        <button type="button" class="inline-flex h-8 w-[80px] items-center justify-center gap-1 whitespace-nowrap rounded-lg border border-emerald-700/70 bg-emerald-950/40 px-2.5 text-xs font-semibold text-emerald-300 transition-colors hover:bg-emerald-950/70 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-400" data-xem-chi-tiet-don-hang aria-expanded="false" aria-controls="chi-tiet-don-hang-${maHD}">
                          Chi tiết
                        </button>
                        ${coTheHuy || dangGiao ? `<button type="button" class="inline-flex h-8 w-[84px] items-center justify-center whitespace-nowrap rounded-lg border border-red-800/70 bg-red-950/30 px-2.5 text-xs font-semibold text-red-300 transition-colors ${coTheHuy ? "hover:bg-red-950/50" : "cursor-not-allowed opacity-50"}" data-huy-don-hang="${maHD}" ${coTheHuy ? "" : 'aria-disabled="true" data-khong-the-huy="1" title="Đơn đang giao không thể tự hủy."'}>Hủy đơn</button>` : ""}
                      </div>
                    </div>
                  </div>
                  ${coThanhToanLai ? `<div class="flex flex-wrap items-center gap-2 border-t border-[#3f493f]/40 bg-[#18211e] px-4 py-2"><button type="button" class="inline-flex h-8 items-center gap-1.5 rounded-lg bg-emerald-700 px-3 text-xs font-bold text-white hover:bg-emerald-600" data-thanh-toan-lai="${maHD}">Thanh toán lại qua VNPay</button></div>` : ""}
                  <section id="chi-tiet-don-hang-${maHD}" class="border-t border-[#3f493f]/70 bg-[#18211e] p-4 sm:p-5" data-order-detail-panel aria-label="Chi tiết đơn hàng ${maHD}" aria-live="polite" hidden></section>
                </article>`;
              })
              .join("") +
            (tongTrangDon > 1
              ? `<div class="overflow-hidden rounded-xl border border-[#3f493f]">${veThanhPhanTrangDon(
                  trangDonHangKhach,
                  tongTrangDon,
                  danhSach.length,
                  viTriBatDauDon + 1,
                  Math.min(viTriBatDauDon + soDonHangMoiTrang, danhSach.length),
                  "data-trang-don-hang-khach",
                )}</div>`
              : "")
          : `<div class="flex flex-col items-center rounded-xl border border-dashed border-[#3f493f] bg-[#141d1a] px-5 py-12 text-center"><span class="material-symbols-outlined text-4xl text-gray-500">package_2</span><strong class="mt-3 text-sm text-white">Bạn chưa có đơn hàng</strong><span class="mt-1 max-w-md text-xs leading-5 text-gray-400">Đơn hàng sẽ xuất hiện tại đây sau khi được tạo từ giỏ hàng.</span><button class="mt-4 inline-flex min-h-10 items-center gap-2 rounded-lg border border-[#3f493f] px-4 text-xs font-semibold text-gray-200" data-xem="cua-hang">Tiếp tục mua sắm ${taoIcon("arrow-right")}</button></div>`;

  oNoiDung.innerHTML = `<div class="mx-auto flex w-full max-w-7xl flex-col gap-6 px-4 py-6 sm:px-6 lg:px-8">
    <nav class="flex items-center gap-2 text-xs text-gray-500" aria-label="Breadcrumb"><button class="text-gray-400 hover:text-emerald-300" data-xem="cua-hang">Cửa hàng</button><span>/</span><span class="text-gray-200">Đơn hàng của tôi</span></nav>
    <header class="flex flex-col justify-between gap-4 border-b border-[#3f493f]/60 pb-5 sm:flex-row sm:items-end"><div><span class="mb-2 inline-flex items-center gap-2 rounded border border-emerald-800/60 bg-[#18211e] px-2.5 py-1 text-[12px] font-bold uppercase tracking-wider text-emerald-300"><span class="material-symbols-outlined text-lg">receipt_long</span>Lịch sử mua sắm</span><h1 class="text-3xl font-extrabold tracking-tight text-white md:text-4xl">Đơn hàng của tôi</h1><p class="mt-2 text-sm text-gray-400">${laKhachHang ? `Xin chào ${thoatHTML(duLieuLuu.taiKhoan.ten)} — đơn hàng được tải theo tài khoản này.` : "Đăng nhập để xem đơn hàng thuộc tài khoản của bạn."}</p></div>${laKhachHang ? `<div class="flex gap-2"><button class="inline-flex min-h-10 items-center gap-2 rounded-lg border border-[#3f493f] px-3 text-xs font-semibold text-gray-300 hover:bg-[#232c29]" data-tai-don-hang>${taoIcon("refresh-cw")} Làm mới</button><button class="inline-flex min-h-10 items-center gap-2 rounded-lg border border-[#3f493f] px-3 text-xs font-semibold text-gray-300 hover:bg-[#232c29]" data-xem="cua-hang">${taoIcon("arrow-left")} Tiếp tục mua sắm</button></div>` : ""}</header>
    <section class="grid grid-cols-1 gap-3 sm:grid-cols-3" aria-label="Tổng quan đơn hàng"><article class="flex items-center justify-between rounded-xl border border-[#3f493f] bg-[#141d1a] p-4"><div><span class="text-[12px] font-bold uppercase tracking-wider text-gray-400">Tổng đơn hàng</span><strong class="mt-1 block text-2xl font-extrabold text-white">${danhSach.length}</strong></div><span class="grid h-10 w-10 place-items-center rounded-lg bg-emerald-950 text-emerald-300"><span class="material-symbols-outlined">inventory_2</span></span></article><article class="flex items-center justify-between rounded-xl border border-[#3f493f] bg-[#141d1a] p-4"><div><span class="text-[12px] font-bold uppercase tracking-wider text-gray-400">Đã hoàn tất</span><strong class="mt-1 block text-2xl font-extrabold text-white">${soHoanTat}</strong></div><span class="grid h-10 w-10 place-items-center rounded-lg bg-emerald-950 text-emerald-300"><span class="material-symbols-outlined">task_alt</span></span></article><article class="flex items-center justify-between rounded-xl border border-[#3f493f] bg-[#141d1a] p-4"><div><span class="text-[12px] font-bold uppercase tracking-wider text-gray-400">Sản phẩm đã đặt</span><strong class="mt-1 block text-2xl font-extrabold text-white">${tongSanPham}</strong></div><span class="grid h-10 w-10 place-items-center rounded-lg bg-amber-950/60 text-amber-300"><span class="material-symbols-outlined">shopping_bag</span></span></article></section>
    <section class="space-y-4"><div class="flex flex-col justify-between gap-2 border-b border-[#3f493f]/60 pb-3 sm:flex-row sm:items-end"><div><h2 class="text-lg font-bold text-white">Lịch sử giao dịch</h2><p class="mt-1 text-xs text-gray-400">Đơn hàng và trạng thái thanh toán lấy trực tiếp từ hệ thống.</p></div><span class="text-xs text-gray-500">Tổng giá trị đơn hàng: <strong class="text-emerald-300">${dinhDangTien(tongChiTieu)}</strong></span></div>
      <div class="space-y-4">${noiDungDonHang}</div>
    </section>
  </div>`;
}

async function taiChiTietDonHang(theDon) {
  const maHD = theDon?.dataset.maDonHang;
  const noiDung = theDon?.querySelector("[data-order-detail-panel]");
  if (!maHD || !noiDung || noiDung.dataset.loading === "true") return;

  noiDung.dataset.loading = "true";
  noiDung.innerHTML = `<p class="text-sm text-gray-400" role="status">Đang tải chi tiết đơn hàng...</p>`;

  try {
    const phanHoi = await goiApi(`/api/don-hang/${encodeURIComponent(maHD)}`);
    if (!phanHoi?.donHang) {
      throw new Error("Máy chủ chưa trả về thông tin chi tiết đơn hàng.");
    }

    noiDung.innerHTML = veNoiDungChiTietDonHang(phanHoi.donHang);
    noiDung.dataset.loaded = "true";
    veIcon();
  } catch (loi) {
    console.error("Không thể tải chi tiết đơn hàng.", loi);
    noiDung.innerHTML = `<div class="flex flex-wrap items-center justify-between gap-3" role="alert">
      <p class="text-sm text-red-300">Không thể tải chi tiết đơn hàng. ${thoatHTML(loi.message || "Vui lòng thử lại.")}</p>
      <button type="button" class="inline-flex min-h-11 items-center rounded-lg border border-[#3f493f] px-3 text-sm font-semibold text-emerald-300 hover:bg-[#232c29] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-400" data-thu-lai-chi-tiet-don-hang>Thử tải lại</button>
    </div>`;
    veIcon();
  } finally {
    delete noiDung.dataset.loading;
  }
}

function veTaiKhoan() {
  const taiKhoan = duLieuLuu.taiKhoan;
  const vaiTro =
    taiKhoan?.vaiTro === "admin"
      ? "Quản trị viên"
      : taiKhoan?.vaiTro === "nhan_vien"
        ? "Nhân viên"
        : "Khách hàng";
  oNoiDung.innerHTML = `<div class="mx-auto flex w-full max-w-7xl flex-col gap-6 px-4 py-6 sm:px-6 lg:px-8">
    <nav class="flex items-center gap-2 text-xs text-gray-500" aria-label="Breadcrumb"><button class="text-gray-400 hover:text-emerald-300" data-xem="cua-hang">Cửa hàng</button><span>/</span><span class="text-gray-200">Tài khoản</span></nav>
    <header class="flex flex-col justify-between gap-4 border-b border-[#3f493f]/60 pb-5 sm:flex-row sm:items-end"><div><span class="mb-2 inline-flex items-center gap-2 rounded border border-emerald-800/60 bg-[#18211e] px-2.5 py-1 text-[12px] font-bold uppercase tracking-wider text-emerald-300"><span class="material-symbols-outlined text-lg">account_circle</span>Hồ sơ của bạn</span><h1 class="text-3xl font-extrabold tracking-tight text-white md:text-4xl">Tài khoản</h1><p class="mt-2 text-sm text-gray-400">Thông tin hồ sơ và trạng thái phiên đăng nhập.</p></div>${taiKhoan ? `<button class="inline-flex min-h-10 items-center gap-2 self-start rounded-lg border border-[#3f493f] px-3 text-xs font-semibold text-gray-300 hover:bg-[#232c29]" id="nutDangXuat">${taoIcon("log-out")} Đăng xuất</button>` : ""}</header>
    <section class="grid items-start gap-5 lg:grid-cols-12">
      <article class="overflow-hidden rounded-xl border border-[#3f493f] bg-[#141d1a] lg:col-span-8">
        <div class="flex flex-col gap-4 border-b border-[#3f493f]/60 bg-[#18211e] p-5 sm:flex-row sm:items-center">
          <div class="grid h-16 w-16 shrink-0 place-items-center rounded-xl border border-emerald-800/50 bg-emerald-950/60 text-emerald-300"><span class="material-symbols-outlined text-4xl">person</span></div>
          <div class="min-w-0">
            <span class="text-[12px] font-bold uppercase tracking-wider ${taiKhoan ? "text-emerald-300" : "text-amber-300"}">${taiKhoan ? "Tài khoản đang đăng nhập" : "Chưa đăng nhập"}</span>
            <h2 class="mt-1 truncate text-xl font-bold text-white">${taiKhoan ? thoatHTML(taiKhoan.ten) : "Đăng nhập để tiếp tục"}</h2>
            <p class="mt-1 text-xs text-gray-400">${taiKhoan ? `Vai trò: ${vaiTro}` : "Đăng nhập để xem đơn hàng gắn với tài khoản của bạn."}</p>
          </div>
        </div>
        <div class="divide-y divide-[#3f493f]/50 px-5">
          ${
            taiKhoan
              ? `
            <div class="flex flex-wrap items-center justify-between gap-2 py-4"><span class="text-xs text-gray-400">Tên tài khoản</span><strong class="text-xs text-gray-100">${thoatHTML(taiKhoan.tenTaiKhoan || "")}</strong></div>
            <div class="flex flex-wrap items-center justify-between gap-2 py-4"><span class="text-xs text-gray-400">Địa chỉ Gmail</span><span class="flex flex-wrap items-center gap-2"><strong class="text-xs text-gray-100">${thoatHTML(taiKhoan.email || "Chưa cập nhật")}</strong>${taiKhoan.email ? `<span class="inline-flex items-center gap-1 rounded-full border border-emerald-700/60 bg-emerald-950/60 px-2 py-0.5 text-[11px] font-semibold text-emerald-300">${taoIcon("badge-check")} Đã xác minh OTP</span>` : ""}</span></div>
            <div class="flex flex-wrap items-center justify-between gap-2 py-4"><span class="text-xs text-gray-400">Vai trò</span><strong class="text-xs text-gray-100">${vaiTro}</strong></div>
            <div class="flex flex-wrap items-center justify-between gap-2 py-4"><span class="text-xs text-gray-400">Mật khẩu</span><button class="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-[#3f493f] bg-[#18211e] px-3 text-xs font-semibold text-emerald-300 hover:border-emerald-600 hover:bg-[#1d2b24]" type="button" data-mo-che-do-tai-khoan="doi-mat-khau">${taoIcon("key-round")} Đổi mật khẩu</button></div>
            <div class="flex flex-wrap items-center justify-between gap-2 py-4"><span class="text-xs text-gray-400">Phiên làm việc</span><strong class="inline-flex items-center gap-1.5 text-xs text-emerald-300"><span class="material-symbols-outlined text-base">verified_user</span>Đã xác thực</strong></div>
            <div class="flex flex-wrap gap-3 py-4">${taiKhoan.vaiTro === "khach_hang" ? `<button class="inline-flex min-h-11 items-center gap-2 rounded-lg bg-emerald-700 px-4 text-xs font-bold text-white hover:bg-emerald-600" data-xem="don-hang"><span class="material-symbols-outlined">receipt_long</span> Xem đơn hàng</button>` : `<button class="inline-flex min-h-11 items-center gap-2 rounded-lg bg-emerald-700 px-4 text-xs font-bold text-white hover:bg-emerald-600" data-xem="quan-tri"><span class="material-symbols-outlined">dashboard</span> Mở trang quản trị</button>`}</div>
          `
              : `
            <div class="flex flex-wrap gap-3 py-5">
              <button class="inline-flex min-h-11 items-center gap-2 rounded-lg bg-emerald-700 px-4 text-xs font-bold text-white hover:bg-emerald-600" id="nutMoDangNhap">${taoIcon("log-in")} Đăng nhập</button>
              <button class="inline-flex min-h-11 items-center gap-2 rounded-lg border border-[#3f493f] px-4 text-xs font-semibold text-gray-200 hover:bg-[#232c29]" id="nutMoDangKy"><span class="material-symbols-outlined">person_add</span> Tạo tài khoản</button>
            </div>
          `
          }
        </div>
      </article>
      <aside class="flex flex-col gap-3 rounded-xl border border-[#3f493f] bg-[#141d1a] p-5 lg:col-span-4">
        <span class="grid h-10 w-10 place-items-center rounded-lg bg-emerald-950 text-emerald-300"><span class="material-symbols-outlined">shield_lock</span></span>
        <h2 class="text-base font-bold text-white">Bảo mật tài khoản</h2>
        <p class="text-xs leading-5 text-gray-400">Phiên đăng nhập được kiểm tra bởi máy chủ. Không chia sẻ mật khẩu hoặc mã xác thực với người khác.</p>
        ${taiKhoan ? `<button class="mt-1 inline-flex min-h-10 items-center justify-between gap-2 border-t border-[#3f493f]/60 pt-3 text-left text-xs font-semibold text-emerald-300 hover:text-emerald-200" type="button" data-mo-che-do-tai-khoan="doi-mat-khau">Đổi mật khẩu định kỳ ${taoIcon("arrow-right")}</button>` : ""}
      </aside>
    </section>
  </div>`;
}

function veQuanTri() {
  if (!["nhan_vien", "admin"].includes(duLieuLuu.taiKhoan?.vaiTro)) {
    return chuyenTrang("cua-hang");
  }
  const laAdmin = duLieuLuu.taiKhoan.vaiTro === "admin";
  const quyenSP = {
    coThem: coQuyenUI("san_pham.them"),
    coSua: coQuyenUI("san_pham.sua"),
    coAn: coQuyenUI("san_pham.an"),
    coXoa: coQuyenUI("san_pham.xoa"),
    coKhoiPhuc: coQuyenUI("san_pham.khoi_phuc"),
  };
  const coXemTaiKhoan = coQuyenUI("tai_khoan.xem");
  const coXemNhatKy = coQuyenUI("nhat_ky.xem");
  const quyenNCC = {
    coXem: coQuyenUI("nha_cung_cap.xem"),
    coThem: coQuyenUI("nha_cung_cap.them"),
    coSua: coQuyenUI("nha_cung_cap.sua"),
  };
  if (tabQuanTri === "nguoi-dung" && !coXemTaiKhoan) tabQuanTri = "tong-quan";
  if (tabQuanTri === "nhat-ky" && !coXemNhatKy) tabQuanTri = "tong-quan";
  if (tabQuanTri === "nha-cung-cap" && !quyenNCC.coXem)
    tabQuanTri = "tong-quan";
  const sapHetHang = duLieuLuu.sanPham.filter(
    (sanPham) => Number(sanPham.Soluong) <= 5,
  );
  const tongSoLuongTon = duLieuLuu.sanPham.reduce(
    (tong, sanPham) => tong + Number(sanPham.Soluong || 0),
    0,
  );
  const giaTriTonGiaBan = duLieuLuu.sanPham.reduce(
    (tong, sanPham) =>
      tong + Number(sanPham.Giaban || 0) * Number(sanPham.Soluong || 0),
    0,
  );
  const taiKhoanTheoVaiTro = (vaiTro) =>
    duLieuQuanTri.taiKhoan.filter((taiKhoan) => taiKhoan.VaiTro === vaiTro)
      .length;
  const donChoXuLy = duLieuQuanTri.donHang.filter((don) =>
    ["cho_xac_nhan", "dang_xu_ly"].includes(don.trangThai),
  ).length;
  const donDangGiao = duLieuQuanTri.donHang.filter(
    (don) => don.trangThai === "dang_giao",
  ).length;
  const donHoanTat = duLieuQuanTri.donHang.filter(
    (don) => don.trangThai === "hoan_thanh",
  ).length;
  const donDaHuy = duLieuQuanTri.donHang.filter((don) =>
    ["da_huy", "da_hoan_hang", "giao_that_bai"].includes(don.trangThai),
  ).length;
  const cacTab = [
    ["tong-quan", "Tổng quan", "dashboard"],
    ["san-pham", "Sản phẩm & tồn kho", "inventory_2"],
    ...(quyenNCC.coXem
      ? [["nha-cung-cap", "Nhà cung cấp", "local_shipping"]]
      : []),
    ["don-hang", "Đơn hàng & Hóa đơn", "receipt_long"],
    ...(coXemTaiKhoan
      ? [["nguoi-dung", "Tài khoản & Phân quyền", "manage_accounts"]]
      : []),
    ["benh-cay", "Quản lý bài viết bệnh cây", "psychiatry"],
    ...(coXemNhatKy ? [["nhat-ky", "Nhật ký hoạt động", "history"]] : []),
  ];
  const [tieuDeTab, moTaTab] = {
    "tong-quan": [
      "Quản trị cửa hàng",
      "Hệ sinh thái đồng bộ sản phẩm, tồn kho, hóa đơn khách hàng và tài nguyên cây trồng.",
    ],
    "san-pham": [
      "Sản phẩm & tồn kho",
      "Quản lý danh mục và tồn kho từ dữ liệu sản phẩm trong hệ thống.",
    ],
    "nha-cung-cap": [
      "Quản lý nhà cung cấp",
      "Danh sách, thêm mới và cập nhật thông tin nhà cung cấp vật tư nông nghiệp.",
    ],
    "don-hang": [
      "Đơn hàng & Hóa đơn",
      "Tra cứu hóa đơn và trạng thái đơn hàng hiện có.",
    ],
    "nguoi-dung": [
      "Tài khoản & Phân quyền",
      "Danh sách tài khoản và vai trò được lưu trong hệ thống.",
    ],
    "benh-cay": [
      "Quản lý bài viết bệnh cây",
      "Tìm kiếm và xem các bài viết về bệnh cây.",
    ],
    "nhat-ky": [
      "Nhật ký hoạt động",
      "Các thao tác gần đây của nhân viên và quản trị viên.",
    ],
  }[tabQuanTri] || [
    "Quản trị cửa hàng",
    "Theo dõi dữ liệu cửa hàng từ hệ thống.",
  ];
  const materialIcon = (ten, lop = "text-base") =>
    `<span class="material-symbols-outlined ${lop}" aria-hidden="true">${ten}</span>`;
  const tabButton = ([ma, ten, icon]) =>
    `<button class="st-admin-tab flex shrink-0 items-center gap-2 border-b-2 pb-3 text-xs font-semibold transition-all sm:text-sm" role="tab" aria-selected="${tabQuanTri === ma}" data-tab-quan-tri="${ma}">${materialIcon(icon, "text-base")}<span>${ten}</span>${ma === "san-pham" ? `<span class="rounded-full border border-emerald-800 bg-emerald-950 px-1.5 py-0.5 text-[12px] text-emerald-300">${dangTaiSanPham ? "—" : duLieuLuu.sanPham.length}</span>` : ma === "nha-cung-cap" ? `<span class="rounded-full border border-emerald-800 bg-emerald-950 px-1.5 py-0.5 text-[12px] text-emerald-300">${dangTaiNhaCungCapQuanTri && !daTaiNhaCungCapQuanTri ? "—" : duLieuQuanTri.nhaCungCap.length}</span>` : ma === "don-hang" ? `<span class="rounded-full border border-amber-800 bg-amber-950 px-1.5 py-0.5 text-[12px] text-amber-300">${dangTaiDuLieuQuanTri ? "—" : duLieuQuanTri.donHang.length}</span>` : ma === "nguoi-dung" ? `<span class="rounded-full border border-emerald-800 bg-emerald-950 px-1.5 py-0.5 text-[12px] text-emerald-300">${dangTaiDuLieuQuanTri ? "—" : duLieuQuanTri.taiKhoan.length}</span>` : ""}</button>`;
  let noiDungTab = "";
  if (tabQuanTri === "tong-quan")
    noiDungTab = `<section class="grid grid-cols-1 gap-4 sm:grid-cols-2 sm:gap-5 lg:grid-cols-4" aria-label="Chỉ số cửa hàng">
    <article class="group relative overflow-hidden rounded-xl border border-[#213831] bg-[#14201c] p-5"><div class="mb-2 flex items-center justify-between text-gray-400"><span class="text-xs font-semibold uppercase tracking-wider">Sản phẩm</span><span class="grid h-8 w-8 place-items-center rounded-lg border border-emerald-800/60 bg-emerald-950/80 text-emerald-400">${materialIcon("inventory_2")}</span></div><strong class="text-3xl font-extrabold tracking-tight text-white">${dangTaiSanPham ? "—" : duLieuLuu.sanPham.length}</strong><div class="mt-3 flex justify-between border-t border-[#1b2b25] pt-3 text-xs text-gray-400"><span>${dangTaiSanPham ? "Đang tải" : "Danh mục hiện có"}</span><button class="font-semibold text-emerald-400 hover:text-emerald-300" data-tab-quan-tri="san-pham">Mở kho →</button></div></article>
    <article class="group relative overflow-hidden rounded-xl border border-[#213831] bg-[#14201c] p-5"><div class="mb-2 flex items-center justify-between text-gray-400"><span class="text-xs font-semibold uppercase tracking-wider">Tồn kho</span><span class="grid h-8 w-8 place-items-center rounded-lg border border-emerald-800/60 bg-emerald-950/80 text-emerald-400">${materialIcon("warehouse")}</span></div><strong class="text-3xl font-extrabold tracking-tight text-white">${dangTaiSanPham ? "—" : tongSoLuongTon.toLocaleString("vi-VN")}</strong><div class="mt-3 border-t border-[#1b2b25] pt-3 text-xs text-gray-400">Tổng số lượng theo đơn vị mặt hàng</div></article>
    <article class="group relative overflow-hidden rounded-xl border border-[#213831] bg-[#14201c] p-5"><div class="mb-2 flex items-center justify-between text-gray-400"><span class="text-xs font-semibold uppercase tracking-wider">Hóa đơn</span><span class="grid h-8 w-8 place-items-center rounded-lg border border-emerald-800/60 bg-emerald-950/80 text-emerald-400">${materialIcon("receipt_long")}</span></div><strong class="text-3xl font-extrabold tracking-tight text-white">${dangTaiDuLieuQuanTri ? "—" : duLieuQuanTri.donHang.length}</strong><div class="mt-3 flex justify-between border-t border-[#1b2b25] pt-3 text-xs text-gray-400"><span>${dangTaiDuLieuQuanTri ? "Đang tải" : "Đã ghi nhận"}</span><button class="font-semibold text-emerald-400 hover:text-emerald-300" data-tab-quan-tri="don-hang">Quản lý →</button></div></article>
    <article class="group relative overflow-hidden rounded-xl border border-amber-700/50 bg-[#14201c] p-5"><div class="mb-2 flex items-center justify-between text-amber-300"><span class="text-xs font-semibold uppercase tracking-wider">Cảnh báo tồn thấp</span><span class="grid h-8 w-8 place-items-center rounded-lg border border-amber-800/60 bg-amber-950/60">${materialIcon("warning")}</span></div><strong class="text-3xl font-extrabold tracking-tight text-white">${dangTaiSanPham ? "—" : sapHetHang.length}</strong><div class="mt-3 border-t border-[#342b1d] pt-3 text-xs text-gray-400">Ngưỡng theo dõi: còn tối đa 5 đơn vị</div></article>
  </section>
  <section class="grid gap-5 lg:grid-cols-[minmax(0,1.65fr)_minmax(280px,.8fr)]">
    <div class="overflow-hidden rounded-xl border border-[#213831] bg-[#14201c]"><div class="flex flex-col justify-between gap-3 border-b border-[#1f332c] p-5 sm:flex-row sm:items-center"><div><h2 class="flex items-center gap-2 text-base font-bold text-white">${materialIcon("receipt_long", "text-emerald-400")} Hóa đơn mới nhất</h2><p class="mt-1 text-xs text-gray-400">Dữ liệu hóa đơn được tải từ hệ thống.</p></div><button class="flex items-center gap-1.5 text-xs font-semibold text-emerald-400 hover:text-emerald-300" data-tab-quan-tri="don-hang">Quản lý hóa đơn ${materialIcon("arrow_forward")}</button></div>${loiTaiDuLieuQuanTri ? `<p class="p-5 text-sm text-red-300" role="alert">Không thể tải hóa đơn từ hệ thống.</p>` : dangTaiDuLieuQuanTri ? `<div class="p-8 text-center text-sm text-gray-400">Đang tải hóa đơn...</div>` : veBangDonHang(duLieuQuanTri.donHang.slice(0, 5))}</div>
    <aside class="flex flex-col justify-between rounded-xl border border-[#213831] bg-[#14201c] p-5"><div><div class="mb-3 flex items-center justify-between"><h2 class="flex items-center gap-2 text-sm font-bold text-white">${materialIcon("inventory_2", "text-emerald-400")} Cảnh báo kho hàng</h2><span class="rounded border border-amber-800/40 bg-amber-950/60 px-2 py-0.5 text-[12px] font-mono uppercase text-amber-300">${sapHetHang.length ? "Cần kiểm tra" : "Ổn định"}</span></div><p class="mb-4 text-xs text-gray-400">Các mặt hàng đạt ngưỡng số lượng tồn kho thấp.</p>${
      dangTaiSanPham
        ? `<p class="text-sm text-gray-400">Đang tải dữ liệu kho...</p>`
        : sapHetHang.length
          ? `<ul class="space-y-3">${sapHetHang
              .slice(0, 5)
              .map(
                (sp) =>
                  `<li class="flex items-center justify-between gap-3 rounded-lg border border-[#253d34] bg-[#192823] p-2.5 text-xs"><span class="min-w-0 truncate text-gray-200">${thoatHTML(sp.TenSP)}</span><strong class="shrink-0 font-mono ${Number(sp.Soluong) === 0 ? "text-red-300" : "text-amber-300"}">${Number(sp.Soluong) === 0 ? "Hết hàng" : `Còn ${thoatHTML(sp.Soluong)} ${thoatHTML(sp.DviTinh)}`}</strong></li>`,
              )
              .join("")}</ul>`
          : `<div class="rounded-lg border border-[#253d34] bg-[#192823] p-4 text-center text-xs text-gray-300">Không có sản phẩm nào dưới ngưỡng tồn kho.</div>`
    }</div><button class="mt-4 block w-full rounded-lg border border-emerald-800/40 bg-[#1c2e27] py-2 text-xs font-semibold text-emerald-300 transition-colors hover:bg-[#233a32]" data-tab-quan-tri="san-pham">Xem tồn kho</button></aside>
  </section>`;
  if (tabQuanTri === "san-pham")
    noiDungTab = `<section class="grid grid-cols-2 gap-3 sm:grid-cols-4">
      <article class="rounded-xl border border-[#213831] bg-[#14201c] p-4">${materialIcon("inventory_2", "text-emerald-400")}<p class="mt-3 text-[13.2px] text-gray-400">Tổng mặt hàng</p><strong class="text-2xl font-extrabold text-white">${dangTaiSanPham ? "—" : duLieuLuu.sanPham.length}</strong></article>
      <article class="rounded-xl border border-amber-800/50 bg-[#14201c] p-4">${materialIcon("warning", "text-amber-300")}<p class="mt-3 text-[13.2px] text-gray-400">Tồn kho thấp</p><strong class="text-2xl font-extrabold text-white">${dangTaiSanPham ? "—" : sapHetHang.length}</strong></article>
      <article class="rounded-xl border border-[#213831] bg-[#14201c] p-4">${materialIcon("task_alt", "text-emerald-400")}<p class="mt-3 text-[13.2px] text-gray-400">Còn hàng</p><strong class="text-2xl font-extrabold text-white">${dangTaiSanPham ? "—" : duLieuLuu.sanPham.filter((sp) => Number(sp.Soluong) > 5).length}</strong></article>
      <article class="rounded-xl border border-[#213831] bg-[#14201c] p-4">${materialIcon("payments", "text-amber-300")}<p class="mt-3 text-[13.2px] text-gray-400">Giá bán ước tính tồn kho</p><strong class="text-lg font-extrabold text-white">${dangTaiSanPham ? "—" : dinhDangTien(giaTriTonGiaBan)}</strong><small class="block text-[12px] text-gray-500">Không phải giá vốn nhập kho</small></article>
    </section>
    <section class="overflow-hidden rounded-xl border border-[#213831] bg-[#14201c]"><div class="flex flex-col justify-between gap-3 border-b border-[#1f332c] p-5 sm:flex-row sm:items-center"><div><h2 class="flex items-center gap-2 text-base font-bold text-white">${materialIcon("inventory_2", "text-emerald-400")} Sản phẩm &amp; tồn kho</h2><p class="mt-1 text-xs text-gray-400">Theo dõi số lượng, giá bán và nhà cung cấp.</p></div><span class="text-xs text-gray-500">${dangTaiSanPham ? "Đang đồng bộ..." : `${duLieuLuu.sanPham.length} mặt hàng`}</span></div>
      ${veBoLocKho()}${dangTaiSanPham ? `<div class="st-empty">${taoIcon("loader-circle")}<strong>Đang tải kho hàng</strong><span>Đang đọc danh mục từ hệ thống.</span></div>` : loiTaiSanPham ? `<div class="st-empty" role="alert">${taoIcon("triangle-alert")}<strong>Không thể tải sản phẩm</strong><span>Kiểm tra kết nối và thử tải lại.</span><button class="nut-phu" data-lam-moi-san-pham>${taoIcon("refresh-cw")} Thử lại</button></div>` : veBangSanPham(quyenSP.coSua || quyenSP.coAn || quyenSP.coXoa || quyenSP.coKhoiPhuc, quyenSP)}
    </section>`;
  if (tabQuanTri === "nha-cung-cap")
    noiDungTab = `<section class="overflow-hidden rounded-xl border border-[#213831] bg-[#14201c]">
      <div class="flex flex-col justify-between gap-3 border-b border-[#1f332c] p-5 sm:flex-row sm:items-center">
        <div>
          <h2 class="flex items-center gap-2 text-base font-bold text-white">${materialIcon("local_shipping", "text-emerald-400")} Danh sách nhà cung cấp</h2>
          <p class="mt-1 text-xs text-gray-400">Quản lý thông tin liên hệ và đồng bộ trực tiếp vào biểu mẫu sản phẩm.</p>
        </div>
        <span class="text-xs text-gray-500">${dangTaiNhaCungCapQuanTri && !daTaiNhaCungCapQuanTri ? "Đang tải..." : `${duLieuQuanTri.nhaCungCap.length} nhà cung cấp`}</span>
      </div>
      <div class="grid gap-3 border-b border-[#1f332c] bg-[#101915] p-4 sm:grid-cols-[minmax(220px,1fr)_auto]">
        <label class="relative block"><span class="sr-only">Tìm nhà cung cấp</span><span class="material-symbols-outlined pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3 text-base text-gray-500">search</span><input id="timNhaCungCapQuanTri" class="w-full rounded-lg border border-[#30453b] bg-[#0f1915] px-3 py-2 pl-9 text-xs text-gray-200 placeholder-gray-500 focus:border-emerald-500 focus:outline-none focus:ring-1 focus:ring-emerald-500" type="search" value="${thoatHTML(tuKhoaNhaCungCap)}" placeholder="Tìm theo mã NCC, tên, địa chỉ, SĐT..." aria-label="Tìm nhà cung cấp"></label>
        <button class="flex min-h-9 items-center justify-center gap-2 rounded-lg border border-[#30453b] bg-[#162420] px-3 text-xs font-semibold text-gray-200 transition-colors hover:border-emerald-700 hover:text-emerald-300" type="button" data-lam-moi-ncc>${materialIcon("refresh")}Tải lại</button>
        <span class="text-[13.2px] text-gray-500 sm:col-span-full" id="ketQuaLocNhaCungCap"></span>
      </div>
      ${veBangNhaCungCap(quyenNCC)}
    </section>`;
  if (tabQuanTri === "don-hang")
    noiDungTab = `<section class="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
      <article class="rounded-xl border border-amber-700/50 bg-[#14201c] p-4"><span class="text-[13.2px] font-bold text-amber-300">Chờ xử lý</span><strong class="mt-2 block text-3xl font-extrabold text-white">${dangTaiDuLieuQuanTri ? "—" : donChoXuLy}</strong><small class="text-[13.2px] text-gray-400">Cần kiểm tra</small></article>
      <article class="rounded-xl border border-[#213831] bg-[#14201c] p-4"><span class="text-[13.2px] text-gray-400">Đang giao</span><strong class="mt-2 block text-3xl font-extrabold text-white">${dangTaiDuLieuQuanTri ? "—" : donDangGiao}</strong><small class="text-[13.2px] text-gray-400">Hóa đơn</small></article>
      <article class="rounded-xl border border-[#213831] bg-[#14201c] p-4"><span class="text-[13.2px] text-gray-400">Hoàn tất</span><strong class="mt-2 block text-3xl font-extrabold text-white">${dangTaiDuLieuQuanTri ? "—" : donHoanTat}</strong><small class="text-[13.2px] text-gray-400">Hóa đơn</small></article>
      <article class="rounded-xl border border-red-900/50 bg-[#14201c] p-4"><span class="text-[13.2px] text-red-300">Hủy / hoàn trả</span><strong class="mt-2 block text-3xl font-extrabold text-white">${dangTaiDuLieuQuanTri ? "—" : donDaHuy}</strong><small class="text-[13.2px] text-gray-400">Hóa đơn</small></article>
      <article class="col-span-2 rounded-xl border border-[#213831] bg-[#14201c] p-4 sm:col-span-1"><span class="text-[13.2px] text-gray-400">Tổng hóa đơn</span><strong class="mt-2 block text-3xl font-extrabold text-white">${dangTaiDuLieuQuanTri ? "—" : duLieuQuanTri.donHang.length}</strong><small class="text-[13.2px] text-gray-400">Trong hệ thống</small></article>
    </section>
    <section class="overflow-hidden rounded-xl border border-[#213831] bg-[#14201c]"><div class="border-b border-[#1f332c] p-5"><h2 class="text-base font-bold text-white">Quản lý đơn hàng &amp; Hóa đơn</h2><p class="mt-1 text-xs text-gray-400">Tra cứu hóa đơn đã được hệ thống ghi nhận.</p></div>
      <div class="grid items-end gap-3 border-b border-[#1f332c] bg-[#101915] p-4 sm:grid-cols-[minmax(220px,1fr)_minmax(180px,.4fr)]"><label class="relative block"><span class="sr-only">Tìm hóa đơn</span><span class="material-symbols-outlined pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-base text-gray-500" aria-hidden="true">search</span><input id="timHoaDonQuanTri" class="h-10 w-full rounded-lg border border-[#30453b] bg-[#0f1915] px-3 pl-9 text-xs text-gray-200 placeholder-gray-500 focus:border-emerald-500 focus:outline-none focus:ring-1 focus:ring-emerald-500" type="search" value="${thoatHTML(tuKhoaHoaDon)}" placeholder="Tìm mã hóa đơn, khách hàng..." aria-label="Tìm hóa đơn"></label><label class="block text-[12px] font-semibold text-gray-400">Trạng thái<select class="mt-1.5 h-10 w-full rounded-lg border border-[#30453b] bg-[#0f1915] px-3 text-xs text-gray-200 focus:border-emerald-500 focus:outline-none" id="locTrangThaiHoaDon"><option value="">Tất cả (${duLieuQuanTri.donHang.length})</option>${[...new Set(duLieuQuanTri.donHang.map((d) => d.trangThai).filter(Boolean))].map((trangThai) => `<option value="${thoatHTML(trangThai)}" ${locTrangThaiHoaDon === trangThai ? "selected" : ""}>${nhanTrangThaiDonHang(trangThai)} (${duLieuQuanTri.donHang.filter((d) => d.trangThai === trangThai).length})</option>`).join("")}</select></label></div>
      ${
        loiTaiDuLieuQuanTri
          ? `<p role="alert">Không thể tải hóa đơn từ MySQL. Kiểm tra API quản trị và cấu hình database.</p>`
          : dangTaiDuLieuQuanTri
            ? `<div class="st-empty">${taoIcon("loader-circle")}<strong>Đang tải hóa đơn</strong></div>`
            : veBangDonHang(duLieuQuanTri.donHang, {
                capNhat: coQuyenUI("don_hang.cap_nhat"),
                xacNhanThanhToan: coQuyenUI("thanh_toan.xac_nhan"),
                hoanTien: coQuyenUI("thanh_toan.hoan_tien"),
              })
      }
      <div id="phanTrangHoaDonQuanTri"></div>
    </section>`;
  if (tabQuanTri === "nguoi-dung")
    noiDungTab = `<section class="grid grid-cols-2 gap-3 sm:grid-cols-4">
      <article class="rounded-xl border border-[#213831] bg-[#14201c] p-4"><span class="text-[13.2px] text-gray-400">Tổng tài khoản</span><strong class="mt-2 block text-3xl font-extrabold text-white">${dangTaiDuLieuQuanTri ? "—" : duLieuQuanTri.taiKhoan.length}</strong></article>
      <article class="rounded-xl border border-[#213831] bg-[#14201c] p-4"><span class="text-[13.2px] text-gray-400">Quản trị viên</span><strong class="mt-2 block text-3xl font-extrabold text-white">${dangTaiDuLieuQuanTri ? "—" : taiKhoanTheoVaiTro("admin")}</strong></article>
      <article class="rounded-xl border border-[#213831] bg-[#14201c] p-4"><span class="text-[13.2px] text-gray-400">Nhân viên</span><strong class="mt-2 block text-3xl font-extrabold text-white">${dangTaiDuLieuQuanTri ? "—" : taiKhoanTheoVaiTro("nhan_vien")}</strong></article>
      <article class="rounded-xl border border-[#213831] bg-[#14201c] p-4"><span class="text-[13.2px] text-gray-400">Khách hàng</span><strong class="mt-2 block text-3xl font-extrabold text-white">${dangTaiDuLieuQuanTri ? "—" : taiKhoanTheoVaiTro("khach_hang")}</strong></article>
    </section>
    <section class="overflow-hidden rounded-xl border border-[#213831] bg-[#14201c]"><div class="border-b border-[#1f332c] p-5"><h2 class="text-base font-bold text-white">Tài khoản &amp; Phân quyền</h2><p class="mt-1 text-xs text-gray-400">Chỉ quản trị viên được tạo tài khoản, đổi vai trò và khóa/mở khóa. Không thể tự khóa hoặc tự đổi vai trò của chính mình.</p><form id="formTaoNhanVien" class="mt-4 grid gap-2 sm:grid-cols-[1fr_1fr_1fr_auto]"><input name="tenTaiKhoan" required minlength="3" maxlength="32" autocomplete="off" placeholder="Tên đăng nhập nhân viên" class="rounded-lg border border-[#30453b] bg-[#0f1915] px-3 py-2 text-xs text-gray-200 placeholder-gray-500"><input name="email" type="email" autocomplete="off" placeholder="Email (không bắt buộc)" class="rounded-lg border border-[#30453b] bg-[#0f1915] px-3 py-2 text-xs text-gray-200 placeholder-gray-500"><input name="matKhau" type="password" required minlength="12" autocomplete="new-password" placeholder="Mật khẩu (≥ 12 ký tự)" class="rounded-lg border border-[#30453b] bg-[#0f1915] px-3 py-2 text-xs text-gray-200 placeholder-gray-500"><button class="rounded-lg bg-emerald-700 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-600" type="submit">Tạo nhân viên</button></form></div>
      <div class="grid gap-3 border-b border-[#1f332c] bg-[#101915] p-4 sm:grid-cols-[minmax(220px,1fr)_minmax(170px,.4fr)]"><label class="relative block"><span class="sr-only">Tìm tài khoản</span><span class="material-symbols-outlined pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3 text-base text-gray-500">search</span><input id="timTaiKhoanQuanTri" class="w-full rounded-lg border border-[#30453b] bg-[#0f1915] px-3 py-2 pl-9 text-xs text-gray-200 placeholder-gray-500 focus:border-emerald-500 focus:outline-none focus:ring-1 focus:ring-emerald-500" type="search" value="${thoatHTML(tuKhoaTaiKhoan)}" placeholder="Tìm mã hoặc tên tài khoản..." aria-label="Tìm tài khoản"></label><label class="text-[12px] font-semibold text-gray-400">Vai trò<select class="mt-1.5 w-full rounded-lg border border-[#30453b] bg-[#0f1915] px-3 py-2 text-xs text-gray-200 focus:border-emerald-500 focus:outline-none" id="locVaiTroTaiKhoan"><option value="">Tất cả vai trò</option><option value="admin" ${locVaiTroTaiKhoan === "admin" ? "selected" : ""}>Quản trị viên</option><option value="nhan_vien" ${locVaiTroTaiKhoan === "nhan_vien" ? "selected" : ""}>Nhân viên</option><option value="khach_hang" ${locVaiTroTaiKhoan === "khach_hang" ? "selected" : ""}>Khách hàng</option></select></label></div>
      ${loiTaiDuLieuQuanTri ? `<p role="alert">Không thể tải tài khoản từ MySQL. Kiểm tra API quản trị và cấu hình database.</p>` : veBangNguoiDung()}
    </section>`;
  if (tabQuanTri === "nhat-ky") noiDungTab = veNhatKy();
  if (tabQuanTri === "benh-cay")
    noiDungTab = `<section class="overflow-hidden rounded-xl border border-[#213831] bg-[#14201c]"><div class="border-b border-[#1f332c] p-5"><h2 class="text-base font-bold text-white">Tìm kiếm bài viết</h2><p class="mt-1 text-xs text-gray-400">Tìm bài viết theo tên bệnh, cây trồng hoặc nội dung.</p></div><div class="p-4"><label class="relative block"><span class="sr-only">Tìm kiếm bài viết</span>${materialIcon("search", "pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3 text-base text-gray-500")}<input id="timBaiVietBenh" class="w-full rounded-lg border border-[#30453b] bg-[#0f1915] px-3 py-2 pl-9 text-xs text-gray-200 placeholder-gray-500 focus:border-emerald-500 focus:outline-none focus:ring-1 focus:ring-emerald-500" type="search" value="${thoatHTML(tuKhoaBaiVietBenh)}" placeholder="Nhập tên bài viết, bệnh cây..." aria-label="Tìm kiếm bài viết"></label></div></section>
    <section class="overflow-hidden rounded-xl border border-[#213831] bg-[#14201c]"><div class="border-b border-[#1f332c] p-5"><h2 class="text-base font-bold text-white">Bài viết bệnh cây</h2><p class="mt-1 text-xs text-gray-400">Danh sách bài viết sẽ hiển thị tại đây.</p></div><div class="p-5">${veBangBenh()}</div></section>`;
  oNoiDung.innerHTML = `<div class="st-admin-root st-admin-page mx-auto flex w-full max-w-7xl flex-col gap-6 px-4 py-6 sm:px-6 lg:px-8">
    <div class="flex flex-col justify-between gap-4 border-b border-[#1d2f29] pb-5 md:flex-row md:items-end"><div><nav class="mb-2 flex items-center gap-2 text-xs font-medium text-gray-400" aria-label="Đường dẫn"><a class="text-gray-400 no-underline hover:text-emerald-400" href="../index.html">Không gian cửa hàng</a><span>/</span><span class="text-emerald-400">Quản trị</span></nav><h1 class="flex flex-wrap items-center gap-3 text-2xl font-extrabold tracking-tight text-white sm:text-3xl">${thoatHTML(tieuDeTab)}<span class="rounded-full border border-emerald-800/80 bg-emerald-950/80 px-2.5 py-0.5 text-xs font-semibold uppercase tracking-wide text-emerald-400">${laAdmin ? "Admin Workspace" : "Staff Workspace"}</span></h1><p class="mt-1 text-xs text-gray-400 sm:text-sm">${thoatHTML(moTaTab)}</p></div><div class="flex flex-wrap gap-2">${tabQuanTri === "san-pham" && quyenSP.coThem ? `<button class="flex items-center gap-2 rounded-lg bg-gradient-to-r from-amber-400 to-amber-500 px-4 py-2 text-xs font-bold text-gray-950 shadow-md shadow-amber-500/20 transition-all hover:from-amber-500 hover:to-amber-600" id="nutThemSanPham" type="button">${materialIcon("add")}Thêm sản phẩm mới</button>` : tabQuanTri === "nha-cung-cap" && quyenNCC.coThem ? `<button class="flex items-center gap-2 rounded-lg bg-gradient-to-r from-amber-400 to-amber-500 px-4 py-2 text-xs font-bold text-gray-950 shadow-md shadow-amber-500/20 transition-all hover:from-amber-500 hover:to-amber-600" id="nutThemNhaCungCap" type="button">${materialIcon("add")}Thêm nhà cung cấp</button>` : `<a href="../index.html" class="flex items-center gap-2 rounded-lg border border-[#223932] bg-[#162420] px-3.5 py-2 text-xs font-semibold text-gray-200 no-underline hover:bg-[#1e332d]">${materialIcon("storefront")} Về cửa hàng</a>`}</div></div>
    <nav class="st-admin-tabs flex min-w-0 flex-wrap justify-center gap-x-6 border-b border-[#1d2f29]" role="tablist" aria-label="Các khu vực quản trị">${cacTab.map(tabButton).join("")}</nav>
    <section class="flex flex-col gap-6">${noiDungTab}</section>
  </div>`;
  document
    .querySelectorAll("header [data-tab-quan-tri], #noi-dung .st-admin-tab")
    .forEach((nut) => {
      const dangChon = nut.dataset.tabQuanTri === tabQuanTri;
      nut.setAttribute("aria-current", dangChon ? "page" : "false");
      if (nut.classList.contains("st-admin-tab")) {
        nut.classList.toggle("dang-chon", dangChon);
        nut.setAttribute("aria-selected", dangChon ? "true" : "false");
      } else {
        nut.classList.toggle("bg-emerald-900/40", dangChon);
        nut.classList.toggle("text-emerald-300", dangChon);
        nut.classList.toggle("font-semibold", dangChon);
        nut.classList.toggle("text-gray-300", !dangChon);
      }
    });
  if (oHopSanPham && maSanPhamDangSua !== null) {
    document.getElementById("noiDungHopSanPham").innerHTML = veFormSanPham();
    if (!oHopSanPham.open) oHopSanPham.showModal();
  }
  if (oHopNhaCungCap && maNhaCungCapDangSua !== null) {
    document.getElementById("noiDungHopNhaCungCap").innerHTML =
      veFormNhaCungCap();
    if (!oHopNhaCungCap.open) oHopNhaCungCap.showModal();
  }
  apDungBoLocQuanTri();
  apDungBoLocBaiVietBenh();
  veIcon();
}

function veBoLocKho() {
  const danhMuc = [
    ...new Set(
      duLieuLuu.sanPham.map((sanPham) => sanPham.DanhMuc).filter(Boolean),
    ),
  ].sort((a, b) => a.localeCompare(b, "vi"));
  const nhanInput =
    "w-full rounded-lg border border-[#30453b] bg-[#0f1915] px-3 py-2 text-xs text-gray-200 placeholder-gray-500 focus:border-emerald-500 focus:outline-none focus:ring-1 focus:ring-emerald-500";
  const nhanSelect =
    "w-full rounded-lg border border-[#30453b] bg-[#0f1915] px-3 py-2 text-xs text-gray-200 focus:border-emerald-500 focus:outline-none focus:ring-1 focus:ring-emerald-500";
  return `<div class="grid gap-3 border-b border-[#1f332c] bg-[#101915] p-4 md:grid-cols-2 xl:grid-cols-[minmax(220px,1.4fr)_repeat(3,minmax(135px,.7fr))_auto]">
    <label class="relative block"><span class="sr-only">Tìm trong kho</span><span class="material-symbols-outlined pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3 text-base text-gray-500">search</span><input id="timKhoQuanTri" class="${nhanInput} pl-9" type="search" value="${thoatHTML(tuKhoaKho)}" placeholder="Lọc tên, SKU, nhà cung cấp..." aria-label="Tìm trong kho"></label>
    <label class="text-[12px] font-semibold text-gray-400">Danh mục<select class="${nhanSelect} mt-1.5" id="locDanhMucKho"><option value="">Tất cả danh mục</option>${danhMuc.map((ten) => `<option value="${thoatHTML(ten)}" ${locDanhMucKho === ten ? "selected" : ""}>${thoatHTML(ten)}</option>`).join("")}</select></label>
    <label class="text-[12px] font-semibold text-gray-400">Tồn kho<select class="${nhanSelect} mt-1.5" id="locTonKho"><option value="">Tất cả trạng thái</option><option value="het-hang" ${locTonKho === "het-hang" ? "selected" : ""}>Hết hàng</option><option value="ton-thap" ${locTonKho === "ton-thap" ? "selected" : ""}>Tồn thấp (1–5)</option><option value="con-hang" ${locTonKho === "con-hang" ? "selected" : ""}>Còn hàng (&gt; 5)</option></select></label>
    <label class="text-[12px] font-semibold text-gray-400">Sắp xếp<select class="${nhanSelect} mt-1.5" id="sapXepKho"><option value="mac-dinh" ${sapXepKho === "mac-dinh" ? "selected" : ""}>Mặc định</option><option value="ton-cao" ${sapXepKho === "ton-cao" ? "selected" : ""}>Tồn kho nhiều nhất</option><option value="ton-thap" ${sapXepKho === "ton-thap" ? "selected" : ""}>Tồn kho ít nhất</option><option value="gia-cao" ${sapXepKho === "gia-cao" ? "selected" : ""}>Giá bán cao nhất</option><option value="ten-a-z" ${sapXepKho === "ten-a-z" ? "selected" : ""}>Tên A–Z</option></select></label>
    <button class="flex min-h-9 items-center justify-center gap-2 rounded-lg border border-[#30453b] bg-[#162420] px-3 text-xs font-semibold text-gray-200 transition-colors hover:border-emerald-700 hover:text-emerald-300" type="button" data-lam-moi-san-pham aria-label="Tải lại dữ liệu sản phẩm"><span class="material-symbols-outlined text-base">refresh</span>Tải lại</button>
    <span class="text-[13.2px] text-gray-500 md:col-span-2 xl:col-span-full" id="ketQuaLocKho"></span>
  </div>`;
}

function chuanHoaTimQuanTri(giaTri) {
  return String(giaTri ?? "")
    .toLocaleLowerCase("vi")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d");
}

function apDungBoLocQuanTri() {
  const cacBang = [
    {
      selector: ".st-inventory-row",
      ketQua: "ketQuaLocKho",
      tuKhoa: tuKhoaKho,
      danhMuc: locDanhMucKho,
      tonKho: locTonKho,
      sapXep: sapXepKho,
    },
    {
      selector: ".st-order-row",
      ketQua: "ketQuaLocHoaDon",
      tuKhoa: tuKhoaHoaDon,
      trangThai: locTrangThaiHoaDon,
    },
    {
      selector: ".st-account-row-item",
      ketQua: "ketQuaLocTaiKhoan",
      tuKhoa: tuKhoaTaiKhoan,
      vaiTro: locVaiTroTaiKhoan,
    },
    {
      selector: ".st-supplier-row",
      ketQua: "ketQuaLocNhaCungCap",
      tuKhoa: tuKhoaNhaCungCap,
    },
  ];
  cacBang.forEach((cauHinh) => {
    const cacHang = [...document.querySelectorAll(cauHinh.selector)];
    if (!cacHang.length) return;
    const cacHangKhop = [];
    cacHang.forEach((hang) => {
      const khopTuKhoa =
        !cauHinh.tuKhoa ||
        chuanHoaTimQuanTri(hang.dataset.search).includes(
          chuanHoaTimQuanTri(cauHinh.tuKhoa),
        );
      const khopDanhMuc =
        !cauHinh.danhMuc ||
        chuanHoaTimQuanTri(hang.dataset.category) ===
          chuanHoaTimQuanTri(cauHinh.danhMuc);
      const khopTonKho =
        !cauHinh.tonKho || hang.dataset.stockStatus === cauHinh.tonKho;
      const khopTrangThai =
        !cauHinh.trangThai ||
        chuanHoaTimQuanTri(hang.dataset.status) ===
          chuanHoaTimQuanTri(cauHinh.trangThai);
      const khopVaiTro =
        !cauHinh.vaiTro || hang.dataset.role === cauHinh.vaiTro;
      const khop =
        khopTuKhoa && khopDanhMuc && khopTonKho && khopTrangThai && khopVaiTro;
      hang.hidden = !khop;
      if (khop) cacHangKhop.push(hang);
    });
    const dangHien = cacHangKhop.length;
    if (cauHinh.selector === ".st-order-row") {
      const khungPhanTrang = document.getElementById("phanTrangHoaDonQuanTri");
      if (khungPhanTrang) {
        const tongTrang = Math.max(
          1,
          Math.ceil(cacHangKhop.length / soDonHangMoiTrang),
        );
        if (trangHoaDonQuanTri > tongTrang) trangHoaDonQuanTri = tongTrang;
        if (trangHoaDonQuanTri < 1) trangHoaDonQuanTri = 1;
        const batDau = (trangHoaDonQuanTri - 1) * soDonHangMoiTrang;
        const ketThuc = batDau + soDonHangMoiTrang;
        cacHangKhop.forEach((hang, viTri) => {
          hang.hidden = viTri < batDau || viTri >= ketThuc;
        });
        khungPhanTrang.innerHTML = cacHangKhop.length
          ? veThanhPhanTrangDon(
              trangHoaDonQuanTri,
              tongTrang,
              cacHangKhop.length,
              batDau + 1,
              Math.min(ketThuc, cacHangKhop.length),
              "data-trang-hoa-don-quan-tri",
            )
          : `<div class="border-t border-[#1f332c] bg-[#101915] px-4 py-3 text-xs text-gray-500">Không tìm thấy đơn hàng phù hợp.</div>`;
      }
    }
    if (cauHinh.sapXep) {
      const tbody = cacHang[0].parentElement;
      const heSo =
        cauHinh.sapXep === "ton-thap" || cauHinh.sapXep === "gia-cao" ? -1 : 1;
      const sapXep = [...cacHang].sort((a, b) => {
        if (cauHinh.sapXep === "ton-cao" || cauHinh.sapXep === "ton-thap")
          return (Number(a.dataset.stock) - Number(b.dataset.stock)) * heSo;
        if (cauHinh.sapXep === "gia-cao")
          return (Number(a.dataset.price) - Number(b.dataset.price)) * -1;
        if (cauHinh.sapXep === "ten-a-z")
          return a.dataset.name.localeCompare(b.dataset.name, "vi");
        return (
          Number(a.dataset.originalIndex) - Number(b.dataset.originalIndex)
        );
      });
      sapXep.forEach((hang) => tbody.append(hang));
    }
    const nhanKetQua = document.getElementById(cauHinh.ketQua);
    if (nhanKetQua)
      nhanKetQua.textContent = `Hiển thị ${dangHien}/${cacHang.length} mục`;
  });
}

function veFormSanPham() {
  const sanPham = duLieuLuu.sanPham.find(
    (mon) => String(mon.MaSP) === maSanPhamDangSua,
  );
  const dangSua = sanPham !== undefined;
  const maMacDinh = dangSua
    ? sanPham.MaSP
    : maSanPhamGoiY || tinhMaSanPhamGoiYCucBo();
  const inputStyle =
    "mt-1 w-full rounded-lg border border-[#33483e] bg-[#101915] px-3 py-2.5 text-sm text-gray-100 placeholder-gray-500 focus:border-emerald-500 focus:outline-none focus:ring-1 focus:ring-emerald-500";
  const danhSachNCC = duLieuQuanTri.nhaCungCap.length
    ? duLieuQuanTri.nhaCungCap.map((ncc) => ncc.TenNCC).filter(Boolean)
    : [
        ...new Set(duLieuLuu.sanPham.map((sp) => sp.TenNCC).filter(Boolean)),
      ].sort((a, b) => a.localeCompare(b, "vi"));
  const tenNCCHienTai = sanPham?.TenNCC || "";
  if (tenNCCHienTai && !danhSachNCC.includes(tenNCCHienTai)) {
    danhSachNCC.unshift(tenNCCHienTai);
  }
  const oChonNCC = danhSachNCC.length
    ? `<select class="${inputStyle}" id="nhaCungCap" name="TenNCC" required>
        <option value="">-- Chọn nhà cung cấp --</option>
        ${danhSachNCC
          .map(
            (ten) =>
              `<option value="${thoatHTML(ten)}" ${ten === tenNCCHienTai ? "selected" : ""}>${thoatHTML(ten)}</option>`,
          )
          .join("")}
      </select>`
    : `<input class="${inputStyle}" id="nhaCungCap" name="TenNCC" required maxlength="255" value="${thoatHTML(tenNCCHienTai)}" placeholder="Tên nhà cung cấp trong CSDL">`;
  const anhHienTai = urlAnhSanPhamXemTruoc
    ? urlAnhSanPhamXemTruoc
    : sanPham?.anh
      ? `${sanPham.anh}${phienBanAnhSanPham ? `?v=${phienBanAnhSanPham}` : ""}`
      : "";
  return `<div class="border-b border-[#1f332c] px-5 py-4"><div class="flex items-start justify-between gap-4"><div><span class="text-[12px] font-bold uppercase tracking-[.15em] text-emerald-400">${dangSua ? "CHỈNH SỬA THÔNG TIN" : "KHO HÀNG · TẠO MẶT HÀNG"}</span><h2 class="mt-1 text-xl font-bold text-white">${dangSua ? "Cập nhật sản phẩm" : "Thêm sản phẩm mới"}</h2><p class="mt-1 text-xs text-gray-400">Thông tin sẽ được lưu vào danh mục sản phẩm.</p></div><button class="grid h-9 w-9 place-items-center rounded-lg border border-[#30453b] text-gray-300 hover:bg-[#1e332d]" type="button" data-dong-san-pham aria-label="Đóng biểu mẫu"><span class="material-symbols-outlined">close</span></button></div></div><form id="formSanPham" class="grid gap-4 p-5 sm:grid-cols-2">
    <label class="text-xs font-semibold text-gray-300" for="maSanPham">Mã sản phẩm<input class="${inputStyle}" id="maSanPham" name="MaSP" required maxlength="6" pattern="[A-Za-z0-9_-]{1,6}" title="1–6 ký tự gồm chữ không dấu, số, gạch dưới hoặc gạch ngang (VD: SP033)" value="${thoatHTML(maMacDinh)}" ${dangSua ? "readonly" : ""} placeholder="VD: SP033">${dangSua ? "" : '<small class="mt-1 block text-[11px] font-normal text-emerald-400/90">Mã gợi ý tự động (có thể chỉnh sửa)</small>'}</label>
    <label class="text-xs font-semibold text-gray-300" for="tenSanPham">Tên sản phẩm<input class="${inputStyle}" id="tenSanPham" name="TenSP" required maxlength="200" value="${thoatHTML(sanPham?.TenSP || "")}" placeholder="Tên sản phẩm"></label>
    <label class="text-xs font-semibold text-gray-300" for="nhaCungCap">Nhà cung cấp${oChonNCC}</label>
    <label class="text-xs font-semibold text-gray-300" for="donViTinh">Đơn vị tính<input class="${inputStyle}" id="donViTinh" name="DviTinh" required maxlength="20" value="${thoatHTML(sanPham?.DviTinh || "")}" placeholder="Chai, kg, gói..."></label>
    <label class="text-xs font-semibold text-gray-300" for="giaSanPham">Giá bán (VND)<input class="${inputStyle}" id="giaSanPham" name="Giaban" type="number" min="0" max="999999999999" step="1" required value="${sanPham?.Giaban ?? ""}"></label>
    <label class="text-xs font-semibold text-gray-300" for="tonKhoSanPham">Số lượng tồn<input class="${inputStyle}" id="tonKhoSanPham" name="Soluong" type="number" min="0" max="2147483647" step="1" required value="${sanPham?.Soluong ?? ""}"></label>
    <div class="rounded-lg border border-[#2a3f36] bg-[#0f1915] p-3 sm:col-span-2">
      <span class="block text-xs font-semibold text-gray-300">Hình ảnh sản phẩm (không bắt buộc)</span>
      <div class="mt-2 flex flex-wrap items-center gap-3">
        <div id="xemTruocAnhSanPham" class="grid h-16 w-16 shrink-0 place-items-center overflow-hidden rounded-lg border border-[#30453b] bg-[#14201c] text-emerald-400">
          ${anhHienTai ? `<img src="${thoatHTML(anhHienTai)}" alt="Xem trước ảnh sản phẩm" class="h-full w-full object-cover">` : '<span class="material-symbols-outlined text-2xl">image</span>'}
        </div>
        <div class="min-w-0 flex-1 space-y-1.5">
          <div class="flex flex-wrap items-center gap-2">
            <label for="tepAnhSanPham" class="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-emerald-700/60 bg-emerald-950/50 px-3 py-1.5 text-xs font-semibold text-emerald-300 hover:bg-emerald-900/50"><span class="material-symbols-outlined text-base">upload</span>${anhHienTai ? "Chọn ảnh khác" : "Tải ảnh lên"}</label>
            <input id="tepAnhSanPham" type="file" accept="image/jpeg,image/png,image/webp,image/gif" class="sr-only">
            ${tepAnhSanPhamDaChon ? '<button type="button" id="nutXoaAnhSanPhamTam" class="rounded-lg border border-[#30453b] px-2.5 py-1.5 text-xs text-gray-300 hover:border-red-700 hover:text-red-300">Bỏ chọn</button>' : ""}
          </div>
          <p id="tenTepAnhSanPham" class="truncate text-[11.5px] text-gray-400">${tepAnhSanPhamDaChon ? thoatHTML(tepAnhSanPhamDaChon.name) : "Hỗ trợ JPG, PNG, WEBP, GIF — tối đa 5 MB."}</p>
        </div>
      </div>
    </div>
    <div class="flex justify-end gap-2 border-t border-[#1f332c] pt-4 sm:col-span-2"><button class="rounded-lg border border-[#30453b] bg-[#162420] px-4 py-2.5 text-xs font-semibold text-gray-200 hover:bg-[#1e332d]" type="button" id="nutHuySanPham">Hủy</button><button class="flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2.5 text-xs font-bold text-white hover:bg-emerald-500" type="submit"><span class="material-symbols-outlined text-base">save</span>${dangSua ? "Lưu thay đổi" : "Tạo sản phẩm"}</button></div>
  </form>`;
}

function veFormNhaCungCap() {
  const ncc = duLieuQuanTri.nhaCungCap.find(
    (item) => String(item.MaNCC) === maNhaCungCapDangSua,
  );
  const dangSua = ncc !== undefined;
  const maMacDinh = dangSua
    ? ncc.MaNCC
    : maNhaCungCapGoiY || tinhMaNhaCungCapGoiYCucBo();
  const inputStyle =
    "mt-1 w-full rounded-lg border border-[#33483e] bg-[#101915] px-3 py-2.5 text-sm text-gray-100 placeholder-gray-500 focus:border-emerald-500 focus:outline-none focus:ring-1 focus:ring-emerald-500";
  return `<div class="border-b border-[#1f332c] px-5 py-4"><div class="flex items-start justify-between gap-4"><div><span class="text-[12px] font-bold uppercase tracking-[.15em] text-emerald-400">${dangSua ? "CHỈNH SỬA NHÀ CUNG CẤP" : "NHÀ CUNG CẤP · THÊM MỚI"}</span><h2 class="mt-1 text-xl font-bold text-white">${dangSua ? "Cập nhật nhà cung cấp" : "Thêm nhà cung cấp mới"}</h2><p class="mt-1 text-xs text-gray-400">Thông tin sẽ hiển thị ngay trong danh sách chọn nhà cung cấp khi thêm/sửa sản phẩm.</p></div><button class="grid h-9 w-9 place-items-center rounded-lg border border-[#30453b] text-gray-300 hover:bg-[#1e332d]" type="button" data-dong-nha-cung-cap aria-label="Đóng biểu mẫu"><span class="material-symbols-outlined">close</span></button></div></div><form id="formNhaCungCap" class="grid gap-4 p-5 sm:grid-cols-2">
    <label class="text-xs font-semibold text-gray-300" for="maNhaCungCap">Mã nhà cung cấp<input class="${inputStyle}" id="maNhaCungCap" name="MaNCC" required maxlength="6" pattern="[A-Za-z0-9_-]{1,6}" title="1–6 ký tự gồm chữ không dấu, số, gạch dưới hoặc gạch ngang (VD: NCC31)" value="${thoatHTML(maMacDinh)}" ${dangSua ? "readonly" : ""} placeholder="VD: NCC31">${dangSua ? "" : '<small class="mt-1 block text-[11px] font-normal text-emerald-400/90">Mã gợi ý tự động (có thể chỉnh sửa)</small>'}</label>
    <label class="text-xs font-semibold text-gray-300" for="sdtNhaCungCap">Số điện thoại<input class="${inputStyle}" id="sdtNhaCungCap" name="SDT" type="tel" pattern="[0-9]{8,15}" maxlength="15" value="${thoatHTML(ncc?.SDT || "")}" placeholder="VD: 0901234567"></label>
    <label class="text-xs font-semibold text-gray-300 sm:col-span-2" for="tenNhaCungCap">Tên nhà cung cấp<input class="${inputStyle}" id="tenNhaCungCap" name="TenNCC" required maxlength="255" value="${thoatHTML(ncc?.TenNCC || "")}" placeholder="Tên công ty / cửa hàng cung cấp"></label>
    <label class="text-xs font-semibold text-gray-300 sm:col-span-2" for="diaChiNhaCungCap">Địa chỉ<input class="${inputStyle}" id="diaChiNhaCungCap" name="Diachi" maxlength="255" value="${thoatHTML(ncc?.Diachi || "")}" placeholder="Số nhà, đường, phường/xã, tỉnh/thành phố"></label>
    <div class="flex justify-end gap-2 border-t border-[#1f332c] pt-4 sm:col-span-2"><button class="rounded-lg border border-[#30453b] bg-[#162420] px-4 py-2.5 text-xs font-semibold text-gray-200 hover:bg-[#1e332d]" type="button" id="nutHuyNhaCungCap">Hủy</button><button class="flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2.5 text-xs font-bold text-white hover:bg-emerald-500" type="submit"><span class="material-symbols-outlined text-base">save</span>${dangSua ? "Lưu thay đổi" : "Thêm nhà cung cấp"}</button></div>
  </form>`;
}

function veBangNhaCungCap(quyen = {}) {
  if (dangTaiNhaCungCapQuanTri && !daTaiNhaCungCapQuanTri) {
    return `<div class="p-10 text-center text-sm text-gray-400">${taoIcon("loader-circle")}<strong class="mt-2 block text-gray-200">Đang tải nhà cung cấp</strong>Đang đọc danh sách từ hệ thống.</div>`;
  }
  if (!duLieuQuanTri.nhaCungCap.length) {
    return `<div class="p-10 text-center text-sm text-gray-400"><strong class="block text-white">Chưa có nhà cung cấp</strong><span class="mt-1 block">Thêm nhà cung cấp đầu tiên để gắn vào sản phẩm.</span></div>`;
  }
  const choPhepSua = Boolean(quyen.coSua);
  return `<div class="overflow-x-auto"><table class="w-full min-w-[780px] border-collapse text-left text-xs text-gray-300"><thead class="border-b border-[#1f332c] bg-[#0f1915] text-[12px] uppercase tracking-wider text-gray-400"><tr><th class="px-4 py-3 font-semibold">Mã NCC</th><th class="px-4 py-3 font-semibold">Tên nhà cung cấp</th><th class="px-4 py-3 font-semibold">Địa chỉ</th><th class="px-4 py-3 font-semibold">SĐT</th><th class="px-4 py-3 text-center font-semibold">Sản phẩm</th>${choPhepSua ? '<th class="px-4 py-3 text-right font-semibold">Thao tác</th>' : ""}</tr></thead><tbody class="divide-y divide-[#1b2b25]">${duLieuQuanTri.nhaCungCap
    .map((ncc) => {
      const timKiem = `${ncc.MaNCC || ""} ${ncc.TenNCC || ""} ${ncc.Diachi || ""} ${ncc.SDT || ""}`;
      return `<tr class="st-supplier-row transition-colors hover:bg-[#182622]" data-search="${thoatHTML(timKiem)}"><td class="whitespace-nowrap px-4 py-3 font-mono font-bold text-emerald-400">${thoatHTML(ncc.MaNCC)}</td><td class="min-w-[180px] whitespace-normal px-4 py-3 font-semibold leading-5 text-white">${thoatHTML(ncc.TenNCC)}</td><td class="min-w-[240px] max-w-sm whitespace-normal break-words px-4 py-3 leading-5 text-gray-400">${thoatHTML(ncc.Diachi || "—")}</td><td class="whitespace-nowrap px-4 py-3 font-mono text-gray-300">${thoatHTML(ncc.SDT || "—")}</td><td class="whitespace-nowrap px-4 py-3 text-center"><span class="inline-flex rounded-full border border-emerald-800/70 bg-emerald-950/50 px-2.5 py-0.5 text-[12px] font-semibold text-emerald-300">${Number(ncc.SoSanPham || 0)}</span></td>${choPhepSua ? `<td class="whitespace-nowrap px-4 py-3 text-right"><button class="rounded-md border border-[#30453b] px-2.5 py-1.5 text-[13.2px] font-semibold text-gray-200 hover:border-emerald-700 hover:text-emerald-300" data-sua-nha-cung-cap="${thoatHTML(ncc.MaNCC)}">Sửa</button></td>` : ""}</tr>`;
    })
    .join("")}</tbody></table></div>`;
}

function veBangSanPham(choPhepSua = false, quyen = {}) {
  if (dangTaiSanPham)
    return `<div class="p-10 text-center text-sm text-gray-400">${taoIcon("loader-circle")}<strong class="mt-2 block text-gray-200">Đang tải sản phẩm</strong>Đang đọc danh sách từ hệ thống.</div>`;
  if (loiTaiSanPham)
    return `<div class="p-10 text-center text-sm text-red-300" role="alert"><strong class="block text-white">Không thể tải sản phẩm</strong><span class="mt-1 block">Kiểm tra kết nối database rồi thử lại.</span><button class="mt-4 rounded-lg border border-[#30453b] px-3 py-2 text-xs text-gray-200 hover:text-emerald-300" data-lam-moi-san-pham type="button">Tải lại dữ liệu</button></div>`;
  if (!duLieuLuu.sanPham.length)
    return `<div class="p-10 text-center text-sm text-gray-400"><strong class="block text-white">Chưa có sản phẩm</strong><span class="mt-1 block">${choPhepSua ? "Thêm mặt hàng đầu tiên để bắt đầu quản lý kho." : "Danh mục sản phẩm chưa có dữ liệu."}</span></div>`;

  return `<div class="overflow-x-auto"><table class="w-full min-w-[860px] border-collapse text-left text-xs text-gray-300"><thead class="border-b border-[#1f332c] bg-[#0f1915] text-[12px] uppercase tracking-wider text-gray-400"><tr><th class="px-4 py-3 font-semibold">Ảnh</th><th class="px-4 py-3 font-semibold">Sản phẩm &amp; mã SKU</th><th class="px-4 py-3 font-semibold">Danh mục</th><th class="px-4 py-3 font-semibold">Nhà cung cấp</th><th class="px-4 py-3 text-right font-semibold">Tồn kho</th><th class="px-4 py-3 text-right font-semibold">Giá bán</th><th class="px-4 py-3 text-center font-semibold">Trạng thái</th>${choPhepSua ? '<th class="px-4 py-3 text-right font-semibold">Thao tác</th>' : ""}</tr></thead><tbody class="divide-y divide-[#1b2b25]">${duLieuLuu.sanPham
    .map((sanPham, viTri) => {
      const soLuong = Number(sanPham.Soluong);
      const trangThaiTon =
        soLuong <= 0 ? "het-hang" : soLuong <= 5 ? "ton-thap" : "con-hang";
      const nhanTon =
        trangThaiTon === "het-hang"
          ? "Hết hàng"
          : trangThaiTon === "ton-thap"
            ? "Tồn thấp"
            : "Còn hàng";
      const danhMuc = sanPham.DanhMuc || sanPham.NhomDanhMuc || "";
      const timKiem = `${sanPham.MaSP} ${sanPham.TenSP} ${sanPham.TenNCC} ${danhMuc} ${sanPham.DviTinh}`;
      const mauTrangThai =
        trangThaiTon === "het-hang"
          ? "border-red-800 bg-red-950/70 text-red-300"
          : trangThaiTon === "ton-thap"
            ? "border-amber-800 bg-amber-950/60 text-amber-300"
            : "border-emerald-800 bg-emerald-950/60 text-emerald-300";
      const anhUrl = sanPham.anh
        ? `${sanPham.anh}${phienBanAnhSanPham ? `?v=${phienBanAnhSanPham}` : ""}`
        : "";
      return `<tr class="st-inventory-row transition-colors hover:bg-[#182622]" data-search="${thoatHTML(timKiem)}" data-category="${thoatHTML(sanPham.DanhMuc || "")}" data-stock-status="${trangThaiTon}" data-stock="${soLuong}" data-price="${Number(sanPham.Giaban || 0)}" data-name="${thoatHTML(sanPham.TenSP)}" data-original-index="${viTri}"><td class="px-4 py-3">${anhUrl ? `<img class="h-10 w-10 rounded-lg object-cover" src="${thoatHTML(anhUrl)}" alt="" loading="lazy">` : `<span class="grid h-10 w-10 place-items-center rounded-lg border border-[#253d34] bg-[#192823] text-emerald-400">${taoIcon("package")}</span>`}</td><td class="px-4 py-3"><strong class="block font-semibold text-white">${thoatHTML(sanPham.TenSP)}</strong><small class="mt-1 block font-mono text-[12px] text-gray-500">${thoatHTML(sanPham.MaSP)} · ${thoatHTML(sanPham.DviTinh)}</small></td><td class="px-4 py-3">${thoatHTML(danhMuc || "Chưa phân loại")}</td><td class="px-4 py-3">${thoatHTML(sanPham.TenNCC)}</td><td class="px-4 py-3 text-right font-mono">${thoatHTML(sanPham.Soluong)} ${thoatHTML(sanPham.DviTinh)}</td><td class="px-4 py-3 text-right font-mono font-bold text-emerald-300">${dinhDangTien(sanPham.Giaban)}</td><td class="px-4 py-3 text-center"><span class="inline-flex rounded-full border px-2.5 py-1 text-[12px] font-semibold ${mauTrangThai}">${nhanTon}</span>${sanPham.DaAn ? '<span class="ml-1 inline-flex rounded-full border border-gray-600 bg-gray-800/60 px-2 py-1 text-[12px] font-semibold text-gray-300">Đã ẩn</span>' : ""}</td>${choPhepSua ? `<td class="px-4 py-3 text-right"><div class="inline-flex items-center gap-2">${quyen.coSua ? `<button class="rounded-md border border-[#30453b] px-2.5 py-1.5 text-[13.2px] font-semibold text-gray-200 hover:border-emerald-700 hover:text-emerald-300" data-sua-san-pham="${thoatHTML(sanPham.MaSP)}">Sửa</button>` : ""}${sanPham.DaAn ? (quyen.coKhoiPhuc ? `<button class="rounded-md border border-emerald-800 px-2.5 py-1.5 text-[13.2px] font-semibold text-emerald-300 hover:bg-emerald-950/40" data-khoi-phuc-san-pham="${thoatHTML(sanPham.MaSP)}">Khôi phục</button>` : "") : quyen.coAn ? `<button class="rounded-md border border-amber-800 px-2.5 py-1.5 text-[13.2px] font-semibold text-amber-300 hover:bg-amber-950/40" data-an-san-pham="${thoatHTML(sanPham.MaSP)}">Ẩn</button>` : ""}${quyen.coXoa ? `<button class="rounded-md p-1.5 text-red-300 hover:bg-red-950/40" data-xoa-san-pham="${thoatHTML(sanPham.MaSP)}" aria-label="Xóa ${thoatHTML(sanPham.TenSP)}">${taoIcon("trash-2")}</button>` : ""}</div></td>` : ""}</tr>`;
    })
    .join("")}</tbody></table></div>`;
}

function veBangDonHang(danhSach, quyen = {}) {
  // Mỗi thao tác bật/tắt theo đúng quyền của nó (khớp với kiểm tra ở máy chủ).
  const coCapNhat = Boolean(quyen.capNhat);
  const coXacNhanThanhToan = Boolean(quyen.xacNhanThanhToan);
  const coHoanTien = Boolean(quyen.hoanTien);
  const choPhepCapNhat = coCapNhat || coXacNhanThanhToan || coHoanTien;
  if (!danhSach.length) {
    return `<div class="p-10 text-center text-sm text-gray-400"><strong class="block text-white">Chưa có hóa đơn</strong><span class="mt-1 block">Đơn hàng sẽ hiển thị khi được tạo trong hệ thống.</span></div>`;
  }

  const chuyenTrangThai = {
    cho_xac_nhan: ["dang_xu_ly", "da_huy"],
    dang_xu_ly: ["dang_giao", "da_huy"],
    dang_giao: ["hoan_thanh", "giao_that_bai"],
    giao_that_bai: ["da_hoan_hang"],
    hoan_thanh: ["da_hoan_hang"],
  };
  return `<div class="overflow-x-auto"><table class="w-full min-w-[960px] border-collapse text-left text-xs text-gray-300"><thead class="border-b border-[#1f332c] bg-[#0f1915] text-[12px] uppercase tracking-wider text-gray-400"><tr><th class="px-4 py-3 font-semibold">Mã hóa đơn</th><th class="px-4 py-3 font-semibold">Khách hàng</th><th class="px-4 py-3 font-semibold">Thời gian</th><th class="px-4 py-3 font-semibold">Phương thức</th><th class="px-4 py-3 text-right font-semibold">Tổng tiền</th><th class="px-4 py-3 text-center font-semibold">Trạng thái</th>${choPhepCapNhat ? '<th class="w-[252px] px-4 py-3 text-left font-semibold">Thao tác</th>' : ""}</tr></thead><tbody class="divide-y divide-[#1b2b25]">${danhSach
    .map((don) => {
      const trangThai = don.trangThai || "";
      const mauTrangThai = ["da_huy", "da_hoan_hang", "giao_that_bai"].includes(
        trangThai,
      )
        ? "border-red-800 bg-red-950/70 text-red-300"
        : trangThai === "hoan_thanh"
          ? "border-emerald-800 bg-emerald-950/70 text-emerald-300"
          : "border-amber-800 bg-amber-950/60 text-amber-300";
      const cacTrangThaiTiepTheo = chuyenTrangThai[trangThai] || [];
      const thaoTacTrangThai = coCapNhat
        ? cacTrangThaiTiepTheo.length
          ? `<div class="flex items-center gap-2"><div class="relative inline-flex items-center"><select class="h-9 w-[162px] cursor-pointer appearance-none rounded-lg border border-[#30453b] bg-[#0f1915] pl-3 pr-8 text-xs font-medium text-gray-200 focus:border-emerald-500 focus:outline-none" data-chon-trang-thai="${thoatHTML(don.MaHD)}" aria-label="Trạng thái mới cho đơn ${thoatHTML(don.MaHD)}">${cacTrangThaiTiepTheo.map((ma) => `<option value="${ma}">${nhanTrangThaiDonHang(ma)}</option>`).join("")}</select><span class="material-symbols-outlined pointer-events-none absolute right-2 text-base text-gray-400" aria-hidden="true">expand_more</span></div><button type="button" class="inline-flex h-9 shrink-0 items-center justify-center rounded-lg bg-emerald-700 px-3.5 text-xs font-bold text-white transition-colors hover:bg-emerald-600" data-cap-nhat-trang-thai="${thoatHTML(don.MaHD)}">Lưu</button></div>`
          : `<span class="inline-flex h-9 items-center text-xs text-gray-500">Trạng thái cuối</span>`
        : "";
      const thaoTacThanhToan = choPhepCapNhat
        ? coHoanTien && don.trangThaiThanhToan === "cho_hoan_tien"
          ? `<button type="button" class="mt-2 block text-[12px] font-semibold text-amber-300 hover:text-amber-200" data-cap-nhat-thanh-toan="${thoatHTML(don.MaHD)}" data-trang-thai-thanh-toan="da_hoan_tien">Xác nhận đã hoàn tiền</button>`
          : coXacNhanThanhToan &&
              don.phuongThuc === "bank_transfer" &&
              don.trangThaiThanhToan === "cho_thanh_toan"
            ? `<button type="button" class="mt-2 block text-[12px] font-semibold text-emerald-300 hover:text-emerald-200" data-cap-nhat-thanh-toan="${thoatHTML(don.MaHD)}" data-trang-thai-thanh-toan="da_thanh_toan">Xác nhận đã nhận tiền</button>`
            : ""
        : "";
      return `<tr class="st-order-row transition-colors hover:bg-[#182622]" data-search="${thoatHTML(`${don.MaHD} ${don.khach} ${don.Ngaylap} ${don.phuongThuc}`)}" data-status="${thoatHTML(trangThai)}"><td class="px-4 py-3 align-middle font-mono font-bold text-emerald-400">${thoatHTML(don.MaHD)}</td><td class="px-4 py-3 align-middle font-semibold text-white">${thoatHTML(don.khach || "—")}</td><td class="whitespace-nowrap px-4 py-3 align-middle text-gray-400">${thoatHTML(dinhDangNgayGioGiay(don.NgayTao || don.Ngaylap))}</td><td class="px-4 py-3 align-middle">${nhanPhuongThucThanhToan(don.phuongThuc)}</td><td class="whitespace-nowrap px-4 py-3 text-right align-middle font-mono font-bold tabular-nums text-emerald-300">${dinhDangTien(don.tong || 0)}</td><td class="px-4 py-3 text-center align-middle"><span class="inline-flex rounded-full border px-2.5 py-1 text-[12px] font-semibold ${mauTrangThai}">${nhanTrangThaiDonHang(trangThai)}</span><span class="mt-1 block text-[12px] text-gray-400">${nhanTrangThaiThanhToan(don.trangThaiThanhToan)}</span></td>${choPhepCapNhat ? `<td class="px-4 py-3 align-middle">${thaoTacTrangThai}${thaoTacThanhToan}</td>` : ""}</tr>`;
    })
    .join("")}</tbody></table></div>`;
}

function veBangNguoiDung() {
  const tenVaiTro = {
    khach_hang: "Khách hàng",
    nhan_vien: "Nhân viên",
    admin: "Admin",
  };
  return duLieuQuanTri.taiKhoan.length
    ? `<div class="overflow-x-auto"><table class="w-full min-w-[760px] border-collapse text-left text-xs text-gray-300"><thead class="border-b border-[#1f332c] bg-[#0f1915] text-[12px] uppercase tracking-wider text-gray-400"><tr><th class="px-4 py-3 font-semibold">Mã tài khoản</th><th class="px-4 py-3 font-semibold">Tên tài khoản</th><th class="px-4 py-3 font-semibold">Vai trò</th><th class="px-4 py-3 font-semibold">Không nhận hàng</th><th class="px-4 py-3 font-semibold">Trạng thái</th><th class="px-4 py-3 text-right font-semibold">Thao tác</th></tr></thead><tbody class="divide-y divide-[#1b2b25]">${duLieuQuanTri.taiKhoan
        .map((taiKhoan) => {
          const role = taiKhoan.VaiTro || "";
          const hoatDong = taiKhoan.TrangThai !== false;
          const laToi = taiKhoan.MaTK === duLieuLuu.taiKhoan?.id;
          const soLanKhongNhan = Number(taiKhoan.SoLanKhongNhan || 0);
          const nguongKhoa = Number(taiKhoan.NguongKhoaBomHang || 5);
          const duDieuKienKhoa = Boolean(taiKhoan.DuDieuKienKhoa);
          const lyDoKhoa = taiKhoan.LyDoKhoa ? String(taiKhoan.LyDoKhoa) : "";
          const roleColor =
            role === "admin"
              ? "border-emerald-800 bg-emerald-950/70 text-emerald-300"
              : role === "nhan_vien"
                ? "border-amber-800 bg-amber-950/60 text-amber-300"
                : "border-[#35443c] bg-[#1a2520] text-gray-300";
          const cotKhongNhan =
            role !== "khach_hang"
              ? '<span class="text-[12px] text-gray-500">—</span>'
              : duDieuKienKhoa
                ? `<span class="inline-flex items-center gap-1 rounded-full border border-red-800 bg-red-950/60 px-2.5 py-1 text-[12px] font-semibold text-red-300">${soLanKhongNhan}/${nguongKhoa} · Đã đạt ngưỡng khóa</span>`
                : soLanKhongNhan > 0
                  ? `<span class="inline-flex items-center gap-1 rounded-full border border-amber-800 bg-amber-950/50 px-2.5 py-1 text-[12px] font-semibold text-amber-300">${soLanKhongNhan}/${nguongKhoa} lần${taiKhoan.LanCanhCao ? " · Cảnh cáo " + Number(taiKhoan.LanCanhCao) : ""}</span>`
                  : `<span class="text-[12px] text-gray-400">0/${nguongKhoa}</span>`;
          const cotTrangThai = hoatDong
            ? '<span class="rounded-full border border-emerald-800 bg-emerald-950/60 px-2.5 py-1 text-[12px] font-semibold text-emerald-300">Hoạt động</span>'
            : `<div class="flex flex-col items-start gap-1"><span class="rounded-full border border-red-800 bg-red-950/60 px-2.5 py-1 text-[12px] font-semibold text-red-300">Đã khóa</span>${lyDoKhoa ? `<span class="max-w-[220px] whitespace-normal break-words text-[11px] leading-4 text-red-200/80" title="${thoatHTML(lyDoKhoa)}">Lý do: ${thoatHTML(lyDoKhoa)}</span>` : ""}<span class="text-[12px] text-gray-300">${thoatHTML(moTaThuKhoa(taiKhoan.TrangThaiThuKhoa))}</span></div>`;
          return `<tr class="st-account-row-item transition-colors hover:bg-[#182622]" data-search="${thoatHTML(`${taiKhoan.MaTK} ${taiKhoan.TenTK} ${role} ${lyDoKhoa}`)}" data-role="${thoatHTML(role)}"><td class="px-4 py-3 font-mono font-semibold text-white">${thoatHTML(taiKhoan.MaTK)}</td><td class="px-4 py-3"><span class="flex items-center gap-2 font-semibold text-white"><span class="grid h-8 w-8 place-items-center rounded-full bg-[#1e332d] text-emerald-300">${taoIcon("user-round")}</span>${thoatHTML(taiKhoan.TenTK)}</span></td><td class="px-4 py-3"><span class="rounded-full border px-2.5 py-1 text-[12px] font-semibold ${roleColor}">${tenVaiTro[role] || thoatHTML(role || "Chưa xác định")}</span></td><td class="px-4 py-3">${cotKhongNhan}</td><td class="px-4 py-3">${cotTrangThai}</td><td class="px-4 py-3 text-right">${laToi ? '<span class="text-[12px] text-gray-500">Tài khoản của bạn</span>' : `<div class="inline-flex items-center gap-2"><select class="rounded-md border border-[#30453b] bg-[#0f1915] px-2 py-1.5 text-[13.2px] text-gray-200" data-doi-vai-tro="${thoatHTML(taiKhoan.MaTK)}" aria-label="Đổi vai trò"><option value="khach_hang" ${role === "khach_hang" ? "selected" : ""}>Khách hàng</option><option value="nhan_vien" ${role === "nhan_vien" ? "selected" : ""}>Nhân viên</option><option value="admin" ${role === "admin" ? "selected" : ""}>Admin</option></select><button class="rounded-md border border-[#30453b] px-2.5 py-1.5 text-[13.2px] font-semibold ${hoatDong ? "text-red-300 hover:bg-red-950/40" : "text-emerald-300 hover:bg-emerald-950/40"}" data-khoa-tai-khoan="${thoatHTML(taiKhoan.MaTK)}" data-ten-tk="${thoatHTML(taiKhoan.TenTK)}" data-so-lan-khong-nhan="${soLanKhongNhan}" data-nguong-khoa="${nguongKhoa}" data-hoat-dong="${hoatDong ? "0" : "1"}">${hoatDong ? "Khóa" : "Mở khóa"}</button></div>`}</td></tr>`;
        })
        .join("")}</tbody></table></div>`
    : `<div class="p-10 text-center text-sm text-gray-400"><strong class="block text-white">${dangTaiDuLieuQuanTri ? "Đang tải tài khoản" : "Chưa có tài khoản"}</strong><span class="mt-1 block">${dangTaiDuLieuQuanTri ? "Đang kết nối API quản trị." : "Chưa có dữ liệu tài khoản trong hệ thống."}</span></div>`;
}

function veBangBenh() {
  const baiViet = duLieuLuu.benhCay;
  return `<div id="danhSachBaiVietBenh" class="grid gap-3 md:grid-cols-2">${baiViet.map((bai) => `<article class="st-plant-article rounded-xl border border-[#253d34] bg-[#101915] p-4" data-search="${thoatHTML([bai.ten, bai.loai, bai.moTa, bai.noiDung].filter(Boolean).join(" "))}"><span class="text-[12px] font-bold uppercase tracking-wider text-emerald-400">${thoatHTML(bai.loai)}</span><h3 class="mt-2 text-sm font-bold text-white">${thoatHTML(bai.ten)}</h3><p class="mt-2 text-xs leading-5 text-gray-400">${thoatHTML(bai.moTa)}</p></article>`).join("")}</div><div id="trangThaiBaiVietBenh" class="rounded-lg border border-dashed border-[#35443c] bg-[#101915] p-10 text-center text-sm text-gray-400">${baiViet.length ? "Không tìm thấy bài viết phù hợp." : "Chưa có bài viết bệnh cây. Bài viết bạn thêm sau sẽ hiển thị tại đây."}</div><p id="ketQuaLocBaiVietBenh" class="mt-3 text-[13.2px] text-gray-500"></p>`;
}

function apDungBoLocBaiVietBenh() {
  const cacBaiViet = [...document.querySelectorAll(".st-plant-article")];
  const tuKhoa = chuanHoaTimQuanTri(tuKhoaBaiVietBenh);
  let soBaiVietHienThi = 0;

  cacBaiViet.forEach((baiViet) => {
    baiViet.hidden =
      tuKhoa !== "" &&
      !chuanHoaTimQuanTri(baiViet.dataset.search).includes(tuKhoa);
    if (!baiViet.hidden) soBaiVietHienThi++;
  });

  const trangThai = document.getElementById("trangThaiBaiVietBenh");
  if (trangThai) {
    trangThai.hidden = cacBaiViet.length > 0 && soBaiVietHienThi > 0;
    trangThai.textContent = cacBaiViet.length
      ? "Không tìm thấy bài viết phù hợp."
      : "Chưa có bài viết bệnh cây. Bài viết bạn thêm sau sẽ hiển thị tại đây.";
  }

  const ketQua = document.getElementById("ketQuaLocBaiVietBenh");
  if (ketQua) {
    ketQua.textContent = cacBaiViet.length
      ? `Hiển thị ${soBaiVietHienThi}/${cacBaiViet.length} bài viết`
      : "";
  }
}

// =============================================================================
// LUỒNG XỬ LÝ THÊM SẢN PHẨM VÀO GIỎ HÀNG
// =============================================================================
function themVaoGio(maSanPham) {
  // 0. Đã đăng nhập nhưng không có quyền dùng giỏ hàng (nhân viên/admin) thì chặn.
  //    Khách chưa đăng nhập vẫn được thêm; giỏ sẽ được gộp khi họ đăng nhập.
  if (duLieuLuu.taiKhoan && !coQuyenUI("gio_hang.dung")) {
    return hienThongBao(
      "Tài khoản nhân viên/quản trị không dùng giỏ hàng mua sắm.",
    );
  }
  // 1. Kiểm tra sản phẩm có tồn tại và còn hàng trong kho hay không
  const sanPham = duLieuLuu.sanPham.find((mon) => mon.MaSP === maSanPham);
  if (!sanPham || sanPham.Soluong < 1)
    return hienThongBao("Sản phẩm hiện không đủ tồn kho.");

  // 2. Tìm xem sản phẩm đã có sẵn trong giỏ hàng chưa
  const monTrongGio = duLieuLuu.gioHang.find((mon) => mon.MaSP === maSanPham);
  if (monTrongGio)
    // Nếu có rồi thì tăng số lượng lên 1 (không vượt quá số lượng tồn kho)
    monTrongGio.soLuong = Math.min(monTrongGio.soLuong + 1, sanPham.Soluong);
  else
    // Nếu chưa có thì đưa sản phẩm mới vào giỏ với số lượng là 1
    duLieuLuu.gioHang.push({ MaSP: maSanPham, soLuong: 1 });

  // 3. Lưu lại giỏ hàng vào bộ nhớ và thông báo cho người dùng
  luuDuLieu();
  hienThongBao("Đã thêm sản phẩm vào giỏ hàng.");
}

// =============================================================================
// LUỒNG ĐIỀU KHIỂN ĐÓNG / MỞ NĂNG TRƯỢT GIỎ HÀNG (DRAWER)
// =============================================================================
function moGioHang() {
  // Mở lớp phủ nền mờ và ngăn trượt giỏ hàng từ cạnh phải
  document.getElementById("lopPhu").classList.add("dang-mo");
  document.getElementById("nganGio").classList.add("dang-mo");
  document.getElementById("nganGio").setAttribute("aria-hidden", "false");
  document.getElementById("lopPhu").setAttribute("aria-hidden", "false");
  // Vẽ lại danh sách mặt hàng trong giỏ
  veGioHang();
  document.getElementById("nutDongGio").focus();
}

function dongGioHang() {
  // Đóng lớp phủ và ẩn ngăn giỏ hàng
  document.getElementById("lopPhu").classList.remove("dang-mo");
  document.getElementById("nganGio").classList.remove("dang-mo");
  document.getElementById("nganGio").setAttribute("aria-hidden", "true");
  document.getElementById("lopPhu").setAttribute("aria-hidden", "true");
  document.getElementById("nutMoGio").focus();
}

// =============================================================================
// LUỒNG HIỂN THỊ CHI TIẾT DANH SÁCH MẶT HÀNG TRONG NGĂN GIỎ HÀNG
// =============================================================================
function veGioHang() {
  const noiDung = document.getElementById("noiDungGio");
  // Kết nối từng món trong giỏ hàng với danh mục sản phẩm để lấy giá và hình ảnh
  const cacMon = duLieuLuu.gioHang
    .map((mon) => ({
      ...mon,
      sanPham: duLieuLuu.sanPham.find((sp) => sp.MaSP === mon.MaSP),
    }))
    .filter((mon) => mon.sanPham);
  // Tính tổng số tiền tạm tính của giỏ hàng
  const tongTien = cacMon.reduce(
    (tong, mon) => tong + mon.sanPham.Giaban * mon.soLuong,
    0,
  );
  // Nếu giỏ hàng trống thì hiển thị trạng thái trống
  if (!cacMon.length) {
    noiDung.innerHTML = `<div class="flex flex-col items-center gap-2 py-12 text-center"><span class="material-symbols-outlined text-3xl text-gray-500">shopping_bag</span><strong class="text-sm text-white">Giỏ hàng đang trống</strong><span class="text-xs text-gray-400">Thêm sản phẩm để bắt đầu đơn hàng.</span><button class="mt-2 text-xs font-semibold text-emerald-300" data-xem="cua-hang">Tiếp tục mua sắm</button></div>`;
    veIcon();
    return;
  }
  // Hiển thị danh sách từng món, số lượng, thành tiền và nút chuyển đến trang thanh toán
  noiDung.innerHTML = `<div class="space-y-4">${cacMon.map((mon) => `<article class="flex items-center gap-3 border-b border-[#3f493f]/60 pb-3 last:border-0">${mon.sanPham.anh ? `<img class="h-14 w-14 rounded-lg border border-[#3f493f] bg-[#18211e] object-contain p-1" src="${thoatHTML(mon.sanPham.anh)}" alt="" loading="lazy">` : `<span class="grid h-14 w-14 place-items-center rounded-lg border border-[#3f493f] bg-[#18211e] text-emerald-300">${taoIcon(iconTheoDanhMuc(mon.sanPham))}</span>`}<div class="min-w-0 flex-1"><strong class="block truncate text-xs text-gray-100">${thoatHTML(mon.sanPham.TenSP)}</strong><span class="mt-1 block text-[12px] text-gray-400">${mon.soLuong} × ${dinhDangTien(mon.sanPham.Giaban)}</span></div><strong class="text-xs text-emerald-300">${dinhDangTien(Number(mon.sanPham.Giaban) * mon.soLuong)}</strong></article>`).join("")}<div class="flex items-center justify-between border-t border-[#3f493f] pt-3"><span class="text-xs text-gray-400">Tạm tính</span><strong class="text-sm font-bold text-white">${dinhDangTien(tongTien)}</strong></div><button class="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-lg bg-emerald-700 px-4 text-xs font-bold text-white hover:bg-emerald-600" data-xem="gio-hang">Xem giỏ hàng &amp; thanh toán ${taoIcon("arrow-right")}</button></div>`;
  veIcon();
}
function dinhDangDiaChiNominatim(duLieu) {
  const a = duLieu?.address || {};
  const soNhaDuong = [a.house_number, a.road].filter(Boolean).join(" ").trim();
  const phuongXa =
    a.quarter || a.suburb || a.neighbourhood || a.village || a.hamlet || "";
  const quanHuyen = a.city_district || a.county || a.town || a.district || "";
  const tinhThanh = a.city || a.state || a.province || "";

  const ghep = [soNhaDuong, phuongXa, quanHuyen, tinhThanh]
    .filter(Boolean)
    .join(", ");
  return ghep || duLieu?.display_name || "";
}

async function layTenDuongTheoGhim(viDo, kinhDo) {
  if (boHuyReverseGeocode) boHuyReverseGeocode.abort();
  boHuyReverseGeocode = new AbortController();

  const oDiaChiBanDo = document.getElementById("diaChiBanDo");
  const oDiaChiTrongHop = document.getElementById("diaChiGhimTrongHop");
  if (oDiaChiBanDo) oDiaChiBanDo.value = "Đang xác định tên đường...";
  if (oDiaChiTrongHop) oDiaChiTrongHop.textContent = "Đang xác định tên đường...";

  try {
    const url =
      `https://nominatim.openstreetmap.org/reverse?format=jsonv2&addressdetails=1` +
      `&accept-language=vi&lat=${encodeURIComponent(viDo)}&lon=${encodeURIComponent(kinhDo)}`;
    const res = await fetch(url, { signal: boHuyReverseGeocode.signal });
    if (!res.ok) throw new Error("Không đọc được địa chỉ từ bản đồ.");
    const data = await res.json();

    const tenDuong =
      dinhDangDiaChiNominatim(data) ||
      `${viDo.toFixed(5)}, ${kinhDo.toFixed(5)}`;
    trangThaiGiaoHang.diaChiBanDo = tenDuong;
    if (oDiaChiBanDo) oDiaChiBanDo.value = tenDuong;
    if (oDiaChiTrongHop) oDiaChiTrongHop.textContent = tenDuong;
  } catch (loi) {
    if (loi.name === "AbortError") return;
    // Fallback an toàn: giữ tọa độ để khách vẫn đặt hàng được
    const chuoiToaDo = `Tọa độ (${viDo.toFixed(5)}, ${kinhDo.toFixed(5)})`;
    trangThaiGiaoHang.diaChiBanDo = chuoiToaDo;
    if (oDiaChiBanDo) oDiaChiBanDo.value = chuoiToaDo;
    if (oDiaChiTrongHop) oDiaChiTrongHop.textContent = chuoiToaDo;
  }
}

async function timDiaChiTrenBanDo() {
  const oTim = document.getElementById("oTimDiaChiBanDo");
  const khungGoiY = document.getElementById("goiYDiaChiBanDo");
  const tuKhoa = (oTim?.value || "").trim();
  if (tuKhoa.length < 3) {
    hienThongBao("Vui lòng nhập ít nhất 3 ký tự địa chỉ để tìm trên bản đồ.");
    return;
  }

  if (khungGoiY) {
    khungGoiY.hidden = false;
    khungGoiY.innerHTML = `<p class="px-3 py-2 text-xs opacity-75">Đang tìm địa chỉ...</p>`;
  }

  try {
    const url =
      `https://nominatim.openstreetmap.org/search?format=jsonv2&addressdetails=1` +
      `&countrycodes=vn&limit=5&accept-language=vi&q=${encodeURIComponent(tuKhoa)}`;
    const res = await fetch(url);
    if (!res.ok) throw new Error("Lỗi kết nối dịch vụ tìm địa chỉ.");
    const ketQua = await res.json();

    if (!Array.isArray(ketQua) || ketQua.length === 0) {
      if (khungGoiY) {
        khungGoiY.innerHTML = `<p class="px-3 py-2 text-xs text-amber-400">Không tìm thấy. Hãy chấm ghim trực tiếp lên bản đồ.</p>`;
      }
      return;
    }

    // Nếu chỉ có 1 kết quả -> nhảy thẳng tới ghim
    if (ketQua.length === 1) {
      if (khungGoiY) khungGoiY.hidden = true;
      const muc = ketQua[0];
      await capNhatViTriGhim(
        Number(muc.lat),
        Number(muc.lon),
        dinhDangDiaChiNominatim(muc),
      );
      return;
    }

    // Nhiều kết quả -> hiện danh sách chọn
    if (khungGoiY) {
      khungGoiY.innerHTML = ketQua
        .map((muc) => {
          const nhan = dinhDangDiaChiNominatim(muc);
          return `
            <button type="button"
              data-chon-toa-do
              data-lat="${thoatHTML(String(muc.lat))}"
              data-lng="${thoatHTML(String(muc.lon))}"
              data-dia-chi="${thoatHTML(nhan)}"
              class="block w-full border-b border-white/10 px-3 py-2 text-left text-xs hover:bg-emerald-500/15 last:border-0">
              ${thoatHTML(nhan)}
            </button>`;
        })
        .join("");
    }
  } catch {
    if (khungGoiY) {
      khungGoiY.innerHTML = `<p class="px-3 py-2 text-xs text-rose-400">Không tìm được địa chỉ lúc này. Bạn có thể chấm ghim trực tiếp trên bản đồ.</p>`;
    }
  }
}
function huyBanDoGiaoHang() {
  if (banDoGiaoHang) {
    banDoGiaoHang.remove();
    banDoGiaoHang = null;
    ghimGiaoHang = null;
  }
}

function moHopBanDoGiaoHang() {
  const hop = document.getElementById("hopBanDoGiaoHang");
  if (!hop) return;
  if (!hop.open) {
    hop.showModal();
    hop.addEventListener("close", huyBanDoGiaoHang, { once: true });
  }
  const oDiaChiTrongHop = document.getElementById("diaChiGhimTrongHop");
  if (oDiaChiTrongHop) {
    oDiaChiTrongHop.textContent =
      trangThaiGiaoHang.diaChiBanDo || "Chưa chọn vị trí trên bản đồ.";
  }
  khoiTaoBanDoGiaoHang();
}

function dongHopBanDoGiaoHang() {
  const hop = document.getElementById("hopBanDoGiaoHang");
  huyBanDoGiaoHang();
  if (hop?.open) hop.close();
}

function khoiTaoBanDoGiaoHang() {
  const khung = document.getElementById("banDoGiaoHang");
  if (!khung || typeof window.L === "undefined") return;

  huyBanDoGiaoHang();

  const coToaDoCu =
    trangThaiGiaoHang.viDo !== null && trangThaiGiaoHang.kinhDo !== null;
  const tamBanDo = coToaDoCu
    ? [trangThaiGiaoHang.viDo, trangThaiGiaoHang.kinhDo]
    : toaDoCuaHangMacDinh;

  banDoGiaoHang = window.L.map(khung).setView(tamBanDo, coToaDoCu ? 15 : 13);
  window.L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
    maxZoom: 19,
    keepBuffer: 4,
    attribution: "&copy; OpenStreetMap",
  }).addTo(banDoGiaoHang);

  // Ép Leaflet tính lại kích thước khung sau khi trình duyệt hoàn tất layout / resize để không bị mảng xám bên phải
  const capNhatKichThuocBanDo = () => {
    if (banDoGiaoHang) banDoGiaoHang.invalidateSize(false);
  };
  requestAnimationFrame(capNhatKichThuocBanDo);
  setTimeout(capNhatKichThuocBanDo, 200);
  if (typeof window.ResizeObserver !== "undefined") {
    const theoDoiKichThuoc = new window.ResizeObserver(capNhatKichThuocBanDo);
    theoDoiKichThuoc.observe(khung);
    banDoGiaoHang.once("unload", () => theoDoiKichThuoc.disconnect());
  }

  if (coToaDoCu) {
    datHoacDiChuyenGhim(trangThaiGiaoHang.viDo, trangThaiGiaoHang.kinhDo);
    const oDiaChiBanDo = document.getElementById("diaChiBanDo");
    if (oDiaChiBanDo) oDiaChiBanDo.value = trangThaiGiaoHang.diaChiBanDo;
  }

  banDoGiaoHang.on("click", (e) => {
    void capNhatViTriGhim(e.latlng.lat, e.latlng.lng, null);
  });
}

function datHoacDiChuyenGhim(viDo, kinhDo) {
  if (!banDoGiaoHang) return;
  if (!ghimGiaoHang) {
    ghimGiaoHang = window.L.marker([viDo, kinhDo], { draggable: true }).addTo(
      banDoGiaoHang,
    );
    ghimGiaoHang.on("dragend", () => {
      const pos = ghimGiaoHang.getLatLng();
      void capNhatViTriGhim(pos.lat, pos.lng, null);
    });
  } else {
    ghimGiaoHang.setLatLng([viDo, kinhDo]);
  }
  banDoGiaoHang.setView([viDo, kinhDo], Math.max(banDoGiaoHang.getZoom(), 15));
}

async function capNhatViTriGhim(viDo, kinhDo, diaChiSan = null) {
  trangThaiGiaoHang.viDo = Number(viDo.toFixed(7));
  trangThaiGiaoHang.kinhDo = Number(kinhDo.toFixed(7));
  trangThaiGiaoHang.ketQuaShip = null;
  datHoacDiChuyenGhim(trangThaiGiaoHang.viDo, trangThaiGiaoHang.kinhDo);
  capNhatHienThiTomTatShip();

  const oDiaChiBanDo = document.getElementById("diaChiBanDo");
  const oDiaChiTrongHop = document.getElementById("diaChiGhimTrongHop");
  if (diaChiSan) {
    trangThaiGiaoHang.diaChiBanDo = diaChiSan;
    if (oDiaChiBanDo) oDiaChiBanDo.value = diaChiSan;
    if (oDiaChiTrongHop) oDiaChiTrongHop.textContent = diaChiSan;
  } else {
    void layTenDuongTheoGhim(trangThaiGiaoHang.viDo, trangThaiGiaoHang.kinhDo);
  }

  await taiPhiShipTuMayChu();
}

async function taiPhiShipTuMayChu() {
  if (trangThaiGiaoHang.viDo === null || trangThaiGiaoHang.kinhDo === null)
    return;
  if (boHuyTinhShip) boHuyTinhShip.abort();
  boHuyTinhShip = new AbortController();

  const dongHang = duLieuLuu.gioHang.map((mon) => ({
    MaSP: mon.MaSP,
    SlBan: Number(mon.soLuong),
  }));
  if (dongHang.length === 0) return;

  try {
    const kq = await goiApi("/api/don-hang/tinh-phi-ship", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        viDo: trangThaiGiaoHang.viDo,
        kinhDo: trangThaiGiaoHang.kinhDo,
        dongHang,
      }),
      signal: boHuyTinhShip.signal,
    });
    trangThaiGiaoHang.ketQuaShip = kq;
    capNhatHienThiTomTatShip();
  } catch (loi) {
    if (loi.name === "AbortError") return;
    trangThaiGiaoHang.ketQuaShip = null;
    capNhatHienThiTomTatShip();
    hienThongBao(
      loi.message || "Không tính được phí vận chuyển cho vị trí này.",
    );
  }
}

function capNhatHienThiTomTatShip() {
  const oTamTinh = document.getElementById("tamTinhDonHang");
  const oPhi = document.getElementById("phiVanChuyenDonHang");
  const oTong = document.getElementById("tongCongDonHang");
  if (!oPhi || !oTong) return;

  const tamTinh = duLieuLuu.gioHang.reduce((tong, mon) => {
    const sp = duLieuLuu.sanPham.find((x) => x.MaSP === mon.MaSP);
    return tong + (sp ? Number(sp.Giaban) * Number(mon.soLuong) : 0);
  }, 0);
  if (oTamTinh) oTamTinh.textContent = dinhDangTien(tamTinh);

  const kq = trangThaiGiaoHang.ketQuaShip;
  if (!kq) {
    oPhi.textContent =
      trangThaiGiaoHang.viDo !== null
        ? "Đang tính phí..."
        : "Chọn vị trí trên bản đồ";
    oTong.textContent = dinhDangTien(tamTinh);
    return;
  }

  const phiShip = Number(kq.phiVanChuyen ?? kq.phiShip ?? 0);
  const troGia = Number(kq.troGia ?? 0);
  const kmText =
    kq.khoangCachKm !== undefined ? ` (${kq.khoangCachKm} km)` : "";

  oPhi.textContent =
    phiShip === 0
      ? `Miễn phí${kmText}`
      : troGia > 0
        ? `${dinhDangTien(phiShip)}${kmText} (giảm ${dinhDangTien(troGia)})`
        : `${dinhDangTien(phiShip)}${kmText}`;
  oTong.textContent = dinhDangTien(tamTinh + phiShip);
}
function veThanhToan() {
  const noiDung = oNoiDung;
  const cacMon = duLieuLuu.gioHang
    .map((mon) => ({
      ...mon,
      sanPham: duLieuLuu.sanPham.find((sp) => sp.MaSP === mon.MaSP),
    }))
    .filter((mon) => mon.sanPham);
  const tongTien = cacMon.reduce(
    (tong, mon) => tong + mon.sanPham.Giaban * mon.soLuong,
    0,
  );
  if (!cacMon.length) {
    noiDung.innerHTML = `<div class="mx-auto flex min-h-[420px] max-w-7xl flex-col items-center justify-center px-4 py-12 text-center"><span class="material-symbols-outlined grid h-20 w-20 place-items-center rounded-full border border-[#3f493f] bg-[#141d1a] text-4xl text-emerald-300">shopping_bag</span><h1 class="mt-5 text-2xl font-extrabold text-white">Giỏ hàng đang trống</h1><p class="mt-2 text-sm text-gray-400">Thêm sản phẩm để bắt đầu đơn hàng.</p><button class="mt-5 inline-flex min-h-11 items-center gap-2 rounded-lg bg-emerald-700 px-5 text-xs font-bold text-white hover:bg-emerald-600" data-xem="cua-hang">Tiếp tục mua sắm ${taoIcon("arrow-right")}</button></div>`;
    huyBanDoGiaoHang();
    veIcon();
    return;
  }
  const soSanPham = cacMon.reduce((tong, mon) => tong + mon.soLuong, 0);
  noiDung.innerHTML = `<div class="mx-auto w-full max-w-7xl space-y-6 px-4 py-6 sm:px-6 lg:px-8">
    <nav aria-label="Tiến trình thanh toán" class="rounded-xl border border-[#3f493f] bg-[#141d1a] p-4"><ol class="grid grid-cols-2 gap-3 md:grid-cols-4"><li class="flex items-center gap-3"><span class="grid h-9 w-9 shrink-0 place-items-center rounded-full border border-emerald-600 bg-emerald-800 text-emerald-100"><span class="material-symbols-outlined text-lg">shopping_cart</span></span><div><span class="block text-[10.8px] font-bold uppercase text-emerald-300">Bước 1</span><strong class="text-[13.2px] text-white">Giỏ hàng (${cacMon.length})</strong></div></li><li class="flex items-center gap-3"><span class="grid h-9 w-9 shrink-0 place-items-center rounded-full border border-emerald-700 text-emerald-300">2</span><div><span class="block text-[10.8px] font-bold uppercase text-emerald-300">Bước 2</span><strong class="text-[13.2px] text-white">Địa chỉ nhận hàng</strong></div></li><li class="flex items-center gap-3 opacity-60"><span class="grid h-9 w-9 shrink-0 place-items-center rounded-full border border-[#3f493f] text-gray-500">3</span><div><span class="block text-[10.8px] font-bold uppercase text-gray-500">Bước 3</span><strong class="text-[13.2px] text-gray-400">Thanh toán</strong></div></li><li class="flex items-center gap-3 opacity-60"><span class="grid h-9 w-9 shrink-0 place-items-center rounded-full border border-[#3f493f] text-gray-500"><span class="material-symbols-outlined text-lg">task_alt</span></span><div><span class="block text-[10.8px] font-bold uppercase text-gray-500">Bước 4</span><strong class="text-[13.2px] text-gray-400">Hoàn tất đơn</strong></div></li></ol></nav>
    <div class="grid items-start gap-6 lg:grid-cols-12 lg:gap-8">
      <section class="space-y-5 lg:col-span-8"><div class="overflow-hidden rounded-xl border border-[#3f493f] bg-[#141d1a]"><div class="flex flex-wrap items-center justify-between gap-3 border-b border-[#3f493f] bg-[#18211e] p-4"><div><h1 class="text-base font-bold text-white">Giỏ hàng của bạn</h1><p class="mt-1 text-xs text-gray-400">${cacMon.length} mặt hàng · ${soSanPham} sản phẩm</p></div><button class="inline-flex min-h-10 items-center gap-2 text-xs font-semibold text-emerald-300 hover:text-emerald-200" data-xem="cua-hang">${taoIcon("arrow-left")} Tiếp tục mua hàng</button></div>
      ${cacMon.map((mon) => `<article class="flex flex-col items-start justify-between gap-4 border-b border-[#3f493f]/60 p-4 last:border-b-0 sm:flex-row sm:items-center"><div class="flex min-w-0 w-full items-center gap-3 sm:flex-1">${mon.sanPham.anh ? `<img class="h-16 w-16 shrink-0 rounded-lg border border-[#3f493f] bg-[#18211e] object-contain p-1 sm:h-20 sm:w-20" src="${thoatHTML(mon.sanPham.anh)}" alt="${thoatHTML(mon.sanPham.TenSP)}" loading="lazy">` : `<span class="grid h-16 w-16 shrink-0 place-items-center rounded-lg border border-[#3f493f] bg-[#18211e] text-emerald-300 sm:h-20 sm:w-20">${taoIcon(iconTheoDanhMuc(mon.sanPham))}</span>`}<div class="min-w-0"><span class="block truncate text-[10.8px] font-bold uppercase tracking-wider text-gray-500">${thoatHTML(mon.sanPham.TenNCC || "Nhà cung cấp chưa có thông tin")}</span><h2 class="mt-1 line-clamp-2 text-sm font-semibold leading-5 text-gray-100">${thoatHTML(mon.sanPham.TenSP)}</h2><p class="mt-1 text-xs text-gray-400">${thoatHTML(mon.sanPham.DviTinh)} <span class="text-gray-600">·</span> <span class="text-emerald-300">${dinhDangTien(mon.sanPham.Giaban)}</span></p></div></div><div class="flex w-full items-center justify-between gap-3 pl-[76px] sm:w-auto sm:pl-0"><div class="inline-flex h-9 items-center rounded-lg border border-[#3f493f] bg-[#18211e]"><button class="grid h-9 w-9 place-items-center text-gray-300 hover:text-emerald-300 disabled:opacity-40" data-giam-gio="${thoatHTML(mon.MaSP)}" aria-label="Giảm số lượng ${thoatHTML(mon.sanPham.TenSP)}" ${mon.soLuong <= 1 ? "disabled" : ""}>${taoIcon("minus")}</button><span class="min-w-8 text-center text-xs font-semibold text-white">${mon.soLuong}</span><button class="grid h-9 w-9 place-items-center text-gray-300 hover:text-emerald-300 disabled:opacity-40" data-tang-gio="${thoatHTML(mon.MaSP)}" aria-label="Tăng số lượng ${thoatHTML(mon.sanPham.TenSP)}" ${mon.soLuong >= mon.sanPham.Soluong ? "disabled" : ""}>${taoIcon("plus")}</button></div><strong class="min-w-[92px] text-right text-sm font-extrabold text-emerald-300">${dinhDangTien(Number(mon.sanPham.Giaban) * mon.soLuong)}</strong><button class="grid h-9 w-9 place-items-center rounded text-gray-500 hover:bg-red-950/30 hover:text-red-300" data-bo-gio="${thoatHTML(mon.MaSP)}" aria-label="Xóa ${thoatHTML(mon.sanPham.TenSP)} khỏi giỏ">${taoIcon("trash-2")}</button></div></article>`).join("")}</div>
      <form class="space-y-5" id="formThanhToan"><section class="rounded-xl border border-[#3f493f] bg-[#141d1a] p-4 sm:p-5"><div class="mb-4 border-b border-[#3f493f]/60 pb-3"><h2 class="text-base font-bold text-white">Thông tin nhận hàng</h2><p class="mt-1 text-xs text-gray-400">Điền thông tin người nhận cho đơn hàng.</p></div><div class="grid gap-4 sm:grid-cols-2"><div class="form-nhom"><label for="tenNhanHang">Họ và tên</label><input id="tenNhanHang" autocomplete="name" required value="${thoatHTML(duLieuLuu.taiKhoan ? duLieuLuu.taiKhoan.ten : "")}" placeholder="Tên người nhận"></div><div class="form-nhom"><label for="dienThoaiNhanHang">Số điện thoại</label><input id="dienThoaiNhanHang" type="tel" autocomplete="tel" inputmode="tel" required pattern="[0-9]{8,15}" placeholder="Số điện thoại chỉ gồm chữ số"></div><div class="form-nhom sm:col-span-2">
    <div class="flex items-center justify-between gap-2">
      <label for="diaChiBanDo">Địa chỉ giao hàng</label>
      <button type="button" data-mo-ban-do-giao-hang class="inline-flex items-center gap-1 text-xs font-semibold text-emerald-400 underline underline-offset-2 hover:text-emerald-300">
        <span class="material-symbols-outlined text-sm">location_on</span>
        Chọn từ bản đồ
      </button>
    </div>
    <input id="diaChiBanDo" readonly data-mo-ban-do-giao-hang class="cursor-pointer" value="${thoatHTML(trangThaiGiaoHang.diaChiBanDo)}" placeholder="Nhấn 'Chọn từ bản đồ' để chọn vị trí nhận hàng">
  </div>
  <div class="form-nhom sm:col-span-2">
    <label for="diaChiNhanHang">Số nhà, ngõ, tầng / ghi chú giao hàng</label>
    <input id="diaChiNhanHang" autocomplete="street-address" required placeholder="VD: Số 12, ngõ 5, tầng 2...">
  </div>
</div></section>
      <section class="rounded-xl border border-[#3f493f] bg-[#141d1a] p-4 sm:p-5"><div class="mb-3 border-b border-[#3f493f]/60 pb-3"><h2 class="text-base font-bold text-white">Phương thức thanh toán</h2><p class="mt-1 text-xs text-gray-400">Chọn cách thanh toán cho đơn hàng.</p></div><fieldset class="space-y-2" data-phuong-thuc-thanh-toan><legend class="sr-only">Phương thức thanh toán</legend></fieldset></section>
      <p class="flex items-start gap-2 text-[13.2px] leading-5 text-gray-400"><span class="material-symbols-outlined text-base text-amber-300">info</span>Thông tin đơn hàng được xác nhận từ dữ liệu hệ thống.</p></form>
      </section>
      <aside class="space-y-4 rounded-xl border border-[#3f493f] bg-[#141d1a] p-4 lg:sticky lg:top-24 lg:col-span-4 lg:p-5"><span class="text-[12px] font-bold uppercase tracking-wider text-emerald-300">Tóm tắt đơn hàng</span><h2 class="text-xl font-bold text-white">Tổng thanh toán</h2><div class="space-y-3 border-y border-[#3f493f]/60 py-4"><div class="flex justify-between gap-3 text-xs text-gray-400"><span>Tạm tính (${soSanPham} sản phẩm)</span><strong id="tamTinhDonHang" class="text-gray-200">${dinhDangTien(tongTien)}</strong></div><div class="flex justify-between gap-3 text-xs text-gray-400"><span>Phí giao hàng</span><strong id="phiVanChuyenDonHang" class="text-right text-gray-200">Chọn vị trí trên bản đồ</strong></div></div><div class="flex items-center justify-between gap-3"><span class="text-sm font-bold text-gray-200">Tổng thanh toán</span><strong id="tongCongDonHang" class="text-lg font-extrabold text-emerald-300">${dinhDangTien(tongTien)}</strong></div><button class="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-lg bg-emerald-700 px-4 text-xs font-bold text-white hover:bg-emerald-600" type="submit" form="formThanhToan">${taoIcon("lock-keyhole")} Đặt hàng</button><p class="flex items-start gap-2 text-[12px] leading-5 text-gray-500">${taoIcon("shield-check")} Giá và tồn kho được kiểm tra trên máy chủ.</p></aside>
    </div>
    <dialog id="hopBanDoGiaoHang" class="w-[min(680px,calc(100vw-2rem))] rounded-xl border border-[#3f493f] bg-[#141d1a] p-0 text-gray-100 shadow-2xl backdrop:bg-black/60">
      <div class="flex items-center justify-between gap-3 border-b border-[#3f493f] bg-[#18211e] px-4 py-3">
        <div>
          <h3 class="text-sm font-bold text-white">Chọn vị trí giao hàng</h3>
          <p class="mt-0.5 text-xs text-gray-400">Tìm địa chỉ hoặc chạm lên bản đồ để ghim vị trí nhận hàng.</p>
        </div>
        <button type="button" data-dong-ban-do-giao-hang class="nut-dong" aria-label="Đóng bản đồ">&times;</button>
      </div>
      <div class="space-y-3 p-4">
        <div class="form-nhom">
          <label for="oTimDiaChiBanDo">Tìm vị trí trên bản đồ</label>
          <div class="flex gap-2">
            <input id="oTimDiaChiBanDo" type="text" placeholder="Nhập tên đường, phường/xã, quận/huyện..." class="flex-1 min-w-0">
            <button type="button" data-tim-dia-chi-ban-do class="shrink-0 rounded-lg bg-emerald-700 px-3.5 text-xs font-bold text-white hover:bg-emerald-600">Tìm</button>
          </div>
          <div id="goiYDiaChiBanDo" hidden class="mt-1.5 overflow-hidden rounded-lg border border-[#3f493f] bg-[#0f1915]"></div>
        </div>
        <div>
          <div id="banDoGiaoHang" class="khung-ban-do-giao-hang" style="height:340px"></div>
          <small class="mt-1 block text-[11.5px] text-gray-400">Chạm lên bản đồ hoặc kéo ghim để chọn chính xác vị trí nhận hàng.</small>
        </div>
        <div class="rounded-lg border border-[#3f493f] bg-[#0f1915] px-3 py-2 text-xs text-gray-300">
          <span class="font-semibold text-emerald-300">Vị trí đã chọn:</span>
          <span id="diaChiGhimTrongHop" class="ml-1">${thoatHTML(trangThaiGiaoHang.diaChiBanDo || "Chưa chọn vị trí trên bản đồ.")}</span>
        </div>
      </div>
      <div class="flex items-center justify-end gap-2 border-t border-[#3f493f] bg-[#18211e] px-4 py-3">
        <button type="button" data-dong-ban-do-giao-hang class="inline-flex h-9 items-center justify-center rounded-lg bg-emerald-700 px-4 text-xs font-bold text-white hover:bg-emerald-600">Xác nhận vị trí</button>
      </div>
    </dialog>
  </div>`;
  const laKhachHang = coQuyenUI("don_hang.tao");
  const fieldsetThanhToan = noiDung.querySelector(
    "#formThanhToan [data-phuong-thuc-thanh-toan]",
  );
  if (fieldsetThanhToan) {
    fieldsetThanhToan.innerHTML = cacPhuongThucThanhToan
      .map((phuongThuc, viTri) => {
        const bieuTuong =
          phuongThuc.ma === "vnpay" ? "credit_card" : "payments";
        return `<label class="block rounded-lg border ${viTri === 0 ? "border-emerald-800/60 bg-emerald-950/20" : "border-[#3f493f]"} px-3 text-xs text-gray-200"><span class="flex min-h-12 cursor-pointer items-center gap-3"><input class="shrink-0 accent-emerald-500" style="width:20px;height:20px;min-height:0" type="radio" name="phuongThuc" value="${thoatHTML(phuongThuc.ma)}" ${viTri === 0 ? "checked" : ""}><span class="material-symbols-outlined text-emerald-300">${bieuTuong}</span><span>${thoatHTML(phuongThuc.ten)}</span></span></label>`;
      })
      .join("");
  }
  const ghiChuThanhToan = noiDung.querySelector("#formThanhToan > p");
  if (ghiChuThanhToan) {
    ghiChuThanhToan.textContent = laKhachHang
      ? "Giá và tồn kho sẽ được kiểm tra lại trên máy chủ khi đặt hàng. Phí giao hàng được tính tự động theo khoảng cách."
      : "Bạn cần đăng nhập bằng tài khoản khách hàng để đặt hàng. Giỏ hàng sẽ được giữ nguyên.";
  }
  const nutDatHang = noiDung.querySelector('button[form="formThanhToan"]');
  if (nutDatHang) {
    if (laKhachHang) {
      nutDatHang.textContent = dangTaoDonHang
        ? "Đang tạo đơn hàng..."
        : "Đặt hàng";
      nutDatHang.disabled = dangTaoDonHang;
    } else if (duLieuLuu.taiKhoan === null) {
      nutDatHang.type = "button";
      nutDatHang.id = "nutMoDangNhap";
      nutDatHang.innerHTML = `${taoIcon("log-in")} Đăng nhập để đặt hàng`;
    } else {
      nutDatHang.type = "button";
      nutDatHang.disabled = true;
      nutDatHang.textContent = "Chỉ tài khoản khách hàng được đặt hàng";
    }
  }
  veIcon();
  capNhatHienThiTomTatShip();
}

function capNhatHienThiGioHang() {
  if (trangHienTai !== "gio-hang") {
    veGioHang();
    return;
  }

  const form = document.getElementById("formThanhToan");
  const duLieu = form
    ? {
        ten: document.getElementById("tenNhanHang")?.value || "",
        soDienThoai: document.getElementById("dienThoaiNhanHang")?.value || "",
        diaChi: document.getElementById("diaChiNhanHang")?.value || "",
        phuongThuc: new FormData(form).get("phuongThuc"),
      }
    : null;
  veThanhToan();
  if (duLieu && document.getElementById("formThanhToan")) {
    document.getElementById("tenNhanHang").value = duLieu.ten;
    document.getElementById("dienThoaiNhanHang").value = duLieu.soDienThoai;
    document.getElementById("diaChiNhanHang").value = duLieu.diaChi;
    const phuongThuc = [
      ...document.querySelectorAll('#formThanhToan input[name="phuongThuc"]'),
    ].find((oInput) => oInput.value === duLieu.phuongThuc);
    if (phuongThuc) phuongThuc.checked = true;
    if (trangThaiGiaoHang.viDo !== null && trangThaiGiaoHang.kinhDo !== null) {
      void taiPhiShipTuMayChu();
    }
  }
}

function capNhatSoLuongGio(maSanPham, thayDoi) {
  const monTrongGio = duLieuLuu.gioHang.find((mon) => mon.MaSP === maSanPham);
  const sanPham = duLieuLuu.sanPham.find((mon) => mon.MaSP === maSanPham);
  if (!monTrongGio || !sanPham) return;
  monTrongGio.soLuong += thayDoi;
  if (monTrongGio.soLuong <= 0)
    duLieuLuu.gioHang = duLieuLuu.gioHang.filter(
      (mon) => mon.MaSP !== maSanPham,
    );
  else if (monTrongGio.soLuong > sanPham.Soluong)
    monTrongGio.soLuong = sanPham.Soluong;
  luuDuLieu();
  capNhatHienThiGioHang();
}

function taoOInputMatKhau(
  id,
  nhan,
  placeholder,
  autocomplete,
  minLength = 8,
  hienThangDo = false,
) {
  return `
    <label for="${id}">${nhan}</label>
    <div style="position:relative;display:flex;align-items:center;">
      <input
        id="${id}"
        type="password"
        required
        ${minLength ? `minlength="${minLength}"` : ""}
        ${hienThangDo ? `data-do-manh-mat-khau="thangDo_${id}"` : ""}
        autocomplete="${autocomplete}"
        placeholder="${placeholder}"
        style="padding-right:42px;width:100%;"
      >
      <button
        type="button"
        data-bat-tat-mat-khau="${id}"
        aria-label="Hiện mật khẩu"
        style="position:absolute;right:6px;width:32px;height:32px;display:grid;place-items:center;border:0;background:transparent;color:var(--phu);"
      >
        ${taoIcon("eye")}
      </button>
    </div>
    ${hienThangDo ? `<div id="thangDo_${id}" class="mt-1.5 hidden items-center justify-between gap-2 text-[11.5px]"><div class="h-1.5 flex-1 overflow-hidden rounded-full bg-[#26352d]"><div data-thanh-mau class="h-full w-0 transition-all duration-200"></div></div><span data-nhan-do-manh class="font-semibold"></span></div>` : ""}
  `;
}

function capNhatThangDoMatKhau(oInput) {
  const idThangDo = oInput.dataset.doManhMatKhau;
  const khung = idThangDo ? document.getElementById(idThangDo) : null;
  if (!khung) return;

  const giaTri = oInput.value;
  if (!giaTri) {
    khung.classList.add("hidden");
    khung.classList.remove("flex");
    return;
  }

  khung.classList.remove("hidden");
  khung.classList.add("flex");

  let diem = 0;
  if (giaTri.length >= 8) diem += 1;
  if (giaTri.length >= 10) diem += 1;
  if (/[A-Z]/.test(giaTri) && /[a-z]/.test(giaTri)) diem += 1;
  if (/\d/.test(giaTri)) diem += 1;
  if (/[^A-Za-z0-9]/.test(giaTri)) diem += 1;

  const thanhMau = khung.querySelector("[data-thanh-mau]");
  const nhan = khung.querySelector("[data-nhan-do-manh]");

  if (giaTri.length < 8 || diem <= 1) {
    thanhMau.style.width = "33%";
    thanhMau.className = "h-full transition-all duration-200 bg-red-500";
    nhan.textContent = "Yếu";
    nhan.className = "font-semibold text-red-400";
  } else if (diem <= 3) {
    thanhMau.style.width = "66%";
    thanhMau.className = "h-full transition-all duration-200 bg-amber-400";
    nhan.textContent = "Trung bình";
    nhan.className = "font-semibold text-amber-300";
  } else {
    thanhMau.style.width = "100%";
    thanhMau.className = "h-full transition-all duration-200 bg-emerald-400";
    nhan.textContent = "Mạnh";
    nhan.className = "font-semibold text-emerald-300";
  }
}

function moHopTaiKhoan(cheDo = "dang-nhap") {
  cheDoTaiKhoan = cheDo;
  clearInterval(boDemGuiOtp);
  oHopTaiKhoan.querySelector(".thong-bao-hop-thoai")?.remove();

  const tieuDe = {
    "dang-nhap": ["Đăng nhập", "Đăng nhập bằng tên tài khoản hoặc Gmail."],
    "dang-ky": [
      "Tạo tài khoản",
      "Nhập Gmail để nhận mã xác nhận và hoàn tất đăng ký.",
    ],
    "quen-mat-khau": [
      "Quên mật khẩu",
      "Nhập Gmail đã đăng ký để nhận mã khôi phục mật khẩu.",
    ],
    "doi-mat-khau": [
      "Đổi mật khẩu",
      "Nhập mật khẩu hiện tại và thiết lập mật khẩu mới (tối thiểu 8 ký tự).",
    ],
  }[cheDo] || ["Đăng nhập", ""];

  document.getElementById("tieuDeTaiKhoan").textContent = tieuDe[0];
  document.getElementById("moTaTaiKhoan").textContent = tieuDe[1];

  const oNhapGmailVaOtp = (idEmail, placeholderEmail) => `
    <div class="form-nhom">
      <label for="${idEmail}">Địa chỉ Gmail</label>
      <div style="display:flex;gap:8px;">
        <input
          id="${idEmail}"
          type="email"
          required
          maxlength="254"
          autocomplete="email"
          placeholder="${placeholderEmail}"
          style="flex:1;min-width:0;"
        >
        <button
          type="button"
          id="nutGuiMaOtp"
          class="nut-phu"
          style="white-space:nowrap;padding:0 12px;"
        >
          Gửi mã
        </button>
      </div>
    </div>
    <div class="form-nhom">
      <label for="maXacNhanEmail">Mã xác nhận Gmail (6 số)</label>
      <input
        id="maXacNhanEmail"
        type="text"
        inputmode="numeric"
        pattern="[0-9]{6}"
        maxlength="6"
        required
        placeholder="Nhập 6 chữ số gửi về Gmail"
      >
    </div>
  `;

  if (cheDo === "doi-mat-khau") {
    document.getElementById("formTaiKhoan").innerHTML = `
      <div class="form-nhom">${taoOInputMatKhau("matKhauCuHopThoai", "Mật khẩu hiện tại", "Nhập mật khẩu hiện tại", "current-password", 0)}</div>
      <div class="form-nhom">${taoOInputMatKhau("matKhauTaiKhoan", "Mật khẩu mới", "Ít nhất 8 ký tự", "new-password", 8, true)}</div>
      <div class="form-nhom">${taoOInputMatKhau("xacNhanMatKhau", "Nhập lại mật khẩu mới", "Nhập lại mật khẩu mới", "new-password")}</div>
      <button class="nut-chinh" type="submit">Lưu mật khẩu mới</button>
      <button class="nut-xem-tat-ca" type="button" data-dong-hop>Hủy bỏ</button>
    `;
  } else if (cheDo === "dang-ky") {
    document.getElementById("formTaiKhoan").innerHTML = `
      <div class="form-nhom">
        <label for="tenDangNhapMoi">Tên tài khoản</label>
        <input
          id="tenDangNhapMoi"
          required
          minlength="3"
          maxlength="32"
          pattern="[-A-Za-z0-9._]{3,32}"
          autocomplete="username"
          placeholder="Ví dụ: vuonxanh_01"
        >
        <small>3–32 ký tự: chữ không dấu, số, dấu chấm, gạch dưới hoặc gạch ngang.</small>
      </div>
      ${oNhapGmailVaOtp("emailDangKy", "Ví dụ: ten@gmail.com")}
      <div class="form-nhom">${taoOInputMatKhau("matKhauTaiKhoan", "Mật khẩu", "Ít nhất 8 ký tự", "new-password", 8, true)}</div>
      <div class="form-nhom">${taoOInputMatKhau("xacNhanMatKhau", "Nhập lại mật khẩu", "Nhập lại mật khẩu", "new-password")}</div>
      <button class="nut-chinh" type="submit">Đăng ký tài khoản</button>
      <button class="nut-xem-tat-ca" type="button" data-mo-che-do-tai-khoan="dang-nhap">Đã có tài khoản? Đăng nhập</button>
    `;
  } else if (cheDo === "quen-mat-khau") {
    document.getElementById("formTaiKhoan").innerHTML = `
      ${oNhapGmailVaOtp("emailQuenMatKhau", "Nhập Gmail đã dùng để đăng ký")}
      <div class="form-nhom">${taoOInputMatKhau("matKhauTaiKhoan", "Mật khẩu mới", "Ít nhất 8 ký tự", "new-password", 8, true)}</div>
      <div class="form-nhom">${taoOInputMatKhau("xacNhanMatKhau", "Nhập lại mật khẩu mới", "Nhập lại mật khẩu mới", "new-password")}</div>
      <button class="nut-chinh" type="submit">Đặt lại mật khẩu</button>
      <button class="nut-xem-tat-ca" type="button" data-mo-che-do-tai-khoan="dang-nhap">Quay lại đăng nhập</button>
    `;
  } else {
    document.getElementById("formTaiKhoan").innerHTML = `
      <div class="form-nhom">
        <label for="tenDangNhap">Tên tài khoản hoặc Gmail</label>
        <input
          id="tenDangNhap"
          required
          minlength="3"
          maxlength="254"
          autocomplete="username"
          placeholder="Nhập tên tài khoản hoặc Gmail"
        >
      </div>
      <div class="form-nhom">${taoOInputMatKhau("matKhauTaiKhoan", "Mật khẩu", "Mật khẩu của bạn", "current-password", 0)}</div>
      <div style="display:flex;justify-content:flex-end;">
        <button class="nut-xem-tat-ca" type="button" data-mo-che-do-tai-khoan="quen-mat-khau" style="font-size:13.2px;">Quên mật khẩu?</button>
      </div>
      <button class="nut-chinh" type="submit">Đăng nhập</button>
      <button class="nut-xem-tat-ca" type="button" data-mo-che-do-tai-khoan="dang-ky">Chưa có tài khoản? Tạo tài khoản</button>
    `;
  }

  oHopTaiKhoan.showModal();
  veIcon();
}

async function xuLyGuiMaOtp(nutGui) {
  const laQuenMatKhau = cheDoTaiKhoan === "quen-mat-khau";
  const oEmail = document.getElementById(
    laQuenMatKhau ? "emailQuenMatKhau" : "emailDangKy",
  );
  const email = oEmail?.value.trim() || "";

  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    hienThongBao("Vui lòng nhập địa chỉ Gmail hợp lệ trước khi gửi mã.");
    oEmail?.focus();
    return;
  }

  nutGui.disabled = true;
  const nhanGoc = nutGui.textContent;
  nutGui.textContent = "Đang gửi...";

  try {
    const phanHoi = await goiApi("/api/auth/send-otp", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email,
        mucDich: laQuenMatKhau ? "quen_mat_khau" : "dang_ky",
      }),
    });

    hienThongBao(phanHoi.message || "Đã gửi mã xác nhận về Gmail.");
    document.getElementById("maXacNhanEmail")?.focus();

    let giayConLai = 60;
    nutGui.textContent = `Gửi lại (${giayConLai}s)`;
    clearInterval(boDemGuiOtp);
    boDemGuiOtp = setInterval(() => {
      giayConLai -= 1;
      if (giayConLai <= 0) {
        clearInterval(boDemGuiOtp);
        nutGui.disabled = false;
        nutGui.textContent = nhanGoc;
      } else {
        nutGui.textContent = `Gửi lại (${giayConLai}s)`;
      }
    }, 1000);
  } catch (loi) {
    console.error("Không thể gửi mã OTP.", loi);
    hienThongBao(loi.message || "Không gửi được mã về Gmail.");
    nutGui.disabled = false;
    nutGui.textContent = nhanGoc;
  }
}

async function xuLyDangNhap(suKien) {
  suKien.preventDefault();

  const nutGui = suKien.submitter;
  if (nutGui) nutGui.disabled = true;

  try {
    const matKhau = document.getElementById("matKhauTaiKhoan")?.value || "";
    let endpoint = "/api/auth/login";
    let duLieuGui = {};

    if (cheDoTaiKhoan === "dang-ky") {
      endpoint = "/api/auth/register";
      const tenTaiKhoan = document
        .getElementById("tenDangNhapMoi")
        .value.trim();
      const email = document.getElementById("emailDangKy")?.value.trim() || "";
      const maXacNhan =
        document.getElementById("maXacNhanEmail")?.value.trim() || "";
      const xacNhanMatKhau =
        document.getElementById("xacNhanMatKhau")?.value || "";

      if (!/^[-a-zA-Z0-9._]{3,32}$/.test(tenTaiKhoan)) {
        hienThongBao(
          "Tên tài khoản dài 3–32 ký tự, chỉ gồm chữ không dấu, số, dấu chấm, gạch dưới hoặc gạch ngang.",
        );
        return;
      }
      if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        hienThongBao("Vui lòng nhập địa chỉ Gmail hợp lệ.");
        return;
      }
      if (!/^\d{6}$/.test(maXacNhan)) {
        hienThongBao("Vui lòng nhập đúng mã xác nhận 6 số từ Gmail.");
        return;
      }
      if (matKhau.length < 8) {
        hienThongBao("Mật khẩu phải có ít nhất 8 ký tự.");
        return;
      }
      if (matKhau !== xacNhanMatKhau) {
        hienThongBao("Mật khẩu nhập lại không khớp.");
        return;
      }
      duLieuGui = { tenTaiKhoan, email, maXacNhan, matKhau, xacNhanMatKhau };
    } else if (cheDoTaiKhoan === "quen-mat-khau") {
      endpoint = "/api/auth/reset-password";
      const email =
        document.getElementById("emailQuenMatKhau")?.value.trim() || "";
      const maXacNhan =
        document.getElementById("maXacNhanEmail")?.value.trim() || "";
      const xacNhanMatKhau =
        document.getElementById("xacNhanMatKhau")?.value || "";

      if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        hienThongBao("Vui lòng nhập địa chỉ Gmail hợp lệ.");
        return;
      }
      if (!/^\d{6}$/.test(maXacNhan)) {
        hienThongBao("Vui lòng nhập đúng mã xác nhận 6 số từ Gmail.");
        return;
      }
      if (matKhau.length < 8) {
        hienThongBao("Mật khẩu mới phải có ít nhất 8 ký tự.");
        return;
      }
      if (matKhau !== xacNhanMatKhau) {
        hienThongBao("Mật khẩu nhập lại không khớp.");
        return;
      }
      duLieuGui = { email, maXacNhan, matKhauMoi: matKhau, xacNhanMatKhau };
    } else if (cheDoTaiKhoan === "doi-mat-khau") {
      endpoint = "/api/auth/change-password";
      const matKhauCu =
        document.getElementById("matKhauCuHopThoai")?.value || "";
      const xacNhanMatKhau =
        document.getElementById("xacNhanMatKhau")?.value || "";

      if (!matKhauCu) {
        hienThongBao("Vui lòng nhập mật khẩu hiện tại.");
        return;
      }
      if (matKhau.length < 8) {
        hienThongBao("Mật khẩu mới phải có ít nhất 8 ký tự.");
        return;
      }
      if (matKhau !== xacNhanMatKhau) {
        hienThongBao("Mật khẩu mới nhập lại không khớp.");
        return;
      }
      duLieuGui = { matKhauCu, matKhauMoi: matKhau, xacNhanMatKhau };
    } else {
      const tenTaiKhoan = document.getElementById("tenDangNhap").value.trim();
      if (!tenTaiKhoan || !matKhau) {
        hienThongBao("Vui lòng nhập tên tài khoản (hoặc Gmail) và mật khẩu.");
        return;
      }
      duLieuGui = { tenTaiKhoan, matKhau };
    }

    const phanHoi = await goiApi(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(duLieuGui),
    });

    if (phanHoi.nguoiDung) {
      duLieuLuu.taiKhoan = phanHoi.nguoiDung;
      try {
        localStorage.setItem(
          KHOA_TAI_KHOAN_GAN_NHAT,
          phanHoi.nguoiDung.id || phanHoi.nguoiDung.tenTaiKhoan || "",
        );
      } catch {}
      duLieuLuu.donHang = [];
      daTaiDonHang = false;
      loiTaiDonHang = false;
      tokenCsrf = phanHoi.csrfToken;
      capNhatGiaoDienTaiKhoan();
      // Đồng bộ nạp và gộp giỏ hàng cho tài khoản vừa đăng nhập
      dongBoGioHangKhiDangNhap(phanHoi.nguoiDung);
      void taiPhuongThucThanhToan();
      void taiGoiYCaNhan();
    }

    clearInterval(boDemGuiOtp);
    oHopTaiKhoan.close();

    const laQuanTri = ["nhan_vien", "admin"].includes(
      duLieuLuu.taiKhoan?.vaiTro,
    );
    if (cheDoTaiKhoan !== "doi-mat-khau") {
      chuyenTrang(laQuanTri ? "quan-tri" : "cua-hang");
    }

    if (phanHoi.canhCaoNhanHang) {
      const { lanCanhCao, soLanKhongNhan, nguongKhoa } = phanHoi.canhCaoNhanHang;
      await hopNhanHang(
        `Cảnh cáo lần ${lanCanhCao}`,
        `Cửa hàng ghi nhận bạn đã không nhận hàng ${soLanKhongNhan} lần. ` +
          (soLanKhongNhan + 1 === nguongKhoa
            ? "Nếu bạn không nhận thêm một đơn, tài khoản sẽ bị khóa."
            : `Tài khoản sẽ bị khóa khi bạn không nhận hàng ${nguongKhoa} lần.`) +
          " Nếu có nhầm lẫn, vui lòng liên hệ cửa hàng.",
      );
      return;
    }
    hienThongBao(
      phanHoi.message ||
        (laQuanTri
          ? "Đăng nhập thành công. Đã mở trang quản trị."
          : "Đăng nhập thành công."),
    );
  } catch (loi) {
    if (loi.code === "account_locked") {
      await hopNhanHang("Không thể đăng nhập", loi.message);
      return;
    }
    console.error("Không thể xác thực tài khoản.", loi);
    hienThongBao(loi.message || "Thao tác thất bại.");
  } finally {
    if (nutGui && nutGui.isConnected) {
      nutGui.disabled = false;
    }
  }
}

// =============================================================================
// LUỒNG XỬ LÝ ĐẶT HÀNG (CHECKOUT & SUBMIT ORDER TO API)
// =============================================================================
async function xuLyDatHang(suKien) {
  // 1. Ngăn chặn hành vi gửi form mặc định làm reload trang
  suKien.preventDefault();
  if (dangTaoDonHang) return;

  // 2. Kiểm tra vai trò: Bắt buộc tài khoản khách hàng mới được phép đặt hàng
  if (!coQuyenUI("don_hang.tao")) {
    hienThongBao("Đăng nhập bằng tài khoản khách hàng để đặt hàng.");
    if (duLieuLuu.taiKhoan === null) moHopTaiKhoan("dang-nhap");
    return;
  }

  // 3. Kết nối các mặt hàng trong giỏ với danh mục sản phẩm để kiểm tra số lượng và tồn kho
  const cacMon = duLieuLuu.gioHang
    .map((mon) => ({
      ...mon,
      sanPham: duLieuLuu.sanPham.find((sp) => sp.MaSP === mon.MaSP),
    }))
    .filter((mon) => mon.sanPham);
  if (!cacMon.length) return hienThongBao("Giỏ hàng đang trống.");
  if (cacMon.some((mon) => mon.soLuong > mon.sanPham.Soluong))
    return hienThongBao("Một sản phẩm không còn đủ số lượng tồn.");

  // 4. Thu thập thông tin giao hàng và danh sách dòng hàng từ form
  const form = suKien.target;
  const nutDatHang = document.querySelector('button[form="formThanhToan"]');
  const duLieu = new FormData(form);

  //Lấy ô SĐT và chuẩn hóa chuỗi
  const oDienThoai = document.getElementById("dienThoaiNhanHang");
  const soDienThoai = (oDienThoai?.value || "")
    .trim()
    .replace(/[\s.-]/g, "")
    .replace(/^\+84/, "0");

  //Kiểm tra định dạng trước khi tạo payload và khóa nút
  if (!soDienThoai) {
    hienThongBao("Vui lòng nhập số điện thoại nhận hàng.");
    oDienThoai?.focus();
    return;
  }
  if (!/^0[35789]\d{8}$/.test(soDienThoai)) {
    hienThongBao(
      "Số điện thoại không hợp lệ (cần 10 số, bắt đầu bằng 03, 05, 07, 08 hoặc 09).",
    );
    oDienThoai?.focus();
    return;
  }

  if (trangThaiGiaoHang.viDo === null || trangThaiGiaoHang.kinhDo === null) {
    hienThongBao(
      "Vui lòng chọn vị trí giao hàng trên bản đồ để tính phí vận chuyển.",
    );
    moHopBanDoGiaoHang();
    return;
  }

  const donHang = {
    tenNguoiNhan: document.getElementById("tenNhanHang").value.trim(),
    soDienThoai,
    diaChiGiao: document.getElementById("diaChiNhanHang").value.trim(),
    viDo: trangThaiGiaoHang.viDo,
    kinhDo: trangThaiGiaoHang.kinhDo,
    diaChiBanDo: trangThaiGiaoHang.diaChiBanDo,
    phuongThucThanhToan: String(duLieu.get("phuongThuc") || ""),
    dongHang: cacMon.map((mon) => ({
      MaSP: mon.MaSP,
      SlBan: Number(mon.soLuong),
    })),
  };

  // 5. Khóa nút bấm và đổi trạng thái giao diện tránh việc bấm đặt trùng lặp
  dangTaoDonHang = true;
  if (nutDatHang) {
    nutDatHang.disabled = true;
    nutDatHang.textContent = "Đang tạo đơn hàng...";
  }

  let maDonDaTao = null;

  try {
    // 6. Gửi request POST /api/don-hang lên máy chủ để xác thực và lưu vào MySQL
    const phanHoi = await goiApi("/api/don-hang", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(donHang),
    });
    if (!phanHoi?.donHang?.MaHD) {
      throw new TypeError("Máy chủ không trả về mã đơn hàng hợp lệ.");
    }

    const maHD = phanHoi.donHang.MaHD;
    maDonDaTao = maHD;

    // Làm sạch giỏ hàng hiện tại và đánh dấu cần tải lại danh sách đơn hàng mới nhất
    duLieuLuu.gioHang = [];
    trangThaiGiaoHang.viDo = null;
    trangThaiGiaoHang.kinhDo = null;
    trangThaiGiaoHang.diaChiBanDo = "";
    trangThaiGiaoHang.ketQuaShip = null;
    huyBanDoGiaoHang();
    daTaiDonHang = false;
    trangDonHangKhach = 1;
    duLieuLuu.donHang = [
      phanHoi.donHang,
      ...(Array.isArray(duLieuLuu.donHang)
        ? duLieuLuu.donHang.filter((don) => don.MaHD !== maHD)
        : []),
    ];
    capNhatSoGio();
    luuDuLieu();
    // Tải lại danh sách sản phẩm để cập nhật tồn kho mới nhất từ máy chủ
    void taiSanPham();
    // Nếu chọn VNPay, tạo giao dịch rồi chuyển trình duyệt sang cổng thanh toán.
    if (donHang.phuongThucThanhToan === "vnpay") {
      const phanHoiThanhToan = await goiApi("/api/payment/vnpay/create", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ MaHD: maHD }),
      });

      const urlThanhToan = phanHoiThanhToan?.thanhToan?.urlThanhToan;
      if (
        typeof urlThanhToan !== "string" ||
        !urlThanhToan.startsWith("https://")
      ) {
        throw new TypeError(
          "Máy chủ không trả về URL thanh toán VNPay hợp lệ.",
        );
      }

      window.location.assign(urlThanhToan);
      return;
    }
    // COD và chuyển khoản thủ công tiếp tục dùng luồng cũ.
    chuyenTrang("don-hang");
    void taiDonHang(true);
    hienThongBao(`Đã tạo đơn hàng #${maHD}.`);
  } catch (loi) {
    console.error("Không thể hoàn tất đặt hàng.", loi);
    if (maDonDaTao) {
      chuyenTrang("don-hang");
      void taiDonHang(true);
      hienThongBao(
        `Đơn hàng #${maDonDaTao} đã được tạo nhưng chưa mở được VNPay. Bạn có thể bấm "Thanh toán lại" ở đây.`,
      );
    } else {
      hienThongBao(
        loi.message || "Không thể hoàn tất yêu cầu. Hãy kiểm tra lại đơn hàng.",
      );
    }
  } finally {
    // 8. Mở khóa nút bấm hoàn tất tiến trình
    dangTaoDonHang = false;
    if (form.isConnected && nutDatHang) {
      nutDatHang.disabled = false;
      nutDatHang.textContent = "Đặt hàng";
    }
  }
}

async function thanhToanLaiVnPay(maHD, nut) {
  if (nut) nut.disabled = true;
  try {
    const phanHoi = await goiApi("/api/payment/vnpay/create", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ MaHD: maHD }),
    });

    const url = phanHoi?.thanhToan?.urlThanhToan;
    if (typeof url !== "string" || !url.startsWith("https://")) {
      throw new TypeError("Máy chủ không trả về URL thanh toán VNPay hợp lệ.");
    }

    window.location.assign(url);
  } catch (loi) {
    console.error("Không thể thanh toán lại.", loi);
    hienThongBao(loi.message || "Không thể tạo lại giao dịch thanh toán.");
    if (nut && nut.isConnected) nut.disabled = false;
  }
}

function hienBaiViet(maBai) {
  const bai = duLieuLuu.benhCay.find((mon) => mon.ma === maBai);
  if (!bai) return;
  const sanPhamGoiY = bai.sanPham
    .map((ma) => duLieuLuu.sanPham.find((mon) => mon.MaSP === ma))
    .filter(Boolean);
  document.getElementById("noiDungBaiViet").innerHTML =
    `<div class="dau-hop"><div><span class="nhan-mua">${bai.loai}</span><h2 style="margin:9px 0 0;font-size:24px">${bai.ten}</h2></div><button class="nut-dong" data-dong-hop aria-label="Đóng"><i data-lucide="x"></i></button></div><img class="anh-benh" src="${bai.anh}" alt="${bai.ten}"><p style="color:var(--phu);line-height:1.65">${bai.moTa}</p><h3 style="font-size:18px">Thông tin tham khảo</h3><p style="font-size:15.6px;line-height:1.6">Theo dõi các dấu hiệu mới trên lá và thân, ghi nhận điều kiện tưới nước, ánh sáng và độ thông thoáng. Xử lý từng bước theo hướng dẫn của chuyên gia tại địa phương và thông tin trên nhãn sản phẩm.</p><div class="ghi-chu">${taoIcon("triangle-alert")} Nội dung này chỉ mang tính tham khảo, không xác nhận nguyên nhân hoặc khuyến nghị liều lượng sử dụng.</div><h3 style="font-size:18px;margin:17px 0 8px">Vật tư có thể tham khảo</h3>${sanPhamGoiY.length ? sanPhamGoiY.map((mon) => `<div class="dong-gio">${mon.anh ? `<img src="${mon.anh}" alt="">` : `<div class="anh-san-pham-trong" aria-hidden="true">${taoIcon("package")}</div>`}<div><h3>${mon.TenSP}</h3><small>${dinhDangTien(mon.Giaban)}</small></div><button class="them-gio" data-them-gio="${mon.MaSP}" aria-label="Thêm vào giỏ">${taoIcon("plus")}</button></div>`).join("") : `<div class="o-rong">${taoIcon("package-open")}<strong>Chưa có sản phẩm liên quan</strong></div>`}`;
  oHopBaiViet.showModal();
  veIcon();
}

async function hienChiTietSanPham(maSanPham) {
  try {
    const sanPham = await goiApi(
      `/api/san-pham/${encodeURIComponent(maSanPham)}`,
    );
    if (!sanPham || !sanPham.MaSP)
      throw new TypeError("API không trả về thông tin sản phẩm hợp lệ.");
    const anhSanPham = sanPham.anh
      ? `<img class="max-h-[380px] w-full object-contain" src="${thoatHTML(sanPham.anh)}" alt="${thoatHTML(sanPham.TenSP)}">`
      : `<div class="grid min-h-[300px] w-full place-items-center text-center text-emerald-300" role="img" aria-label="Chưa có ảnh sản phẩm"><div>${taoIcon(iconTheoDanhMuc(sanPham), "mx-auto h-12 w-12")}<small class="mt-3 block text-xs text-gray-400">Chưa có ảnh sản phẩm</small></div></div>`;
    const soLuongTon = Number(sanPham.Soluong || 0);
    const sanPhamCungDanhMuc = duLieuLuu.sanPham
      .filter(
        (sp) =>
          sp.MaSP !== sanPham.MaSP &&
          (sp.DanhMuc || "") === (sanPham.DanhMuc || ""),
      )
      .slice(0, 4);

    document.getElementById("noiDungChiTietSanPham").innerHTML =
      `<div class="flex flex-col gap-5">
      <header class="flex items-center justify-between gap-3 border-b border-[#3f493f]/60 pb-3"><nav aria-label="Breadcrumb" class="flex min-w-0 items-center gap-2 text-[13.2px] text-gray-500"><span>Cửa hàng</span><span>/</span><span class="truncate">${thoatHTML(sanPham.DanhMuc || "Sản phẩm")}</span></nav><button class="grid h-9 w-9 shrink-0 place-items-center rounded-lg border border-[#3f493f] text-gray-400 hover:bg-[#232c29] hover:text-white" data-dong-hop aria-label="Đóng"><span class="material-symbols-outlined">close</span></button></header>
      <div class="grid items-start gap-6 lg:grid-cols-12">
        <div class="flex flex-col gap-4 lg:col-span-6"><div class="relative flex min-h-[300px] items-center justify-center overflow-hidden rounded-xl border border-[#3f493f] bg-[#141d1a] p-5 sm:min-h-[380px]"><span class="absolute left-4 top-4 rounded bg-[#232c29] px-2.5 py-1 text-[12px] font-bold uppercase tracking-wider text-emerald-300">${thoatHTML(sanPham.DviTinh || "Sản phẩm")}</span>${anhSanPham}</div><div class="flex items-center justify-between gap-3 border-t border-[#3f493f]/60 pt-3 text-[12px] text-gray-500"><span class="flex items-center gap-1"><span class="material-symbols-outlined text-sm">image</span>Hình ảnh sản phẩm hiện có</span><span class="font-mono text-emerald-300">MÃ SP: ${thoatHTML(sanPham.MaSP)}</span></div>
          <div class="rounded-xl border border-[#3f493f] bg-[#18211e] p-4"><div class="flex items-start gap-3"><span class="grid h-9 w-9 shrink-0 place-items-center rounded-lg border border-amber-700/40 bg-amber-950/30 text-amber-300"><span class="material-symbols-outlined">info</span></span><div><strong class="text-xs text-gray-100">Thông tin chăm sóc cây</strong><p class="mt-1 text-[13.2px] leading-5 text-gray-400">Cẩm nang hiện là nội dung tham khảo; tính năng chẩn đoán tự động chưa được kết nối.</p><button class="mt-2 inline-flex items-center gap-1 text-[13.2px] font-semibold text-emerald-300 hover:text-emerald-200" data-xem="cam-nang">Mở cẩm nang ${taoIcon("arrow-right")}</button></div></div></div>
        </div>
        <section class="flex flex-col gap-4 lg:col-span-6"><div><div class="mb-2 flex flex-wrap items-center justify-between gap-2"><span class="inline-flex items-center gap-1 text-[12px] font-bold uppercase tracking-wider text-emerald-300"><span class="material-symbols-outlined text-sm">inventory_2</span>${thoatHTML(sanPham.TenNCC || "Nhà cung cấp chưa có thông tin")}</span><span class="font-mono text-[12px] text-gray-500">MÃ SP: ${thoatHTML(sanPham.MaSP)}</span></div><h1 class="text-2xl font-extrabold leading-tight tracking-tight text-white sm:text-3xl">${thoatHTML(sanPham.TenSP)}</h1><p class="mt-2 text-xs text-gray-400">${thoatHTML(sanPham.DanhMuc || "Chưa phân loại")}${sanPham.NhomDanhMuc ? ` <span class="text-gray-600">/</span> ${thoatHTML(sanPham.NhomDanhMuc)}` : ""}</p></div>
          <div class="rounded-xl border border-[#3f493f] bg-[#141d1a] p-4"><span class="text-[12px] font-bold uppercase tracking-wider text-gray-500">Giá bán</span><div class="mt-1 text-2xl font-extrabold text-emerald-300">${dinhDangTien(Number(sanPham.Giaban || 0))}</div></div>
          <div class="grid grid-cols-2 gap-3"><div class="rounded-lg border border-[#3f493f] bg-[#141d1a] p-3"><span class="text-[12px] text-gray-500">Đơn vị tính</span><strong class="mt-1 block text-xs text-gray-100">${thoatHTML(sanPham.DviTinh || "Chưa có thông tin")}</strong></div><div class="rounded-lg border border-[#3f493f] bg-[#141d1a] p-3"><span class="text-[12px] text-gray-500">Tình trạng kho</span><strong class="mt-1 block text-xs ${soLuongTon > 0 ? "text-emerald-300" : "text-red-300"}">${soLuongTon > 0 ? `Còn ${thoatHTML(sanPham.Soluong)}` : "Tạm hết hàng"}</strong></div><div class="col-span-2 rounded-lg border border-[#3f493f] bg-[#141d1a] p-3"><span class="text-[12px] text-gray-500">Nhà cung cấp</span><strong class="mt-1 block text-xs text-gray-100">${thoatHTML(sanPham.TenNCC || "Chưa có thông tin")}</strong></div></div>
          <div class="flex flex-col gap-3 sm:flex-row"><button class="inline-flex min-h-12 flex-1 items-center justify-center gap-2 rounded-lg bg-emerald-700 px-4 text-xs font-bold text-white transition-colors hover:bg-emerald-600 disabled:cursor-not-allowed disabled:opacity-50" data-them-gio="${thoatHTML(sanPham.MaSP)}" ${soLuongTon <= 0 ? "disabled" : ""}><span class="material-symbols-outlined">shopping_bag</span>Thêm vào giỏ</button><button class="inline-flex min-h-12 items-center justify-center gap-2 rounded-lg border border-[#3f493f] px-4 text-xs font-semibold text-gray-200 hover:bg-[#232c29]" data-dong-hop>Tiếp tục mua sắm</button></div>
          <p class="flex items-start gap-2 border-t border-[#3f493f]/60 pt-3 text-[12px] leading-5 text-gray-500"><span class="material-symbols-outlined text-sm">info</span>Thông tin hiển thị theo dữ liệu sản phẩm hiện có; không bao gồm đánh giá hoặc đặc tính chưa được cung cấp.</p>
        </section>
      </div>
      ${
        sanPhamCungDanhMuc.length
          ? `
        <section class="border-t border-[#3f493f]/60 pt-4">
          <h2 class="mb-3 text-sm font-bold text-white">Sản phẩm cùng danh mục (${thoatHTML(sanPham.DanhMuc)})</h2>
          <div class="grid grid-cols-2 gap-3 sm:grid-cols-4">
            ${sanPhamCungDanhMuc
              .map(
                (sp) => `
              <button type="button" data-chi-tiet="${thoatHTML(sp.MaSP)}" class="flex flex-col rounded-lg border border-[#3f493f] bg-[#141d1a] p-2.5 text-left transition-colors hover:border-emerald-500">
                <div class="mb-2 flex aspect-square w-full items-center justify-center rounded bg-[#07100d] p-2">
                  ${sp.anh ? `<img src="${thoatHTML(sp.anh)}" alt="" class="h-full w-full object-contain">` : `<span class="text-emerald-400">${taoIcon(iconTheoDanhMuc(sp))}</span>`}
                </div>
                <strong class="line-clamp-2 min-h-8 text-xs font-semibold text-gray-100">${thoatHTML(sp.TenSP)}</strong>
                <span class="mt-1 text-xs font-extrabold text-emerald-300">${dinhDangTien(sp.Giaban)}</span>
              </button>
            `,
              )
              .join("")}
          </div>
        </section>
      `
          : ""
      }
    </div>`;
    oHopChiTietSanPham.showModal();
    veIcon();
    if (trangHienTai === "cua-hang") {
      void ghiNhanLuotXemVaTaiGoiY(sanPham.MaSP);
    }
  } catch (loi) {
    console.error("Không thể tải chi tiết sản phẩm.", loi);
    hienThongBao(loi.message || "Không thể tải chi tiết sản phẩm.");
  }
}

document.addEventListener("click", async (suKien) => {
  const nutNhanDienCay = suKien.target.closest("#nutNhanDienCay");
  if (nutNhanDienCay) {
    if (!tepAnhCayDaChon) {
      hienThongBao("Vui lòng chọn ảnh trước.");
      return;
    }

    nutNhanDienCay.disabled = true;
    nutNhanDienCay.innerHTML = "Đang phân tích...";

    try {
      const formData = new FormData();
      formData.append("anh", tepAnhCayDaChon);

      const ketQua = await goiApi("/api/nhan-dien", {
        method: "POST",
        body: formData,
      });

      const noiDungTaiAnh = document.getElementById("noiDungTaiAnh");
      if (noiDungTaiAnh) {
        document.getElementById("ketQuaNhanDienCay")?.remove();
        document.getElementById("sanPhamGoiYTuAI")?.remove();
        const loaiCayHienThi = ketQua.loaiCayHienThi || ketQua.loaiCay;
        const tinhTrangHienThi = ketQua.tinhTrangHienThi || ketQua.tinhTrang;
        const doTinCayLoaiCay =
          ketQua.doTinCayLoaiCay == null
            ? null
            : Number(ketQua.doTinCayLoaiCay) * 100;
        const doTinCayTinhTrang =
          ketQua.doTinCayTinhTrang == null
            ? null
            : Number(ketQua.doTinCayTinhTrang) * 100;
        const hienThiDoTinCayLoaiCay =
          doTinCayLoaiCay != null && Number.isFinite(doTinCayLoaiCay)
            ? `<strong class="mt-1 block text-white">Độ tin cậy loại cây: ${doTinCayLoaiCay.toFixed(2)}%</strong>`
            : "";
        const hienThiDoTinCayTinhTrang =
          doTinCayTinhTrang != null && Number.isFinite(doTinCayTinhTrang)
            ? `<strong class="mt-1 block text-emerald-300">Độ tin cậy tình trạng: ${doTinCayTinhTrang.toFixed(2)}%</strong>`
            : "";
        noiDungTaiAnh.insertAdjacentHTML(
          "beforeend",
          `<div id="ketQuaNhanDienCay" class="mt-4 rounded-lg border border-emerald-700/50 bg-emerald-950/30 p-3 text-left"><strong class="block text-white">Loại cây: ${thoatHTML(loaiCayHienThi)}</strong>${hienThiDoTinCayLoaiCay}<strong class="mt-1 block text-emerald-300">Tình trạng: ${thoatHTML(tinhTrangHienThi)}</strong>${hienThiDoTinCayTinhTrang}</div>`,
        );

        const sanPhamGoiY = Array.isArray(ketQua.sanPhamGoiY)
          ? ketQua.sanPhamGoiY
          : [];

        if (sanPhamGoiY.length > 0) {
          noiDungTaiAnh.insertAdjacentHTML(
            "beforeend",
            `<div id="sanPhamGoiYTuAI" class="mt-3 w-full text-left"><strong class="mb-2 block text-sm text-white">Thuốc/gợi ý phù hợp</strong><div class="grid gap-2 sm:grid-cols-2">${sanPhamGoiY
              .map(
                (sanPham) => `
              <article class="flex items-center gap-3 rounded-lg border border-[#3f493f] bg-[#141d1a] p-3">
                ${
                  sanPham.anh
                    ? `<img class="h-14 w-14 rounded-md object-cover" src="${thoatHTML(sanPham.anh)}" alt="${thoatHTML(sanPham.TenSP)}">`
                    : `<span class="grid h-14 w-14 place-items-center rounded-md bg-[#232c29] text-emerald-400">${taoIcon("package")}</span>`
                }
                <div class="min-w-0">
                  <strong class="block truncate text-xs text-white">${thoatHTML(sanPham.TenSP)}</strong>
                  <span class="mt-1 block text-xs font-bold text-emerald-300">${dinhDangTien(sanPham.Giaban)}</span>
                  <span class="mt-1 block text-[11px] text-gray-400">Còn ${Number(sanPham.Soluong || 0)} ${thoatHTML(sanPham.DviTinh)}</span>
                </div>
              </article>`,
              )
              .join("")}</div></div>`,
          );
        } else if (ketQua.thongTinBenh === null) {
          noiDungTaiAnh.insertAdjacentHTML(
            "beforeend",
            `<div id="sanPhamGoiYTuAI" class="mt-3 rounded-lg border border-[#3f493f] p-3 text-left text-xs text-gray-400">Không tìm thấy sản phẩm phù hợp trong bảng gợi ý bệnh.</div>`,
          );
        }
        veIcon();
      }
      hienThongBao("Đã phân tích ảnh thành công.");
    } catch (loi) {
      console.error("Không thể phân tích ảnh.", loi);
      hienThongBao(loi.message || "Không thể phân tích ảnh.");
    } finally {
      nutNhanDienCay.disabled = false;
      nutNhanDienCay.innerHTML = `${taoIcon("search")} Phân tích lại`;
      veIcon();
    }
    return;
  }

  const nutCapNhatTrangThai = suKien.target.closest(
    "[data-cap-nhat-trang-thai]",
  );
  if (nutCapNhatTrangThai) {
    const maHD = nutCapNhatTrangThai.dataset.capNhatTrangThai;
    const trangThai = nutCapNhatTrangThai
      .closest("tr")
      ?.querySelector("[data-chon-trang-thai]")?.value;
    if (!trangThai) return;
    if (
      trangThai === "da_hoan_hang" &&
      !window.confirm(
        "Chỉ xác nhận đã hoàn hàng khi cửa hàng đã nhận lại sản phẩm. Tồn kho sẽ được cộng lại.",
      )
    ) {
      return;
    }
    if (
      trangThai === "da_huy" &&
      !window.confirm("Hủy đơn hàng và hoàn lại số lượng vào tồn kho?")
    ) {
      return;
    }
    if (trangThai === "giao_that_bai") {
      const lyDoGiaoThatBai = await hopNhanHang(
        `Giao hàng thất bại · #${maHD}`,
        "Chỉ tính vi phạm khi đã xác nhận khách không nhận hàng. Lần thứ 5 sẽ khóa tài khoản.",
        [
          ["khach_khong_nhan", "Khách không nhận hàng (+1 lần)"],
          ["khac", "Lý do khác (không tính vi phạm)"],
          ["", "Quay lại"],
        ],
      );
      if (lyDoGiaoThatBai) {
        await capNhatDonHangQuanTri(maHD, { trangThai, lyDoGiaoThatBai });
      }
      return;
    }
    await capNhatDonHangQuanTri(maHD, { trangThai });
    return;
  }
  const nutCapNhatThanhToan = suKien.target.closest(
    "[data-cap-nhat-thanh-toan]",
  );
  if (nutCapNhatThanhToan) {
    const trangThaiThanhToan = nutCapNhatThanhToan.dataset.trangThaiThanhToan;
    const thongDiep =
      trangThaiThanhToan === "da_hoan_tien"
        ? "Xác nhận cửa hàng đã thực hiện hoàn tiền cho khách?"
        : "Xác nhận cửa hàng đã đối soát khoản chuyển khoản này?";
    if (!window.confirm(thongDiep)) return;
    await capNhatDonHangQuanTri(nutCapNhatThanhToan.dataset.capNhatThanhToan, {
      trangThaiThanhToan,
    });
    return;
  }
  const nutThuLaiChiTietDonHang = suKien.target.closest(
    "[data-thu-lai-chi-tiet-don-hang]",
  );
  if (nutThuLaiChiTietDonHang) {
    const theDon = nutThuLaiChiTietDonHang.closest("[data-order-card]");
    await taiChiTietDonHang(theDon);
    return;
  }
  const nutChiTietDonHang = suKien.target.closest(
    "[data-xem-chi-tiet-don-hang]",
  );
  if (nutChiTietDonHang) {
    const theDon = nutChiTietDonHang.closest("[data-order-card]");
    const noiDung = theDon?.querySelector("[data-order-detail-panel]");
    if (!theDon || !noiDung) return;

    const dangMo = nutChiTietDonHang.getAttribute("aria-expanded") === "true";
    noiDung.hidden = dangMo;
    nutChiTietDonHang.setAttribute("aria-expanded", String(!dangMo));
    if (!dangMo && noiDung.dataset.loaded !== "true") {
      await taiChiTietDonHang(theDon);
    }
    return;
  }
  const nutHuyDonHang = suKien.target.closest("[data-huy-don-hang]");
  if (nutHuyDonHang) {
    if (
      nutHuyDonHang.disabled ||
      nutHuyDonHang.dataset.khongTheHuy === "1" ||
      nutHuyDonHang.getAttribute("aria-disabled") === "true"
    ) {
      hienThongBao("Đơn đang giao không thể tự hủy.");
      return;
    }
    const maHD = nutHuyDonHang.dataset.huyDonHang;
    if (!window.confirm(`Hủy đơn hàng #${maHD}?`)) return;
    try {
      await goiApi(`/api/don-hang/${encodeURIComponent(maHD)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ trangThai: "da_huy" }),
      });
      await taiDonHang(true);
      hienThongBao(`Đã hủy đơn hàng #${maHD}.`);
    } catch (loi) {
      console.error(`Không thể hủy đơn hàng ${maHD}.`, loi);
      hienThongBao(loi.message || "Không thể hủy đơn hàng.");
    }
    return;
  }
  const nutTrangHoaDonQuanTri = suKien.target.closest(
    "[data-trang-hoa-don-quan-tri]",
  );
  if (nutTrangHoaDonQuanTri && !nutTrangHoaDonQuanTri.disabled) {
    trangHoaDonQuanTri = Number(
      nutTrangHoaDonQuanTri.dataset.trangHoaDonQuanTri,
    );
    apDungBoLocQuanTri();
    return;
  }
  const nutTrangDonHangKhach = suKien.target.closest(
    "[data-trang-don-hang-khach]",
  );
  if (nutTrangDonHangKhach && !nutTrangDonHangKhach.disabled) {
    trangDonHangKhach = Number(nutTrangDonHangKhach.dataset.trangDonHangKhach);
    veDonHang();
    veIcon();
    window.scrollTo({ top: 0, behavior: "smooth" });
    return;
  }
  if (suKien.target.closest("[data-tai-don-hang]")) {
    await taiDonHang(true);
    return;
  }
  const nutThanhToanLai = suKien.target.closest("[data-thanh-toan-lai]");
  if (nutThanhToanLai) {
    await thanhToanLaiVnPay(
      nutThanhToanLai.dataset.thanhToanLai,
      nutThanhToanLai,
    );
    return;
  }
  if (suKien.target.closest("#nutXoaNhanhTimKiem")) {
    oTimKiem.value = "";
    capNhatNutXoaTimKiem();
    dongGoiYTimKiem();
    if (boLocHienTai.tuKhoa) {
      boLocHienTai.tuKhoa = "";
      trangSanPham = 1;
      veCuaHang();
      veIcon();
    }
    oTimKiem.focus();
    return;
  }
  const nutGoiY = suKien.target.closest("[data-chon-goi-y]");
  if (nutGoiY) {
    dongGoiYTimKiem();
    return void hienChiTietSanPham(nutGoiY.dataset.chonGoiY);
  }
  if (!suKien.target.closest("#formTimKiem")) {
    dongGoiYTimKiem();
  }
  if (suKien.target.closest("#nutLocYeuThich")) {
    boLocHienTai.chiYeuThich = !boLocHienTai.chiYeuThich;
    trangSanPham = 1;
    veCuaHang();
    veIcon();
    return;
  }
  if (suKien.target.closest("#nutApDungGiaCuaHang")) {
    boLocHienTai.khoangGia = "";
    boLocHienTai.giaTu =
      document.getElementById("locGiaTuCuaHang")?.value.trim() || "";
    boLocHienTai.giaDen =
      document.getElementById("locGiaDenCuaHang")?.value.trim() || "";
    trangSanPham = 1;
    veCuaHang();
    veIcon();
    return;
  }
  const nutTrangSanPham = suKien.target.closest("[data-trang-san-pham]");
  if (nutTrangSanPham && !nutTrangSanPham.disabled) {
    trangSanPham = Number(nutTrangSanPham.dataset.trangSanPham);
    veCuaHang();
    veIcon();
    duaSanPhamLenDau();
    return;
  }
  const nutMoDanhMuc = suKien.target.closest("#nutMoDanhMuc");
  if (nutMoDanhMuc) {
    menuDanhMucDangMo = !menuDanhMucDangMo;
    document
      .getElementById("menuDanhMuc")
      .classList.toggle("an", !menuDanhMucDangMo);
    nutMoDanhMuc.setAttribute("aria-expanded", String(menuDanhMucDangMo));
    return;
  }
  const nutDanhMucCha = suKien.target.closest("[data-mo-danh-muc]");
  if (nutDanhMucCha) {
    const tenDanhMuc = nutDanhMucCha.dataset.moDanhMuc;
    menuDanhMucDangMo = !(menuDanhMucDangMo && danhMucDangMo === tenDanhMuc);
    danhMucDangMo = tenDanhMuc;
    veCuaHang();
    veIcon();
    return;
  }
  const nutChonDanhMuc = suKien.target.closest("[data-chon-danh-muc]");
  if (nutChonDanhMuc) {
    boLocHienTai.danhMuc = nutChonDanhMuc.dataset.chonDanhMuc;
    boLocHienTai.nhomDanhMuc = "";
    boLocHienTai.chiYeuThich = false;
    trangSanPham = 1;
    menuDanhMucDangMo = false;
    veCuaHang();
    veIcon();
    return;
  }
  const nutChonNhomDanhMuc = suKien.target.closest("[data-chon-nhom-danh-muc]");
  if (nutChonNhomDanhMuc) {
    boLocHienTai.danhMuc = nutChonNhomDanhMuc.dataset.danhMucCha;
    boLocHienTai.nhomDanhMuc = nutChonNhomDanhMuc.dataset.chonNhomDanhMuc;
    boLocHienTai.chiYeuThich = false;
    trangSanPham = 1;
    danhMucDangMo = boLocHienTai.danhMuc;
    menuDanhMucDangMo = false;
    veCuaHang();
    veIcon();
    return;
  }
  if (suKien.target.closest("[data-xoa-loc-danh-muc], [data-xoa-bo-loc]")) {
    boLocHienTai = {
      tuKhoa: "",
      danhMuc: "",
      nhomDanhMuc: "",
      nhaCungCap: "",
      khoangGia: "",
      giaTu: "",
      giaDen: "",
      chiConHang: false,
      chiYeuThich: false,
    };
    thuTuSapXep = "mac-dinh";
    oTimKiem.value = "";
    capNhatNutXoaTimKiem();
    trangSanPham = 1;
    menuDanhMucDangMo = false;
    veCuaHang();
    veIcon();
    return;
  }
  if (!suKien.target.closest("[data-cua-hang-danh-muc]") && menuDanhMucDangMo) {
    menuDanhMucDangMo = false;
    document
      .querySelectorAll("[data-cua-hang-danh-muc] .danh-muc-nhom")
      .forEach((menu) => menu.remove());
    document
      .querySelectorAll("[data-cua-hang-danh-muc] [data-mo-danh-muc]")
      .forEach((nut) => {
        nut.setAttribute("aria-expanded", "false");
        nut.innerHTML = taoIcon("chevron-right");
      });
  }
  const nutTrang = suKien.target.closest("[data-xem]");
  if (nutTrang) {
    nutTrang.closest("dialog[open]")?.close();
    return chuyenTrang(nutTrang.dataset.xem);
  }
  const nutChiTiet = suKien.target.closest("[data-chi-tiet]");
  if (
    nutChiTiet &&
    (!nutChiTiet.matches("article") || !suKien.target.closest("button"))
  ) {
    return void hienChiTietSanPham(nutChiTiet.dataset.chiTiet);
  }
  const nutThem = suKien.target.closest("[data-them-gio]");
  if (nutThem) return themVaoGio(nutThem.dataset.themGio);
  const nutThich = suKien.target.closest("[data-thich]");
  if (nutThich) {
    const maSanPham = nutThich.dataset.thich;
    const daThich = duLieuLuu.yeuThich.includes(maSanPham);
    duLieuLuu.yeuThich = daThich
      ? duLieuLuu.yeuThich.filter((ma) => ma !== maSanPham)
      : [...duLieuLuu.yeuThich, maSanPham];
    luuDuLieu();
    veCuaHang();
    veIcon();
    hienThongBao(
      daThich
        ? "Đã bỏ khỏi danh sách yêu thích."
        : "Đã thêm vào danh sách yêu thích.",
    );
    return;
  }
  if (suKien.target.closest("#nutMoGio, #nutGioDiDong")) return moGioHang();
  if (suKien.target.closest("#nutDongGio, #lopPhu")) return dongGioHang();
  if (suKien.target.closest("[data-giam-gio]"))
    return capNhatSoLuongGio(
      suKien.target.closest("[data-giam-gio]").dataset.giamGio,
      -1,
    );
  if (suKien.target.closest("[data-tang-gio]"))
    return capNhatSoLuongGio(
      suKien.target.closest("[data-tang-gio]").dataset.tangGio,
      1,
    );
  if (suKien.target.closest("[data-bo-gio]")) {
    duLieuLuu.gioHang = duLieuLuu.gioHang.filter(
      (mon) =>
        mon.MaSP !== suKien.target.closest("[data-bo-gio]").dataset.boGio,
    );
    luuDuLieu();
    return capNhatHienThiGioHang();
  }
  if (suKien.target.closest("[data-mo-ban-do-giao-hang]")) {
    moHopBanDoGiaoHang();
    return;
  }
  if (
    suKien.target.closest("[data-dong-ban-do-giao-hang]") ||
    suKien.target.id === "hopBanDoGiaoHang"
  ) {
    dongHopBanDoGiaoHang();
    return;
  }
  if (suKien.target.closest("[data-tim-dia-chi-ban-do]")) {
    await timDiaChiTrenBanDo();
    return;
  }
  const nutChonToaDo = suKien.target.closest("[data-chon-toa-do]");
  if (nutChonToaDo) {
    const khungGoiY = document.getElementById("goiYDiaChiBanDo");
    if (khungGoiY) khungGoiY.hidden = true;
    await capNhatViTriGhim(
      Number(nutChonToaDo.dataset.lat),
      Number(nutChonToaDo.dataset.lng),
      nutChonToaDo.dataset.diaChi || null,
    );
    return;
  }
  const nutTab = suKien.target.closest("[data-tab-quan-tri]");
  if (nutTab) {
    tabQuanTri = nutTab.dataset.tabQuanTri;
    if (tabQuanTri === "nhat-ky") taiNhatKy();
    if (tabQuanTri === "nha-cung-cap") void taiNhaCungCapQuanTri();
    return veQuanTri();
  }
  if (suKien.target.closest("[data-lam-moi-ncc]")) {
    await taiNhaCungCapQuanTri(true);
    veQuanTri();
    return;
  }
  if (suKien.target.closest("#nutThemNhaCungCap")) {
    if (!coQuyenUI("nha_cung_cap.them")) {
      hienThongBao("Tài khoản không có quyền thêm nhà cung cấp.");
      return;
    }
    maNhaCungCapDangSua = "";
    maNhaCungCapGoiY = tinhMaNhaCungCapGoiYCucBo();
    void taiMaNhaCungCapGoiY();
    return veQuanTri();
  }
  const nutSuaNCC = suKien.target.closest("[data-sua-nha-cung-cap]");
  if (nutSuaNCC) {
    if (!coQuyenUI("nha_cung_cap.sua")) {
      hienThongBao("Tài khoản không có quyền sửa nhà cung cấp.");
      return;
    }
    maNhaCungCapDangSua = nutSuaNCC.dataset.suaNhaCungCap;
    return veQuanTri();
  }
  if (suKien.target.closest("[data-dong-nha-cung-cap], #nutHuyNhaCungCap")) {
    maNhaCungCapDangSua = null;
    if (oHopNhaCungCap?.open) oHopNhaCungCap.close();
    return veQuanTri();
  }
  if (suKien.target.closest("#nutXoaAnhSanPhamTam")) {
    donDepAnhSanPhamTam();
    const oInput = document.getElementById("tepAnhSanPham");
    if (oInput) oInput.value = "";
    const xemTruoc = document.getElementById("xemTruocAnhSanPham");
    const sanPham = duLieuLuu.sanPham.find(
      (mon) => String(mon.MaSP) === maSanPhamDangSua,
    );
    if (xemTruoc) {
      xemTruoc.innerHTML = sanPham?.anh
        ? `<img src="${thoatHTML(sanPham.anh)}" alt="Xem trước ảnh sản phẩm" class="h-full w-full object-cover">`
        : '<span class="material-symbols-outlined text-2xl">image</span>';
    }
    const tenTep = document.getElementById("tenTepAnhSanPham");
    if (tenTep)
      tenTep.textContent = "Hỗ trợ JPG, PNG, WEBP, GIF — tối đa 5 MB.";
    suKien.target.closest("#nutXoaAnhSanPhamTam")?.remove();
    return;
  }
  if (suKien.target.closest("[data-lam-moi-san-pham]")) {
    dangTaiSanPham = true;
    loiTaiSanPham = false;
    veQuanTri();
    await taiSanPham();
    return;
  }
  if (suKien.target.closest("#nutThemSanPham")) {
    if (!coQuyenUI("san_pham.them")) {
      hienThongBao("Tài khoản không có quyền thêm sản phẩm.");
      return;
    }
    donDepAnhSanPhamTam();
    maSanPhamGoiY = tinhMaSanPhamGoiYCucBo();
    void taiNhaCungCapQuanTri();
    void taiMaSanPhamGoiY();
    maSanPhamDangSua = "";
    return veQuanTri();
  }
  if (suKien.target.closest("[data-dong-san-pham], #nutHuySanPham")) {
    donDepAnhSanPhamTam();
    maSanPhamDangSua = null;
    if (oHopSanPham?.open) oHopSanPham.close();
    return veQuanTri();
  }
  const nutSuaSanPham = suKien.target.closest("[data-sua-san-pham]");
  if (nutSuaSanPham) {
    if (!coQuyenUI("san_pham.sua")) {
      hienThongBao("Tài khoản không có quyền sửa sản phẩm.");
      return;
    }
    donDepAnhSanPhamTam();
    void taiNhaCungCapQuanTri();
    maSanPhamDangSua = nutSuaSanPham.dataset.suaSanPham;
    return veQuanTri();
  }
  const nutXoaSanPham = suKien.target.closest("[data-xoa-san-pham]");
  if (nutXoaSanPham) {
    const maSP = nutXoaSanPham.dataset.xoaSanPham;
    if (!coQuyenUI("san_pham.xoa")) {
      hienThongBao("Chỉ quản trị viên mới được xóa vĩnh viễn sản phẩm.");
      return;
    }
    if (
      !window.confirm(`Xóa sản phẩm ${maSP}? Thao tác này không thể hoàn tác.`)
    )
      return;
    try {
      await goiApi(`/api/san-pham/${encodeURIComponent(maSP)}`, {
        method: "DELETE",
      });
      duLieuLuu.gioHang = duLieuLuu.gioHang.filter((mon) => mon.MaSP !== maSP);
      maSanPhamDangSua = null;
      dangTaiSanPham = true;
      await taiSanPham();
      hienThongBao("Đã xóa sản phẩm khỏi kho.");
    } catch (loi) {
      console.error("Không thể xóa sản phẩm.", loi);
      hienThongBao(loi.message || "Không thể xóa sản phẩm.");
    }
    return;
  }
  const nutAnSanPham = suKien.target.closest(
    "[data-an-san-pham], [data-khoi-phuc-san-pham]",
  );
  if (nutAnSanPham) {
    const khoiPhuc = nutAnSanPham.hasAttribute("data-khoi-phuc-san-pham");
    const maSP = khoiPhuc
      ? nutAnSanPham.dataset.khoiPhucSanPham
      : nutAnSanPham.dataset.anSanPham;
    try {
      await goiApi(
        `/api/san-pham/${encodeURIComponent(maSP)}/${khoiPhuc ? "khoi-phuc" : "an"}`,
        { method: "POST" },
      );
      dangTaiSanPham = true;
      await taiSanPham();
      hienThongBao(
        khoiPhuc ? "Đã khôi phục sản phẩm." : "Đã ẩn sản phẩm khỏi cửa hàng.",
      );
    } catch (loi) {
      hienThongBao(loi.message || "Không thể cập nhật sản phẩm.");
    }
    return;
  }
  const nutKhoaTaiKhoan = suKien.target.closest("[data-khoa-tai-khoan]");
  if (nutKhoaTaiKhoan) {
    const hoatDong = nutKhoaTaiKhoan.dataset.hoatDong === "1";
    const maTK = nutKhoaTaiKhoan.dataset.khoaTaiKhoan;
    const tenTK = nutKhoaTaiKhoan.dataset.tenTk || maTK;
    const soLanKhongNhan = Number(nutKhoaTaiKhoan.dataset.soLanKhongNhan || 0);
    const nguongKhoa = Number(nutKhoaTaiKhoan.dataset.nguongKhoa || 5);

    const duLieuGui = { hoatDong };
    if (hoatDong) {
      if (!window.confirm(`Mở khóa tài khoản ${tenTK} (${maTK}) và đặt lại số lần không nhận hàng về 0?`)) return;
    } else {
      const lyDoGoiY =
        soLanKhongNhan >= nguongKhoa
          ? `Không nhận hàng ${soLanKhongNhan} lần (giao hàng thất bại).`
          : "Vi phạm quy định sử dụng tài khoản.";
      const lyDoNhap = window.prompt(
        `Nhập lý do khóa tài khoản ${tenTK} (${maTK}). Khách sẽ đọc được lý do này.`,
        lyDoGoiY,
      );
      if (lyDoNhap === null) return;
      const lyDoKhoa = lyDoNhap.trim();
      if (lyDoKhoa.length < 3 || lyDoKhoa.length > 255) {
        hienThongBao("Vui lòng nhập lý do khóa tài khoản (3–255 ký tự).");
        return;
      }
      duLieuGui.lyDoKhoa = lyDoKhoa;
    }

    try {
      const ketQua = await goiApi(`/api/tai-khoan/${encodeURIComponent(maTK)}/trang-thai`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(duLieuGui),
      });
      hienThongBao(hoatDong ? "Đã mở khóa tài khoản." : `Đã khóa tài khoản. ${moTaThuKhoa(ketQua.trangThaiThu)}`);
    } catch (loi) {
      hienThongBao(loi.message || "Không thể cập nhật tài khoản.");
    }
    await lamMoiDuLieuQuanTri();
    return;
  }
  const nutDoiNguoi = suKien.target.closest("[data-doi-nguoi-dung]");
  if (nutDoiNguoi) {
    const nguoiDung = duLieuLuu.nguoiDung.find(
      (mon) => mon.ma === nutDoiNguoi.dataset.doiNguoiDung,
    );
    if (nguoiDung)
      nguoiDung.trangThai =
        nguoiDung.trangThai === "Hoạt động" ? "Tạm khóa" : "Hoạt động";
    luuDuLieu();
    return veQuanTri();
  }
  const nutDocBai = suKien.target.closest("[data-doc-bai]");
  if (nutDocBai) return hienBaiViet(nutDocBai.dataset.docBai);
  if (suKien.target.closest("[data-dong-hop]")) {
    oHopTaiKhoan.close();
    oHopBaiViet.close();
    oHopChiTietSanPham.close();
  }
  if (suKien.target.closest("#nutDangXuat, [data-admin-logout]")) {
    try {
      const phanHoi = await goiApi("/api/auth/logout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: "{}",
      });
      tokenCsrf = phanHoi.csrfToken;
      duLieuLuu.taiKhoan = null;
      try {
        localStorage.removeItem(KHOA_TAI_KHOAN_GAN_NHAT);
      } catch {}
      // Chuyển sang giỏ hàng khách
      dongBoGioHangKhiDangXuat();
      void taiPhuongThucThanhToan();
      duLieuLuu.donHang = [];
      daTaiDonHang = false;
      capNhatGiaoDienTaiKhoan();
      if (vaiTroYeuCau) {
        window.location.assign("/index.html");
        return;
      }
      chuyenTrang("cua-hang");
      void taiGoiYCaNhan();
      hienThongBao("Đã đăng xuất.");
    } catch (loi) {
      console.error("Không thể đăng xuất.", loi);
      hienThongBao(loi.message || "Không thể đăng xuất.");
    }
    return;
  }
  const nutBatTatMatKhau = suKien.target.closest("[data-bat-tat-mat-khau]");
  if (nutBatTatMatKhau) {
    const oInput = document.getElementById(
      nutBatTatMatKhau.dataset.batTatMatKhau,
    );
    if (oInput) {
      const dangAn = oInput.type === "password";
      oInput.type = dangAn ? "text" : "password";
      nutBatTatMatKhau.setAttribute(
        "aria-label",
        dangAn ? "Ẩn mật khẩu" : "Hiện mật khẩu",
      );
      nutBatTatMatKhau.innerHTML = taoIcon(dangAn ? "eye-off" : "eye");
      veIcon();
    }
    return;
  }
  const nutGuiMaOtp = suKien.target.closest("#nutGuiMaOtp");
  if (nutGuiMaOtp) return void xuLyGuiMaOtp(nutGuiMaOtp);
  const nutCheDo = suKien.target.closest("[data-mo-che-do-tai-khoan]");
  if (nutCheDo) return moHopTaiKhoan(nutCheDo.dataset.moCheDoTaiKhoan);
  if (suKien.target.closest("#nutMoDangNhap"))
    return moHopTaiKhoan("dang-nhap");
  if (suKien.target.closest("#nutMoDangKy")) return moHopTaiKhoan("dang-ky");
  if (suKien.target.closest("#nutTaiKhoan"))
    return duLieuLuu.taiKhoan
      ? chuyenTrang("tai-khoan")
      : moHopTaiKhoan("dang-nhap");
  if (suKien.target.closest("[data-xuong]")) duaSanPhamLenDau();
});

document.addEventListener("change", (suKien) => {
  if (suKien.target.id === "locNhaCungCapCuaHang") {
    boLocHienTai.nhaCungCap = suKien.target.value;
    trangSanPham = 1;
    veCuaHang();
    veIcon();
    return;
  }
  if (suKien.target.id === "locKhoangGiaCuaHang") {
    boLocHienTai.khoangGia = suKien.target.value;
    boLocHienTai.giaTu = "";
    boLocHienTai.giaDen = "";
    trangSanPham = 1;
    veCuaHang();
    veIcon();
    return;
  }
  if (suKien.target.id === "locChiConHangCuaHang") {
    boLocHienTai.chiConHang = suKien.target.checked;
    trangSanPham = 1;
    veCuaHang();
    veIcon();
    return;
  }
  if (suKien.target.id === "sapXepSanPham") {
    thuTuSapXep = suKien.target.value;
    trangSanPham = 1;
    veCuaHang();
    veIcon();
    return;
  }
  if (suKien.target.id === "tepAnhSanPham") {
    const tep = suKien.target.files?.[0];
    if (!tep) return;
    if (
      !["image/jpeg", "image/png", "image/webp", "image/gif"].includes(
        tep.type,
      ) ||
      tep.size > 5 * 1024 * 1024
    ) {
      suKien.target.value = "";
      donDepAnhSanPhamTam();
      hienThongBao(
        "Chỉ hỗ trợ ảnh JPG, PNG, WEBP, GIF dung lượng tối đa 5 MB.",
      );
      return;
    }
    donDepAnhSanPhamTam();
    tepAnhSanPhamDaChon = tep;
    urlAnhSanPhamXemTruoc = URL.createObjectURL(tep);
    const xemTruoc = document.getElementById("xemTruocAnhSanPham");
    if (xemTruoc) {
      xemTruoc.innerHTML = `<img src="${urlAnhSanPhamXemTruoc}" alt="Xem trước ảnh sản phẩm" class="h-full w-full object-cover">`;
    }
    const tenTep = document.getElementById("tenTepAnhSanPham");
    if (tenTep) tenTep.textContent = tep.name;
    if (!document.getElementById("nutXoaAnhSanPhamTam")) {
      suKien.target.insertAdjacentHTML(
        "afterend",
        '<button type="button" id="nutXoaAnhSanPhamTam" class="rounded-lg border border-[#30453b] px-2.5 py-1.5 text-xs text-gray-300 hover:border-red-700 hover:text-red-300">Bỏ chọn</button>',
      );
    }
    return;
  }
  if (suKien.target.id === "tepAnhCay") {
    const tep = suKien.target.files?.[0];
    if (!tep) return;
    if (!tep.type.startsWith("image/") || tep.size > 10 * 1024 * 1024) {
      suKien.target.value = "";
      tepAnhCayDaChon = null;
      hienThongBao("Chọn ảnh hợp lệ có dung lượng tối đa 10 MB.");
      return;
    }
    tepAnhCayDaChon = tep;
    if (urlAnhCayXemTruoc) URL.revokeObjectURL(urlAnhCayXemTruoc);
    urlAnhCayXemTruoc = URL.createObjectURL(tep);
    document.getElementById("noiDungTaiAnh").innerHTML =
      `<img class="st-preview-image" src="${urlAnhCayXemTruoc}" alt="Ảnh cây bạn vừa chọn"><strong>${thoatHTML(tep.name)}</strong><div class="mt-3 flex flex-wrap justify-center gap-2"><button type="button" id="nutNhanDienCay" class="nut-chinh">${taoIcon("search")} Phân tích ảnh</button><label class="nut-phu" for="tepAnhCay">${taoIcon("image-plus")} Chọn ảnh khác</label></div><input id="tepAnhCay" class="sr-only" type="file" accept="image/*" capture="environment" aria-label="Chọn ảnh khác">`;
    veIcon();
    return;
  }
  if (suKien.target.id === "locDanhMucKho") locDanhMucKho = suKien.target.value;
  if (suKien.target.id === "locTonKho") locTonKho = suKien.target.value;
  if (suKien.target.id === "sapXepKho") sapXepKho = suKien.target.value;
  if (suKien.target.id === "locTrangThaiHoaDon") {
    locTrangThaiHoaDon = suKien.target.value;
    trangHoaDonQuanTri = 1;
  }
  if (suKien.target.id === "locVaiTroTaiKhoan")
    locVaiTroTaiKhoan = suKien.target.value;
  if (
    suKien.target.matches(
      "#locDanhMucKho, #locTonKho, #sapXepKho, #locTrangThaiHoaDon, #locVaiTroTaiKhoan",
    )
  )
    apDungBoLocQuanTri();
});

document.addEventListener("input", (suKien) => {
  if (suKien.target.dataset?.doManhMatKhau) {
    capNhatThangDoMatKhau(suKien.target);
    return;
  }
  if (suKien.target.id === "timBaiVietBenh") {
    tuKhoaBaiVietBenh = suKien.target.value;
    apDungBoLocBaiVietBenh();
  }
  if (suKien.target.id === "maSanPham" || suKien.target.id === "maNhaCungCap") {
    suKien.target.dataset.daSuaTay = "1";
  }
  if (suKien.target.id === "timKhoQuanTri") tuKhoaKho = suKien.target.value;
  if (suKien.target.id === "timHoaDonQuanTri") {
    tuKhoaHoaDon = suKien.target.value;
    trangHoaDonQuanTri = 1;
  }
  if (suKien.target.id === "timTaiKhoanQuanTri")
    tuKhoaTaiKhoan = suKien.target.value;
  if (suKien.target.id === "timNhaCungCapQuanTri")
    tuKhoaNhaCungCap = suKien.target.value;
  if (
    suKien.target.matches(
      "#timKhoQuanTri, #timHoaDonQuanTri, #timTaiKhoanQuanTri, #timNhaCungCapQuanTri",
    )
  )
    apDungBoLocQuanTri();
});

document.addEventListener("submit", async (suKien) => {
  if (suKien.target.id === "formTimKiem") {
    suKien.preventDefault();
    dongGoiYTimKiem();
    boLocHienTai.tuKhoa = oTimKiem.value.trim();
    trangSanPham = 1;
    chuyenTrang("cua-hang");
  }
  if (suKien.target.id === "formTaiKhoan") {
    await xuLyDangNhap(suKien);
    return;
  }
  if (suKien.target.id === "formSanPham") {
    suKien.preventDefault();
    const form = suKien.target;
    const dangSua = maSanPhamDangSua !== "";
    const quyenCan = dangSua ? "san_pham.sua" : "san_pham.them";
    if (!coQuyenUI(quyenCan)) {
      hienThongBao("Tài khoản không có quyền thực hiện thao tác này.");
      return;
    }
    const duLieu = Object.fromEntries(new FormData(form).entries());
    const maSP = String(duLieu.MaSP || "").trim();
    if (!/^[A-Za-z0-9_-]{1,6}$/.test(maSP)) {
      hienThongBao(
        "Mã sản phẩm phải dài 1–6 ký tự gồm chữ không dấu, số, gạch dưới hoặc gạch ngang.",
      );
      return;
    }
    const nutLuu = form.querySelector('[type="submit"]');
    nutLuu.disabled = true;
    try {
      const duongDan = dangSua
        ? `/api/san-pham/${encodeURIComponent(maSanPhamDangSua)}`
        : "/api/san-pham";
      await goiApi(duongDan, {
        method: dangSua ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(duLieu),
      });
      const maLuu = dangSua ? maSanPhamDangSua : maSP;
      let loiTaiAnh = "";
      if (tepAnhSanPhamDaChon) {
        try {
          const formAnh = new FormData();
          formAnh.append("anh", tepAnhSanPhamDaChon);
          await goiApi(`/api/san-pham/${encodeURIComponent(maLuu)}/hinh-anh`, {
            method: "POST",
            body: formAnh,
          });
          phienBanAnhSanPham = Date.now();
        } catch (loiAnh) {
          console.error("Đã lưu sản phẩm nhưng không thể tải ảnh.", loiAnh);
          loiTaiAnh = loiAnh.message || "Không thể tải ảnh lên.";
        }
      }
      donDepAnhSanPhamTam();
      maSanPhamDangSua = null;
      if (oHopSanPham?.open) oHopSanPham.close();
      dangTaiSanPham = true;
      await taiSanPham();
      void taiNhaCungCapQuanTri(true);
      hienThongBao(
        loiTaiAnh
          ? `${dangSua ? "Đã cập nhật sản phẩm" : "Đã thêm sản phẩm vào kho"}, nhưng lỗi ảnh: ${loiTaiAnh}`
          : dangSua
            ? "Đã cập nhật sản phẩm."
            : "Đã thêm sản phẩm vào kho.",
      );
    } catch (loi) {
      console.error("Không thể lưu sản phẩm.", loi);
      hienThongBao(loi.message || "Không thể lưu sản phẩm.");
      nutLuu.disabled = false;
    }
    return;
  }
  if (suKien.target.id === "formNhaCungCap") {
    suKien.preventDefault();
    const form = suKien.target;
    const dangSua = maNhaCungCapDangSua !== "";
    const quyenCan = dangSua ? "nha_cung_cap.sua" : "nha_cung_cap.them";
    if (!coQuyenUI(quyenCan)) {
      hienThongBao("Tài khoản không có quyền thực hiện thao tác này.");
      return;
    }
    const duLieu = Object.fromEntries(new FormData(form).entries());
    const maNCC = String(duLieu.MaNCC || "").trim();
    if (!/^[A-Za-z0-9_-]{1,6}$/.test(maNCC)) {
      hienThongBao(
        "Mã nhà cung cấp phải dài 1–6 ký tự gồm chữ không dấu, số, gạch dưới hoặc gạch ngang.",
      );
      return;
    }
    const nutLuu = form.querySelector('[type="submit"]');
    nutLuu.disabled = true;
    try {
      const duongDan = dangSua
        ? `/api/nha-cung-cap/${encodeURIComponent(maNhaCungCapDangSua)}`
        : "/api/nha-cung-cap";
      await goiApi(duongDan, {
        method: dangSua ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(duLieu),
      });
      maNhaCungCapDangSua = null;
      if (oHopNhaCungCap?.open) oHopNhaCungCap.close();
      await taiNhaCungCapQuanTri(true);
      if (dangSua) {
        dangTaiSanPham = true;
        await taiSanPham();
      }
      veQuanTri();
      hienThongBao(
        dangSua ? "Đã cập nhật nhà cung cấp." : "Đã thêm nhà cung cấp mới.",
      );
    } catch (loi) {
      console.error("Không thể lưu nhà cung cấp.", loi);
      hienThongBao(loi.message || "Không thể lưu nhà cung cấp.");
      nutLuu.disabled = false;
    }
    return;
  }
  if (suKien.target.id === "formThanhToan") xuLyDatHang(suKien);
});

document.addEventListener("keydown", (suKien) => {
  if (suKien.key === "Enter" && suKien.target.id === "oTimDiaChiBanDo") {
    suKien.preventDefault();
    void timDiaChiTrenBanDo();
  }
});

document.getElementById("formTimKiem").addEventListener("input", (suKien) => {
  const giaTri = suKien.target.value;
  capNhatNutXoaTimKiem();
  hienThiGoiYTimKiem(giaTri);
  if (!giaTri.trim() && trangHienTai === "cua-hang" && boLocHienTai.tuKhoa) {
    boLocHienTai.tuKhoa = "";
    trangSanPham = 1;
    veCuaHang();
    veIcon();
  }
});
document.getElementById("hopTaiKhoan").addEventListener("click", (suKien) => {
  if (suKien.target === oHopTaiKhoan) oHopTaiKhoan.close();
});
document.getElementById("hopBaiViet").addEventListener("click", (suKien) => {
  if (suKien.target === oHopBaiViet) oHopBaiViet.close();
});
oHopChiTietSanPham.addEventListener("click", (suKien) => {
  if (suKien.target === oHopChiTietSanPham) oHopChiTietSanPham.close();
});
document.getElementById("nutDongGio").addEventListener("click", dongGioHang);
document.getElementById("lopPhu").addEventListener("click", dongGioHang);
if (oHopSanPham) {
  oHopSanPham.addEventListener("click", (suKien) => {
    if (suKien.target === oHopSanPham) {
      donDepAnhSanPhamTam();
      maSanPhamDangSua = null;
      oHopSanPham.close();
    }
  });
  oHopSanPham.addEventListener("close", () => {
    donDepAnhSanPhamTam();
    maSanPhamDangSua = null;
  });
}
if (oHopNhaCungCap) {
  oHopNhaCungCap.addEventListener("click", (suKien) => {
    if (suKien.target === oHopNhaCungCap) {
      maNhaCungCapDangSua = null;
      oHopNhaCungCap.close();
    }
  });
  oHopNhaCungCap.addEventListener("close", () => {
    maNhaCungCapDangSua = null;
  });
}

let duLieuNhatKy = [];
let dangTaiNhatKy = false;
let loiNhatKy = false;

async function lamMoiDuLieuQuanTri() {
  daTaiDuLieuQuanTri = false;
  await taiDuLieuQuanTri();
}

async function taiNhatKy() {
  if (dangTaiNhatKy) return;
  dangTaiNhatKy = true;
  loiNhatKy = false;
  try {
    const duLieu = await goiApi("/api/nhat-ky");
    duLieuNhatKy = Array.isArray(duLieu.nhatKy) ? duLieu.nhatKy : [];
  } catch (loi) {
    loiNhatKy = true;
    console.error("Không thể tải nhật ký hoạt động.", loi);
  } finally {
    dangTaiNhatKy = false;
    if (trangHienTai === "quan-tri" && tabQuanTri === "nhat-ky") {
      veQuanTri();
      veIcon();
    }
  }
}

function veNhatKy() {
  if (dangTaiNhatKy)
    return `<div class="rounded-xl border border-[#213831] bg-[#14201c] p-8 text-center text-sm text-gray-400">Đang tải nhật ký...</div>`;
  if (loiNhatKy)
    return `<div class="rounded-xl border border-[#213831] bg-[#14201c] p-8 text-center text-sm text-red-300" role="alert">Không thể tải nhật ký hoạt động.</div>`;
  const hang = duLieuNhatKy
    .map(
      (m) =>
        `<tr><td class="px-4 py-3 font-mono text-gray-400">${thoatHTML(m.ThoiGian)}</td><td class="px-4 py-3 font-semibold text-white">${thoatHTML(m.TenTK || "(đã xóa)")} <small class="text-gray-500">${thoatHTML(m.VaiTro || "")}</small></td><td class="px-4 py-3 text-emerald-300">${thoatHTML(m.HanhDong)}</td><td class="px-4 py-3">${thoatHTML(m.DoiTuong)} ${thoatHTML(m.MaDoiTuong || "")}</td><td class="px-4 py-3 text-gray-400">${thoatHTML(m.ChiTiet || "")}</td></tr>`,
    )
    .join("");
  return `<section class="overflow-hidden rounded-xl border border-[#213831] bg-[#14201c]"><div class="overflow-x-auto"><table class="w-full min-w-[720px] border-collapse text-left text-xs text-gray-300"><thead class="border-b border-[#1f332c] bg-[#0f1915] text-[12px] uppercase tracking-wider text-gray-400"><tr><th class="px-4 py-3 font-semibold">Thời gian</th><th class="px-4 py-3 font-semibold">Người thực hiện</th><th class="px-4 py-3 font-semibold">Hành động</th><th class="px-4 py-3 font-semibold">Đối tượng</th><th class="px-4 py-3 font-semibold">Chi tiết</th></tr></thead><tbody class="divide-y divide-[#1b2b25]">${hang || '<tr><td class="px-4 py-8 text-center text-gray-400" colspan="5">Chưa có hoạt động nào được ghi.</td></tr>'}</tbody></table></div></section>`;
}

document.addEventListener("change", async (suKien) => {
  const oChonVaiTro = suKien.target.closest?.("[data-doi-vai-tro]");
  if (!oChonVaiTro) return;
  const maTK = oChonVaiTro.dataset.doiVaiTro;
  if (
    !window.confirm(
      `Đổi vai trò tài khoản ${maTK} thành "${oChonVaiTro.value}"?`,
    )
  ) {
    veQuanTri();
    veIcon();
    return;
  }
  try {
    await goiApi(`/api/tai-khoan/${encodeURIComponent(maTK)}/vai-tro`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ vaiTro: oChonVaiTro.value }),
    });
    hienThongBao("Đã cập nhật vai trò.");
  } catch (loi) {
    hienThongBao(loi.message || "Không thể đổi vai trò.");
  }
  await lamMoiDuLieuQuanTri();
});

document.addEventListener("submit", async (suKien) => {
  if (suKien.target.id !== "formTaoNhanVien") return;
  suKien.preventDefault();
  const duLieu = Object.fromEntries(new FormData(suKien.target).entries());
  try {
    await goiApi("/api/tai-khoan", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(duLieu),
    });
    hienThongBao("Đã tạo tài khoản nhân viên.");
    await lamMoiDuLieuQuanTri();
  } catch (loi) {
    hienThongBao(loi.message || "Không thể tạo tài khoản.");
  }
});

async function khoiDong() {
  // Lưu kết quả VNPay trước khi giao diện cập nhật URL
  const thamSoThanhToan = new URLSearchParams(window.location.search);

  const ketQuaThanhToan = {
    trangThai: thamSoThanhToan.get("payment_status"),
    maHD: thamSoThanhToan.get("maHD"),
    maPhanHoi: thamSoThanhToan.get("response_code"),
  };

  khoiTaoNutXoaTimKiem();
  docBoLocTuUrl();
  capNhatGiaoDienTaiKhoan();
  capNhatSoGio();

  try {
    const phien = await goiApi("/api/auth/session");
    tokenCsrf = phien.csrfToken;
    duLieuLuu.taiKhoan = phien.nguoiDung;
    if (duLieuLuu.taiKhoan) {
      try {
        localStorage.setItem(
          KHOA_TAI_KHOAN_GAN_NHAT,
          duLieuLuu.taiKhoan.id || duLieuLuu.taiKhoan.tenTaiKhoan || "",
        );
      } catch {}
      duLieuLuu.gioHang = docGioHangTuStorage();
    } else {
      try {
        localStorage.removeItem(KHOA_TAI_KHOAN_GAN_NHAT);
      } catch {}
      duLieuLuu.gioHang = docGioHangTuStorage(`${TIEN_TO_KHOA_GIO_HANG}khach`);
    }
    capNhatHienThiGioHang();
  } catch (loi) {
    console.error("Không thể kiểm tra phiên đăng nhập.", loi);
    hienThongBao(
      "Không thể kiểm tra đăng nhập. Hãy tải lại trang nếu cần đăng nhập.",
    );
  }
  await taiPhuongThucThanhToan();
  capNhatGiaoDienTaiKhoan();
  const vaiTro = duLieuLuu.taiKhoan?.vaiTro;
  const laQuanTri = vaiTro === "nhan_vien" || vaiTro === "admin";

  if (vaiTroYeuCau && vaiTro !== vaiTroYeuCau) {
    if (laQuanTri) {
      window.location.replace(duongDanTrangVaiTro(vaiTro));
    } else {
      window.location.replace("/index.html?dang-nhap=1");
    }
    return;
  }
  chuyenTrang(trangVao);
  taiSanPham();

  // Xử lý kết quả thanh toán VNPay nếu khách hàng vừa quay về
  xuLyKetQuaVNPay(ketQuaThanhToan);

  if (new URLSearchParams(window.location.search).has("dang-nhap")) {
    window.history.replaceState({}, "", window.location.pathname);
    moHopTaiKhoan("dang-nhap");
  }
}

void khoiDong();
