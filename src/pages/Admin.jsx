import { useState, useEffect } from "react";
import { ethers } from "ethers";
import campaignAbi from "../contract/Campaign.json";
import { db } from "../firebase";
import { doc, setDoc } from "firebase/firestore"; 

// --- DANH SÁCH CATEGORY (ICON + TÊN) ---
// --- DANH SÁCH CATEGORY (DÙNG LINK ẢNH URL) ---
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
  
  // --- BIẾN LƯU DANH MỤC ĐANG CHỌN ---
  const [selectedCategory, setSelectedCategory] = useState("khac"); // Mặc định là Khác

  // HÀM TẠO DỰ ÁN KÉP (BLOCKCHAIN + FIREBASE)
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
      // BƯỚC 1: LƯU TRÊN BLOCKCHAIN 
      const targetInWei = ethers.parseEther(targetValue.toString());
      const durationInMinutes = Math.round(durationInDays * 24 * 60); 

      const tx = await factoryContract.createCampaign(titleInput, targetInWei, durationInMinutes);
      alert("⏳ Đang đẩy dự án lên Blockchain... Vui lòng xác nhận trên MetaMask!");
      await tx.wait(); 
      
      // ĐỢI 2 GIÂY ĐỂ MẠNG CRONOS CẬP NHẬT DANH SÁCH
      await new Promise(resolve => setTimeout(resolve, 2000));

      // BƯỚC 2: LẤY ĐỊA CHỈ CHÍNH XÁC
      const deployedCampaigns = await factoryContract.getDeployedCampaigns();
      const newCampaignAddress = deployedCampaigns[deployedCampaigns.length - 1];

      console.log("Địa chỉ dự án mới trên Cronos:", newCampaignAddress);

      // BƯỚC 3: LƯU VÀO FIREBASE
      alert("⏳ Đang lưu Hình ảnh và Danh mục vào Database...");
      
      await setDoc(doc(db, "campaigns", newCampaignAddress), {
        title: titleInput,
        category: selectedCategory,
        imageUrl: imageInput || "https://images.unsplash.com/photo-1488521787991-ed7bbaae773c?ixlib=rb-4.0.3", 
        story: storyInput,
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

  useEffect(() => {
    const fetchAdminCampaigns = async () => {
      if (factoryContract && account.toLowerCase() === ADMIN_WALLET) {
        setIsLoading(true);
try {
          // THÊM: Khai báo provider để "soi" ví dự án
          const provider = new ethers.BrowserProvider(window.ethereum);
          const addresses = await factoryContract.getDeployedCampaigns();
          
          const detailedCampaigns = await Promise.all(
            addresses.map(async (address) => {
              const contract = new ethers.Contract(address, campaignAbi.abi, factoryContract.runner);
              
              // THÊM: provider.getBalance(address) để xem tiền thực tế trong ví dự án
              const [title, targetWei, raisedWei, deadlineWei, currentBalanceWei] = await Promise.all([
                contract.title(),
                contract.getFunction("target")(),
                contract.raisedAmount(),
                contract.deadline(),
                provider.getBalance(address) 
              ]);

              const targetTCRO = ethers.formatEther(targetWei);
              const raisedTCRO = ethers.formatEther(raisedWei);
              const progress = Math.min((Number(raisedTCRO) / Number(targetTCRO)) * 100, 100);
              const isEnded = Math.floor(Date.now() / 1000) >= Number(deadlineWei);
              const isSuccess = Number(raisedTCRO) >= Number(targetTCRO);
              
              // THÊM: Nếu dự án thành công, gọi được tiền, nhưng két hiện tại = 0 -> Đã Rút!
              const isWithdrawn = isSuccess && currentBalanceWei === 0n && raisedWei > 0n;

              let status = "🟢 Đang gọi vốn";
              if (isWithdrawn) status = "✅ Đã giải ngân"; 
              else if (isSuccess) status = "🎯 Thành công (Chưa rút)";
              else if (isEnded && !isSuccess) status = "🔴 Thất bại";

              // Nhớ trả về thêm chữ isWithdrawn ở cuối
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

  if (!account || account === "None") return <main className="project-container" style={{ textAlign: 'center', marginTop: '50px' }}><div className="glass-panel" style={{ border: '2px solid #f39c12' }}><h2 style={{ color: '#f39c12' }}>🔒 Yêu Cầu Đăng Nhập</h2></div></main>;
  if (account.toLowerCase() !== ADMIN_WALLET) return <main className="project-container" style={{ textAlign: 'center', marginTop: '50px' }}><div className="glass-panel" style={{ border: '2px solid #e74c3c' }}><h2 style={{ color: '#e74c3c' }}>⛔ KHU VỰC CẤM</h2></div></main>;

  return (
    <main className="project-container" style={{ flexDirection: 'column', marginTop: '20px', gap: '30px', maxWidth: '1000px', margin: '0 auto' }}>
      
      <div className="glass-panel" style={{ background: '#ffffff', padding: '40px', borderRadius: '20px', boxShadow: '0 10px 30px rgba(0,0,0,0.05)' }}>
        <h2 style={{ color: '#2c3e50', marginBottom: '10px', fontSize: '1.8rem' }}>Tạo Chiến Dịch Mới</h2>
        <p style={{ color: '#7f8c8d', marginBottom: '30px' }}>Điền đầy đủ thông tin để kêu gọi cộng đồng chung tay giúp đỡ.</p>
        
        <form onSubmit={createNewCampaign}>
          
          {/* --- 1. KHU VỰC CHỌN DANH MỤC (STYLE THIỆN NGUYỆN) --- */}
          <div style={{ marginBottom: '30px' }}>
            <label style={{ display: 'block', fontWeight: 'bold', color: '#2c3e50', marginBottom: '15px' }}>Chọn danh mục dự án *</label>
            
            <div style={{ 
              display: 'flex', 
              gap: '15px', 
              overflowX: 'auto', 
              paddingBottom: '15px',
              /* Ẩn thanh cuộn ngang trên Chrome/Safari */
              scrollbarWidth: 'none', 
              msOverflowStyle: 'none' 
            }}>
              {CATEGORIES.map((cat) => (
                <div 
                  key={cat.id}
                  onClick={() => setSelectedCategory(cat.id)}
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    gap: '10px',
                    minWidth: '100px',
                    cursor: 'pointer',
                    opacity: selectedCategory === cat.id ? 1 : 0.6, /* Nếu không chọn thì mờ mờ */
                    transform: selectedCategory === cat.id ? 'scale(1.05)' : 'scale(1)',
                    transition: 'all 0.2s ease'
                  }}
                >
                  {/* Cục tròn chứa Icon ĐÃ ĐƯỢC CHUYỂN SANG ẢNH */}
                  <div style={{
                    width: '60px', height: '60px',
                    borderRadius: '50%',
                    backgroundColor: selectedCategory === cat.id ? '#fff3e0' : '#f8f9fa', 
                    border: selectedCategory === cat.id ? '2px solid #f39c12' : '2px solid transparent',
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                    boxShadow: selectedCategory === cat.id ? '0 4px 10px rgba(243, 156, 18, 0.2)' : 'none'
                  }}>
                    {/* --- DÙNG THẺ IMG ĐỂ ĐỌC LINK ẢNH --- */}
                    <img 
                      src={cat.icon} 
                      alt={cat.name} 
                      style={{ 
                        width: '32px', /* Điều chỉnh độ to nhỏ của icon ở đây */
                        height: '32px', 
                        objectFit: 'contain',
                        opacity: selectedCategory === cat.id ? 1 : 0.5 /* Làm mờ ảnh khi không được chọn */
                      }} 
                    />
                  </div>
                  {/* Tên danh mục */}
                  <span style={{ 
                    fontSize: '0.85rem', 
                    fontWeight: selectedCategory === cat.id ? 'bold' : 'normal',
                    color: selectedCategory === cat.id ? '#e67e22' : '#7f8c8d',
                    textAlign: 'center'
                  }}>
                    {cat.name}
                  </span>
                </div>
              ))}
            </div>
          </div>
          {/* --------------------------------------------------- */}

          {/* CÁC Ô NHẬP LIỆU CÒN LẠI (ĐÃ ĐƯỢC CHỈNH LẠI GIAO DIỆN SÁNG ĐẸP HƠN) */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
            
            <div>
              <label style={{ display: 'block', fontWeight: 'bold', color: '#2c3e50', marginBottom: '8px' }}>Tên chiến dịch *</label>
              <input type="text" id="title" placeholder="VD: Xây cầu tình thương cho trẻ em vùng cao" required style={{ width: '100%', padding: '15px', borderRadius: '10px', border: '1px solid #dcdde1', fontSize: '1rem', background: '#f8f9fa' }} />
            </div>

            <div style={{ display: 'flex', gap: '20px' }}>
              <div style={{ flex: 1 }}>
                <label style={{ display: 'block', fontWeight: 'bold', color: '#2c3e50', marginBottom: '8px' }}>Mục tiêu (TCRO) *</label>
                <input type="number" step="0.0001" id="target" placeholder="0.00" required style={{ width: '100%', padding: '15px', borderRadius: '10px', border: '1px solid #dcdde1', fontSize: '1rem', background: '#f8f9fa' }} />
              </div>
              <div style={{ flex: 1 }}>
                <label style={{ display: 'block', fontWeight: 'bold', color: '#2c3e50', marginBottom: '8px' }}>Thời gian chạy (Ngày) *</label>
                <input type="number" id="duration" placeholder="VD: 30" required style={{ width: '100%', padding: '15px', borderRadius: '10px', border: '1px solid #dcdde1', fontSize: '1rem', background: '#f8f9fa' }} />
              </div>
            </div>

            <div>
              <label style={{ display: 'block', fontWeight: 'bold', color: '#2c3e50', marginBottom: '8px' }}>Ảnh đại diện (Link URL) *</label>
              <input type="url" id="image" placeholder="https://..." required style={{ width: '100%', padding: '15px', borderRadius: '10px', border: '1px solid #dcdde1', fontSize: '1rem', background: '#f8f9fa' }} />
            </div>

            <div>
              <label style={{ display: 'block', fontWeight: 'bold', color: '#2c3e50', marginBottom: '8px' }}>Câu chuyện hoàn cảnh *</label>
              <textarea id="story" placeholder="Kể chi tiết về hoàn cảnh cần giúp đỡ..." rows="6" required style={{ width: '100%', padding: '15px', borderRadius: '10px', border: '1px solid #dcdde1', fontSize: '1rem', background: '#f8f9fa', resize: 'vertical' }}></textarea>
            </div>

          </div>

          <button type="submit" style={{ marginTop: '30px', width: '100%', padding: '18px', background: 'linear-gradient(90deg, #f39c12, #e67e22)', color: 'white', fontSize: '1.2rem', fontWeight: 'bold', border: 'none', borderRadius: '10px', cursor: 'pointer', boxShadow: '0 4px 15px rgba(230, 126, 34, 0.4)' }}>
            🚀 ĐĂNG DỰ ÁN LÊN HỆ THỐNG
          </button>
        </form>
      </div>

      <div className="glass-panel" style={{ background: '#ffffff', padding: '40px', borderRadius: '20px', boxShadow: '0 10px 30px rgba(0,0,0,0.05)' }}>
        <h2 style={{ color: '#2c3e50', marginBottom: '20px', fontSize: '1.8rem' }}>📊 Quản Lý Dự Án Đã Tạo</h2>
        {isLoading ? <p style={{ color: '#7f8c8d' }}>⏳ Đang tải dữ liệu từ Blockchain...</p> : (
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
                {campaignList.map((camp) => (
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
                    {/* LÔGIC ẨN/HIỆN NÚT GIẢI NGÂN Ở ĐÂY (ĐÃ SỬA LỖI MÉO NÚT) */}
                    <td style={{ padding: '15px', textAlign: 'center' }}>
                      {camp.isWithdrawn ? (
                         <span style={{ 
                           color: '#16a085', fontWeight: 'bold', background: '#e8f8f5', 
                           padding: '8px 15px', borderRadius: '20px', fontSize: '0.9rem',
                           whiteSpace: 'nowrap', display: 'inline-block' /* CHỐNG RỚT DÒNG TẠI ĐÂY */
                         }}>
                           ✅ Đã rút
                         </span>
                      ) : camp.isSuccess && camp.isEnded ? (
                        <button onClick={() => handleWithdraw(camp.address)} style={{ 
                          background: '#27ae60', color: 'white', padding: '8px 15px', 
                          border: 'none', borderRadius: '8px', cursor: 'pointer', fontWeight: 'bold',
                          whiteSpace: 'nowrap' /* CHỐNG RỚT DÒNG */
                        }}>
                          💰 Giải Ngân
                        </button>
                      ) : camp.isSuccess && !camp.isEnded ? (
                        <span style={{ 
                          fontSize: '0.85rem', color: '#f39c12', fontWeight: 'bold',
                          whiteSpace: 'nowrap', display: 'inline-block' /* CHỐNG RỚT DÒNG */
                        }}>
                          ⏳ Chờ hết hạn
                        </span>
                      ) : (
                        <span style={{ color: '#bdc3c7' }}>-</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

    </main>
  );
};

export default Admin;