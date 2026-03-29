import { ethers } from "ethers";

const Buy = ({ state }) => {
  const donate = async (event) => {
    event.preventDefault();
    const { contract } = state;

    // Lấy dữ liệu từ 3 ô nhập liệu
    const name = document.querySelector("#name").value;
    const message = document.querySelector("#message").value;
    const amount = document.querySelector("#amount").value; // Số tiền khách nhập

    // Kiểm tra xem khách có nhập đúng không
    if (!name || !message || !amount || amount <= 0) {
        alert("Vui lòng nhập đầy đủ thông tin và số tiền lớn hơn 0!");
        return;
    }

    try {
      // Chuyển đổi số tiền khách gõ (ví dụ 0.5) sang đơn vị Wei của Blockchain
      const amountInWei = ethers.parseEther(amount.toString());

      // Gọi hàm contribute trong Smart Contract mới
      const transaction = await contract.contribute(name, message, { value: amountInWei });
      
      alert("Đang xử lý giao dịch... Vui lòng đợi chút nhé!");
      await transaction.wait();
      alert("Quyên góp thành công! Cảm ơn bạn rất nhiều!");
      
      // Reset form sau khi gửi
      document.querySelector("#name").value = "";
      document.querySelector("#message").value = "";
      document.querySelector("#amount").value = "";
      window.location.reload(); // Tải lại trang để cập nhật danh sách
    } catch (error) {
      console.error(error);
      alert("Giao dịch thất bại hoặc bị từ chối!");
    }
  };

  return (
    <div className="buy-container">
      <h3 style={{ marginBottom: "20px", color: "var(--primary)" }}>Ủng hộ Chiến dịch</h3>
      <form onSubmit={donate}>
        <div className="inputbox">
          <input type="text" id="name" placeholder="Tên của bạn" required />
        </div>
        <div className="inputbox">
          <input type="text" id="message" placeholder="Lời nhắn gửi tôi" required />
        </div>
        <div className="inputbox">
          {/* Ô nhập số tiền tùy ý */}
          <input type="number" step="0.0001" id="amount" placeholder="Nhập số TCRO (VD: 0.5)" required />
        </div>
        <button type="submit" disabled={!state.contract}>
          Gửi tiền ủng hộ
        </button>
      </form>
    </div>
  );
};

export default Buy;