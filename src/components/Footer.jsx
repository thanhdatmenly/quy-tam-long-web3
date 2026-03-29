import React from "react";
import { Link } from "react-router-dom";

const Footer = () => {
  // === MÀU CHỦ ĐẠO THIỆN NGUYỆN (Giống hình 2 của sếp) ===
  const PRIMARY_GREEN = "#27ae60"; // Màu xanh lá cây đậm, uy tín
  const TEXT_WHITE = "#ffffff";    // Chữ trắng tinh

  return (
    <footer style={{
      backgroundColor: PRIMARY_GREEN,
      color: TEXT_WHITE,
      padding: "60px 20px 30px 20px", // To, bự, bề thế
      marginTop: "50px", // Tách biệt với phần nội dung trên
      borderTop: "1px solid rgba(255,255,255,0.1)", // Đường viền mờ phía trên
      fontFamily: "Arial, sans-serif"
    }}>
      <div style={{
        maxWidth: "1200px",
        margin: "0 auto",
        display: "flex",
        flexDirection: "column",
        alignItems: "center", // Canh giữa toàn bộ
        gap: "40px"
      }}>
        
        {/* === 1. KHU VỰC LOGO VÀ SỨ MỆNH (BÊN TRÁI HÌNH MẪU) === */}
        <div style={{ textAlign: 'center', maxWidth: '600px' }}>
          <h2 style={{ 
            margin: "0 0 15px 0", 
            fontSize: "2rem", 
            fontWeight: "bold",
            display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '10px'
          }}>
            🧡 QUỸ TẤM LÒNG <span style={{fontStyle: 'italic', fontWeight: '500'}}>Web3</span>
          </h2>
          <p style={{ 
            margin: 0, 
            fontSize: "1rem", 
            lineHeight: "1.6", 
            opacity: 0.9 // Làm mờ chữ một chút nhìn cho sang
          }}>
            "Mỗi người một chút - Ít thôi nhưng đều đặn."
            <br />
            Chúng tôi ứng dụng công nghệ Blockchain để xây dựng một nền tảng thiện nguyện 
            minh bạch, trực tiếp và an toàn tuyệt đối. Nơi lòng tốt được bảo chứng 
            bằng công nghệ.
          </p>
        </div>

        {/* === 2. THANH ĐIỀU HƯỚNG NHANH (BÊN PHẢI HÌNH MẪU) === */}
        <nav style={{
          display: "flex",
          gap: "30px",
          fontWeight: "600",
          fontSize: "1.05rem"
        }}>
          {[
            { name: "Trang chủ", path: "/" },
            { name: "Về chúng tôi", path: "/#about" },
          ].map((link) => (
            <Link 
              key={link.name} 
              to={link.path} 
              style={{
                textDecoration: "none",
                color: TEXT_WHITE,
                transition: "all 0.2s ease"
              }}
              onMouseOver={(e) => {
                e.target.style.opacity = 0.7; // Hiệu ứng mờ khi rê chuột
                e.target.style.transform = 'translateY(-2px)';
              }}
              onMouseOut={(e) => {
                e.target.style.opacity = 1;
                e.target.style.transform = 'translateY(0)';
              }}
            >
              {link.name}
            </Link>
          ))}
        </nav>

        {/* === 3. ĐƯỜNG KẺ NGANG VÀ COPYRIGHT (DƯỚI ĐÁY) === */}
        <div style={{
          width: "100%",
          borderTop: "1px solid rgba(255,255,255,0.2)", // Đường kẻ ngang đậm hơn tí
          paddingTop: "20px",
          textAlign: "center"
        }}>
          <p style={{ margin: 0, fontSize: "0.9rem", opacity: 0.7 }}>
            © {new Date().getFullYear()} Quỹ Tấm Lòng Web3. Đã đăng ký bản quyền.
            <br />
            Một sản phẩm được bảo chứng bằng công nghệ blockchain.
          </p>
        </div>

      </div>
    </footer>
  );
};

export default Footer;