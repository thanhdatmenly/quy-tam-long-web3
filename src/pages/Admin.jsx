import { useState, useEffect } from "react";
import { ethers } from "ethers";
import campaignAbi from "../contract/Campaign.json";
import { db } from "../firebase";
import { doc, setDoc, updateDoc, arrayUnion } from "firebase/firestore"; 

const CATEGORIES = [
  { id: "thientai", icon: "https://cdn-icons-png.flaticon.com/128/4643/4643191.png", name: "Thiên tai" },
  { id: "xoangheo", icon: "https://cdn-icons-png.flaticon.com/128/4441/4441798.png", name: "Xóa nghèo" },
  { id: "treem", icon: "https://cdn-icons-png.flaticon.com/128/9136/9136628.png", name: "Trẻ em" },
  { id: "nguoicaotuoi", icon: "https://cdn-icons-png.flaticon.com/128/7703/7703936.png", name: "Người cao tuổi" },
  { id: "khuyettat", icon: "https://cdn-icons-png.flaticon.com/128/2707/2707234.png", name: "Người khuyết tật" },
  { id: "benhhiemngheo", icon: "https://cdn-icons-png.flaticon.com/128/2750/2750873.png", name: "Bệnh hiểm nghèo" },
  { id: "moitruong", icon: "https://cdn-icons-png.flaticon.com/128/1598/1598196.png", name: "Môi trường" },
  { id: "giaoduc", icon: "https://cdn-icons-png.flaticon.com/512/3135/3135755.png", name: "Giáo dục" },
  { id: "khac", icon: "https://cdn-icons-png.flaticon.com/512/2966/2966331.png", name: "Khác" }
];

const Admin = ({ account, factoryContract }) => {
  const ADMIN_WALLET = "0xeF272516dCFA500fbe3Dd086e895aB8A6F6A51bE".toLowerCase();
  
  const [campaignList, setCampaignList] = useState([]);
  const [isLoading, setIsLoading] = useState(false);
  const [selectedCategory, setSelectedCategory] = useState("khac"); 

  const [expenseForm, setExpenseForm] = useState({ isOpen: false, address: "", title: "" });
  const [expenseInput, setExpenseInput] = useState({ name: "", amount: "", image: "" });

  // === BIẾN QUẢN LÝ PHÂN TRANG ===
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 10; // Mỗi trang hiển thị 10 dự án (sếp có thể đổi số này)
  // ===============================

  const createNewCampaign = async (event) => {
    event.preventDefault();
    if (!factoryContract) return;

    const titleInput = document.querySelector("#title").value;
    const targetInput = document.querySelector("#target").value;
    const durationInput = document.querySelector("#duration").value;
    const imageInput = document.querySelector("#image").value;
    const storyInput = document.querySelector("#story").value;

    const targetValue = parseFloat(targetInput);
    const durationInDays = parseFloat(durationInput);

    if (!titleInput || isNaN(targetValue) || targetValue <= 0 || isNaN(durationInDays) || durationInDays <= 0) {
      alert("Vui lòng nhập đúng số tiền và số ngày!");
      return;
    }

    try {
      const targetInWei = ethers.parseEther(targetValue.toString());
      const durationInMinutes = Math.round(durationInDays * 24 * 60); 

      const tx = await factoryContract.createCampaign(titleInput, targetInWei, durationInMinutes);
      alert("⏳ Đang đẩy dự án lên Blockchain... Vui lòng xác nhận trên MetaMask!");
      await tx.wait(); 
      
      await new Promise(resolve => setTimeout(resolve, 2000));

      const deployedCampaigns = await factoryContract.getDeployedCampaigns();
      const newCampaignAddress = deployedCampaigns[deployedCampaigns.length - 1];

      alert("⏳ Đang lưu Hình ảnh và Danh mục vào Database...");
      
      await setDoc(doc(db, "campaigns", newCampaignAddress), {
        title: titleInput,
        category: selectedCategory,
        imageUrl: imageInput || "https://images.unsplash.com/photo-1488521787991-ed7bbaae773c?ixlib=rb-4.0.3", 
        story: storyInput,
        expenses: [], 
        createdAt: new Date().toISOString()
      });

      alert("🎉 Tạo dự án THÀNH CÔNG trên mạng Cronos!");
      window.location.reload(); 
    } catch (error) {
      console.error("Lỗi khi tạo:", error);
      alert("Giao dịch gặp sự cố! Hãy kiểm tra ví MetaMask đã đúng mạng Cronos chưa.");
    }
  };

  const handleWithdraw = async (campaignAddress) => {
    try {
      const provider = new ethers.BrowserProvider(window.ethereum);
      const signer = await provider.getSigner();
      const contract = new ethers.Contract(campaignAddress, campaignAbi.abi, signer);

      alert("⏳ Đang xử lý giải ngân...");
      const tx = await contract.withdraw();
      await tx.wait();
      alert("🎉 Giải ngân thành công!");
      window.location.reload();
    } catch (error) {
      console.error(error);
      alert("Lỗi: Không thể rút tiền! Vui lòng kiểm tra xem dự án ĐÃ HẾT HẠN chưa.");
    }
  };

  const submitExpense = async (e) => {
    e.preventDefault();
    if(!expenseInput.name || !expenseInput.amount || !expenseInput.image) return alert("Điền đủ thông tin sếp ơi!");
    
    try {
      alert("⏳ Đang tải sao kê lên hệ thống minh bạch...");
      const campaignRef = doc(db, "campaigns", expenseForm.address);
      
      await updateDoc(campaignRef, {
        expenses: arrayUnion({
          name: expenseInput.name,
          amount: parseFloat(expenseInput.amount),
          image: expenseInput.image,
          date: new Date().toISOString()
        })
      });

      alert("✅ Đã cập nhật sao kê thành công!");
      setExpenseForm({ isOpen: false, address: "", title: "" });
      setExpenseInput({ name: "", amount: "", image: "" });
    } catch (error) {
      console.error("Lỗi đăng sao kê:", error);
      alert("Có lỗi xảy ra khi lưu sao kê!");
    }
  }

  useEffect(() => {
    const fetchAdminCampaigns = async () => {
      if (factoryContract && account.toLowerCase() === ADMIN_WALLET) {
        setIsLoading(true);
        try {
          const provider = new ethers.BrowserProvider(window.ethereum);
          const addresses = await factoryContract.getDeployedCampaigns();
          
          const detailedCampaigns = await Promise.all(
            addresses.map(async (address) => {
              const contract = new ethers.Contract(address, campaignAbi.abi, factoryContract.runner);
              
              const [title, targetWei, raisedWei, deadlineWei, balanceWei] = await Promise.all([
                contract.title(), contract.getFunction("target")(), contract.raisedAmount(),
                contract.deadline(), provider.getBalance(address) 
              ]);

              const targetTCRO = ethers.formatEther(targetWei);
              const raisedTCRO = ethers.formatEther(raisedWei);
              const progress = Math.min((Number(raisedTCRO) / Number(targetTCRO)) * 100, 100);
              const isEnded = Math.floor(Date.now() / 1000) >= Number(deadlineWei);
              const isSuccess = Number(raisedTCRO) >= Number(targetTCRO);
              
              // Chống lỗi BigInt 0n
              const balanceInTCRO = Number(ethers.formatEther(balanceWei));
              const isWithdrawn = balanceInTCRO < 0.00001 && Number(raisedTCRO) > 0;

              let status = "🟢 Đang gọi vốn";
              if (isWithdrawn) status = "✅ Đã giải ngân"; 
              else if (isSuccess) status = "🎯 Thành công (Chưa rút)";
              else if (isEnded && !isSuccess) status = "🔴 Thất bại";

              return { address, title, target: targetTCRO, raised: raisedTCRO, progress, status, isEnded, isSuccess, isWithdrawn };
            })
          );
          setCampaignList(detailedCampaigns.reverse());
        } catch (error) {
          console.error("Lỗi tải danh sách quản lý:", error);
        }
        setIsLoading(false);
      }
    };
    fetchAdminCampaigns();
  }, [factoryContract, account]);

  // === THUẬT TOÁN CẮT MẢNG CHO PHÂN TRANG BẢNG ===
  const totalPages = Math.ceil(campaignList.length / itemsPerPage);
  const indexOfLastItem = currentPage * itemsPerPage;
  const indexOfFirstItem = indexOfLastItem - itemsPerPage;
  const currentCampaigns = campaignList.slice(indexOfFirstItem, indexOfLastItem);

  const paginate = (pageNumber) => setCurrentPage(pageNumber);
  // ===============================================

  if (!account || account === "None") return <main className="project-container" style={{ textAlign: 'center', marginTop: '50px' }}><div className="glass-panel" style={{ border: '2px solid #f39c12' }}><h2 style={{ color: '#f39c12' }}>🔒 Yêu Cầu Đăng Nhập</h2></div></main>;
  if (account.toLowerCase() !== ADMIN_WALLET) return <main className="project-container" style={{ textAlign: 'center', marginTop: '50px' }}><div className="glass-panel" style={{ border: '2px solid #e74c3c' }}><h2 style={{ color: '#e74c3c' }}>⛔ KHU VỰC CẤM</h2></div></main>;

  return (
    <main className="project-container" style={{ flexDirection: 'column', marginTop: '20px', gap: '30px', maxWidth: '1000px', margin: '0 auto', position: 'relative' }}>
      
      {/* POPUP NHẬP SAO KÊ */}
      {expenseForm.isOpen && (
        <div style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, background: 'rgba(0,0,0,0.6)', zIndex: 1000, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <div style={{ background: '#fff', padding: '30px', borderRadius: '15px', width: '400px', boxShadow: '0 10px 30px rgba(0,0,0,0.2)' }}>
            <h3 style={{ marginTop: 0, color: '#2c3e50' }}>📝 Báo Cáo Chi Tiêu</h3>
            <p style={{ fontSize: '0.9rem', color: '#7f8c8d' }}>Dự án: {expenseForm.title}</p>
            <form onSubmit={submitExpense} style={{ display: 'flex', flexDirection: 'column', gap: '15px', marginTop: '20px' }}>
              <input type="text" placeholder="Nội dung (VD: Mua 50 bao gạo)" required value={expenseInput.name} onChange={(e) => setExpenseInput({...expenseInput, name: e.target.value})} style={{ padding: '12px', borderRadius: '8px', border: '1px solid #ccc' }} />
              <input type="number" step="0.0001" placeholder="Số tiền đã chi (TCRO)" required value={expenseInput.amount} onChange={(e) => setExpenseInput({...expenseInput, amount: e.target.value})} style={{ padding: '12px', borderRadius: '8px', border: '1px solid #ccc' }} />
              <input type="url" placeholder="Link ảnh hóa đơn / bằng chứng" required value={expenseInput.image} onChange={(e) => setExpenseInput({...expenseInput, image: e.target.value})} style={{ padding: '12px', borderRadius: '8px', border: '1px solid #ccc' }} />
              <div style={{ display: 'flex', gap: '10px' }}>
                <button type="button" onClick={() => setExpenseForm({isOpen: false, address: "", title: ""})} style={{ flex: 1, padding: '12px', borderRadius: '8px', border: 'none', background: '#ecf0f1', cursor: 'pointer' }}>Hủy</button>
                <button type="submit" style={{ flex: 1, padding: '12px', borderRadius: '8px', border: 'none', background: '#27ae60', color: '#fff', fontWeight: 'bold', cursor: 'pointer' }}>Đăng Báo Cáo</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* KHU VỰC TẠO DỰ ÁN MỚI */}
      <div className="glass-panel" style={{ background: '#ffffff', padding: '40px', borderRadius: '20px', boxShadow: '0 10px 30px rgba(0,0,0,0.05)' }}>
        <h2 style={{ color: '#2c3e50', marginBottom: '10px', fontSize: '1.8rem' }}>Tạo Chiến Dịch Mới</h2>
        <p style={{ color: '#7f8c8d', marginBottom: '30px' }}>Điền đầy đủ thông tin để kêu gọi cộng đồng chung tay giúp đỡ.</p>
        
        <form onSubmit={createNewCampaign}>
          <div style={{ marginBottom: '30px' }}>
            <label style={{ display: 'block', fontWeight: 'bold', color: '#2c3e50', marginBottom: '15px' }}>Chọn danh mục dự án *</label>
            <div style={{ display: 'flex', gap: '15px', overflowX: 'auto', paddingBottom: '15px', scrollbarWidth: 'none', msOverflowStyle: 'none' }}>
              {CATEGORIES.map((cat) => (
                <div key={cat.id} onClick={() => setSelectedCategory(cat.id)} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '10px', minWidth: '100px', cursor: 'pointer', opacity: selectedCategory === cat.id ? 1 : 0.6, transform: selectedCategory === cat.id ? 'scale(1.05)' : 'scale(1)', transition: 'all 0.2s ease' }}>
                  <div style={{ width: '60px', height: '60px', borderRadius: '50%', backgroundColor: selectedCategory === cat.id ? '#fff3e0' : '#f8f9fa', border: selectedCategory === cat.id ? '2px solid #f39c12' : '2px solid transparent', display: 'flex', alignItems: 'center', justifyContent: 'center', boxShadow: selectedCategory === cat.id ? '0 4px 10px rgba(243, 156, 18, 0.2)' : 'none' }}>
                    <img src={cat.icon} alt={cat.name} style={{ width: '32px', height: '32px', objectFit: 'contain', opacity: selectedCategory === cat.id ? 1 : 0.5 }} />
                  </div>
                  <span style={{ fontSize: '0.85rem', fontWeight: selectedCategory === cat.id ? 'bold' : 'normal', color: selectedCategory === cat.id ? '#e67e22' : '#7f8c8d', textAlign: 'center' }}>{cat.name}</span>
                </div>
              ))}
            </div>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
            <div><label style={{ display: 'block', fontWeight: 'bold', color: '#2c3e50', marginBottom: '8px' }}>Tên chiến dịch *</label><input type="text" id="title" placeholder="VD: Xây cầu tình thương cho trẻ em vùng cao" required style={{ width: '100%', padding: '15px', borderRadius: '10px', border: '1px solid #dcdde1', fontSize: '1rem', background: '#f8f9fa' }} /></div>
            <div style={{ display: 'flex', gap: '20px' }}>
              <div style={{ flex: 1 }}><label style={{ display: 'block', fontWeight: 'bold', color: '#2c3e50', marginBottom: '8px' }}>Mục tiêu (TCRO) *</label><input type="number" step="0.0001" id="target" placeholder="0.00" required style={{ width: '100%', padding: '15px', borderRadius: '10px', border: '1px solid #dcdde1', fontSize: '1rem', background: '#f8f9fa' }} /></div>
              <div style={{ flex: 1 }}><label style={{ display: 'block', fontWeight: 'bold', color: '#2c3e50', marginBottom: '8px' }}>Thời gian chạy (Ngày) *</label><input type="number" id="duration" placeholder="VD: 30" required style={{ width: '100%', padding: '15px', borderRadius: '10px', border: '1px solid #dcdde1', fontSize: '1rem', background: '#f8f9fa' }} /></div>
            </div>
            <div><label style={{ display: 'block', fontWeight: 'bold', color: '#2c3e50', marginBottom: '8px' }}>Ảnh đại diện (Link URL) *</label><input type="url" id="image" placeholder="https://..." required style={{ width: '100%', padding: '15px', borderRadius: '10px', border: '1px solid #dcdde1', fontSize: '1rem', background: '#f8f9fa' }} /></div>
            <div><label style={{ display: 'block', fontWeight: 'bold', color: '#2c3e50', marginBottom: '8px' }}>Câu chuyện hoàn cảnh *</label><textarea id="story" placeholder="Kể chi tiết về hoàn cảnh cần giúp đỡ..." rows="6" required style={{ width: '100%', padding: '15px', borderRadius: '10px', border: '1px solid #dcdde1', fontSize: '1rem', background: '#f8f9fa', resize: 'vertical' }}></textarea></div>
          </div>
          <button type="submit" style={{ marginTop: '30px', width: '100%', padding: '18px', background: 'linear-gradient(90deg, #f39c12, #e67e22)', color: 'white', fontSize: '1.2rem', fontWeight: 'bold', border: 'none', borderRadius: '10px', cursor: 'pointer', boxShadow: '0 4px 15px rgba(230, 126, 34, 0.4)' }}>🚀 ĐĂNG DỰ ÁN LÊN HỆ THỐNG</button>
        </form>
      </div>

      {/* BẢNG QUẢN LÝ DỰ ÁN */}
      <div className="glass-panel" style={{ background: '#ffffff', padding: '40px', borderRadius: '20px', boxShadow: '0 10px 30px rgba(0,0,0,0.05)' }}>
        <h2 style={{ color: '#2c3e50', marginBottom: '20px', fontSize: '1.8rem' }}>📊 Quản Lý Dự Án Đã Tạo</h2>
        {isLoading ? <p style={{ color: '#7f8c8d' }}>⏳ Đang tải dữ liệu từ Blockchain...</p> : (
          <div>
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', color: '#2c3e50' }}>
                <thead>
                  <tr style={{ borderBottom: '2px solid #ecf0f1', background: '#f8f9fa' }}>
                    <th style={{ padding: '15px' }}>Tên Dự Án</th>
                    <th style={{ padding: '15px' }}>Đã Gom</th>
                    <th style={{ padding: '15px' }}>Mục Tiêu</th>
                    <th style={{ padding: '15px' }}>Tiến Độ</th>
                    <th style={{ padding: '15px' }}>Trạng Thái</th>
                    <th style={{ padding: '15px', textAlign: 'center' }}>Hành Động</th>
                  </tr>
                </thead>
                <tbody>
                  {/* Thay vì render toàn bộ, bây giờ chỉ render danh sách đã cắt (currentCampaigns) */}
                  {currentCampaigns.map((camp) => (
                    <tr key={camp.address} style={{ borderBottom: '1px solid #ecf0f1' }}>
                      <td style={{ padding: '15px', fontWeight: 'bold' }}>{camp.title}</td>
                      <td style={{ padding: '15px', color: '#27ae60', fontWeight: 'bold' }}>{camp.raised} TCRO</td>
                      <td style={{ padding: '15px' }}>{camp.target} TCRO</td>
                      <td style={{ padding: '15px' }}>
                        <div className="progress-bar" style={{ height: '8px', width: '100px', margin: 0, background: '#ecf0f1', borderRadius: '4px' }}>
                          <div className="progress-fill" style={{ width: `${camp.progress}%`, height: '100%', background: '#2ecc71', borderRadius: '4px' }}></div>
                        </div>
                      </td>
                      <td style={{ padding: '15px' }}>{camp.status}</td>
                      <td style={{ padding: '15px', textAlign: 'center', display: 'flex', flexDirection: 'column', gap: '5px', alignItems: 'center' }}>
                        {camp.isWithdrawn ? (
                          <>
                            <span style={{ color: '#16a085', fontWeight: 'bold', background: '#e8f8f5', padding: '8px 15px', borderRadius: '20px', fontSize: '0.9rem', whiteSpace: 'nowrap' }}>✅ Đã rút</span>
                            <button onClick={() => setExpenseForm({isOpen: true, address: camp.address, title: camp.title})} style={{ background: '#3498db', color: '#fff', border: 'none', padding: '5px 10px', borderRadius: '5px', cursor: 'pointer', fontSize: '0.85rem' }}>📝 Báo cáo</button>
                          </>
                        ) : camp.isSuccess && camp.isEnded ? (
                          <button onClick={() => handleWithdraw(camp.address)} style={{ background: '#27ae60', color: 'white', padding: '8px 15px', border: 'none', borderRadius: '8px', cursor: 'pointer', fontWeight: 'bold', whiteSpace: 'nowrap' }}>💰 Giải Ngân</button>
                        ) : camp.isSuccess && !camp.isEnded ? (
                          <span style={{ fontSize: '0.85rem', color: '#f39c12', fontWeight: 'bold', whiteSpace: 'nowrap' }}>⏳ Chờ hết hạn</span>
                        ) : (
                          <span style={{ color: '#bdc3c7' }}>-</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* === GIAO DIỆN THANH PHÂN TRANG CHO BẢNG ADMIN === */}
            {totalPages > 1 && (
              <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', gap: '8px', marginTop: '30px', flexWrap: 'wrap' }}>
                
                <div style={{ padding: '8px 15px', border: '1px solid #ddd', borderRadius: '5px', background: '#f9f9f9', color: '#555', fontSize: '0.9rem', marginRight: '10px' }}>
                  {indexOfFirstItem + 1}/{Math.min(indexOfLastItem, campaignList.length)} trên {campaignList.length}
                </div>

                <button 
                  onClick={() => paginate(currentPage - 1)} 
                  disabled={currentPage === 1}
                  style={{ padding: '8px 15px', border: '1px solid #ddd', borderRadius: '5px', background: '#fff', color: currentPage === 1 ? '#ccc' : '#2980b9', cursor: currentPage === 1 ? 'not-allowed' : 'pointer', fontWeight: 'bold' }}
                >
                  &lt; Trước
                </button>

                {Array.from({ length: totalPages }, (_, i) => i + 1).map(number => (
                  <button
                    key={number}
                    onClick={() => paginate(number)}
                    style={{
                      padding: '8px 15px', border: '1px solid',
                      borderColor: currentPage === number ? '#2980b9' : '#ddd',
                      borderRadius: '5px', background: '#fff',
                      color: currentPage === number ? '#2980b9' : '#555',
                      fontWeight: currentPage === number ? 'bold' : 'normal',
                      cursor: 'pointer', transition: 'all 0.2s'
                    }}
                  >
                    {number}
                  </button>
                ))}

                <button 
                  onClick={() => paginate(currentPage + 1)} 
                  disabled={currentPage === totalPages}
                  style={{ padding: '8px 15px', border: '1px solid #ddd', borderRadius: '5px', background: '#fff', color: currentPage === totalPages ? '#ccc' : '#2980b9', cursor: currentPage === totalPages ? 'not-allowed' : 'pointer', fontWeight: 'bold' }}
                >
                  Sau &gt;
                </button>
              </div>
            )}
            {/* ================================================== */}

          </div>
        )}
      </div>
    </main>
  );
};

export default Admin;