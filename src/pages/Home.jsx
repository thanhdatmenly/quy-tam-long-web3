import { useState, useEffect, useRef } from "react"; 
import { useNavigate, Link } from "react-router-dom"; 
import { ethers } from "ethers";
import campaignAbi from "../contract/Campaign.json"; 
import Buy from "../components/Buy";
import Memos from "../components/Memos";
import { db } from "../firebase";
import { doc, getDoc } from "firebase/firestore";

const Home = ({ account, factoryContract, signer }) => {
  const navigate = useNavigate();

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

  const [campaignList, setCampaignList] = useState([]); 
  const [isLoadingList, setIsLoadingList] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedCampaign, setSelectedCampaign] = useState(null); 
  const [campaignState, setCampaignState] = useState({ contract: null }); 
  const [campaignData, setCampaignData] = useState({
    title: "", target: "0", raised: "0", progress: 0, image: "", expenses: []
  });
  const [activeTab, setActiveTab] = useState("story"); 

  const filteredCampaigns = campaignList.filter((camp) => camp.title.toLowerCase().includes(searchTerm.toLowerCase()));
  const totalPages = Math.ceil(filteredCampaigns.length / 3); 

  const scrollRef = useRef(null);
  const [isHovered, setIsHovered] = useState(false);
  const [currentPage, setCurrentPage] = useState(0);

  const smoothScrollTo = (element, target, duration) => {
    const start = element.scrollLeft;
    const change = target - start;
    const startTime = performance.now();

    const animateScroll = (currentTime) => {
      const elapsed = currentTime - startTime;
      const progress = Math.min(elapsed / duration, 1);
      const easeInOut = progress < 0.5 ? 4 * progress * progress * progress : 1 - Math.pow(-2 * progress + 2, 3) / 2;
      element.scrollLeft = start + change * easeInOut;
      if (elapsed < duration) requestAnimationFrame(animateScroll);
      else element.scrollLeft = target;
    };
    requestAnimationFrame(animateScroll);
  };

  useEffect(() => {
    let interval;
    if (!isHovered && filteredCampaigns.length > 0) {
      interval = setInterval(() => {
        if (scrollRef.current) {
          const container = scrollRef.current;
          const maxScroll = container.scrollWidth - container.clientWidth;
          const scrollAmount = container.clientWidth; 
          let nextTarget = container.scrollLeft + scrollAmount;
          if (container.scrollLeft >= maxScroll - 20) nextTarget = 0; 
          smoothScrollTo(container, nextTarget, 2000);
        }
      }, 3000); 
    }
    return () => clearInterval(interval);
  }, [isHovered, filteredCampaigns.length]);

  const handleScroll = () => {
    if (scrollRef.current) setCurrentPage(Math.round(scrollRef.current.scrollLeft / scrollRef.current.clientWidth));
  };

  // 🚀🚀 THUẬT TOÁN "TẢI THÁC NƯỚC" CHỐNG RATE LIMIT 🚀🚀
  useEffect(() => {
    const fetchAllCampaigns = async () => {
      if (!factoryContract || !factoryContract.runner) return;
      setIsLoadingList(true);
      setCampaignList([]); 

      try {
        const runnerToUse = factoryContract.runner;
        const addresses = await factoryContract.getDeployedCampaigns();
        const reversedAddresses = [...addresses].reverse();

        let currentList = [];

        // Chạy vòng lặp từng cái một để né bộ lọc chống Spam của Cronos
        for (let i = 0; i < reversedAddresses.length; i++) {
          const address = reversedAddresses[i];
          try {
            const contract = new ethers.Contract(address, campaignAbi.abi, runnerToUse);

            // 1. KÉO FIREBASE TRƯỚC (Nhanh & không bị chặn)
            let dbTitle = "Đang kết nối dữ liệu...";
            let imageUrl = "https://images.unsplash.com/photo-1488521787991-ed7bbaae773c?ixlib=rb-4.0.3";
            let storyText = "Đang tải chi tiết...";
            let expenses = []; 

            try {
              const docSnap = await getDoc(doc(db, "campaigns", address));
              if (docSnap.exists()) {
                const dbData = docSnap.data();
                dbTitle = dbData.title || dbTitle; // Cất tên này làm lốp dự phòng
                imageUrl = dbData.imageUrl || imageUrl;
                storyText = dbData.story || storyText;
                if(dbData.expenses) expenses = dbData.expenses; 
              }
            } catch (fErr) {}

            // 2. KÉO BLOCKCHAIN TỪ TỪ (Mục tiêu, Số tiền)
            const targetWei = await contract.getFunction("target")().catch(() => 0n);
            const raisedWei = await contract.raisedAmount().catch(() => 0n);
            const deadlineWei = await contract.deadline().catch(() => 0n);

            // Bỏ qua nếu hợp đồng rỗng
            if (Number(deadlineWei) === 0 && Number(targetWei) === 0) continue;

            // Nếu kéo tên từ Blockchain bị lỗi Spam, ta đắp tên Firebase vào ngay!
            const titleWei = await contract.title().catch(() => dbTitle);

            const targetTCRO = ethers.formatEther(targetWei);
            const raisedTCRO = ethers.formatEther(raisedWei);
            
            const newCamp = { 
              address, 
              title: titleWei !== "Đang kết nối dữ liệu..." ? titleWei : dbTitle, 
              target: targetTCRO, 
              raised: raisedTCRO, 
              progress: Number(targetTCRO) > 0 ? (Number(raisedTCRO) / Number(targetTCRO)) * 100 : 0, 
              image: imageUrl, 
              story: storyText, 
              expenses: expenses, 
              deadline: Number(deadlineWei) 
            };

            // BUNG LÊN MÀN HÌNH NGAY LẬP TỨC (Hiệu ứng thác nước)
            currentList = [...currentList, newCamp];
            setCampaignList(currentList); 

            // CÚ LỪA SERVER: Chờ 200ms trước khi hỏi tiếp để server Cronos không biết mình là Bot
            await new Promise(r => setTimeout(r, 200));

          } catch (err) { 
            console.log("Bỏ qua dự án lỗi:", address);
          }
        }
      } catch (error) { 
        console.error("Lỗi lấy dữ liệu tổng:", error); 
      }
      setIsLoadingList(false); // Chạy xong hết toàn bộ mới tắt chữ Loading
    };

    fetchAllCampaigns();
  }, [factoryContract]);
  // ==============================================================

  const openCampaignDetails = async (campaign) => {
    try {
      setSelectedCampaign(campaign.address); 
      setActiveTab("story"); 
      setCampaignData({
        ...campaign, 
        deadline: 9999999999, 
        owner: "Đang tải...",
        userContribution: "...",
        isWithdrawn: false 
      });
      
      const runnerToUse = factoryContract.runner;
      const checkProvider = runnerToUse.provider || runnerToUse; 
      
      const contract = new ethers.Contract(campaign.address, campaignAbi.abi, runnerToUse);
      setCampaignState({ contract });
      
      const currentAddress = (account && account !== "None") ? account : "0x0000000000000000000000000000000000000000";

      const [deadlineWei, ownerAddress, userContributionWei, balanceWei] = await Promise.all([
        contract.deadline().catch(() => 0n),
        contract.owner().catch(() => ""),
        contract.contributions(currentAddress).catch(() => 0n),
        checkProvider.getBalance(campaign.address).catch(() => 0n) 
      ]);

      const balanceInTCRO = Number(ethers.formatEther(balanceWei));
      const isWithdrawnStatus = balanceInTCRO < 0.00001 && Number(campaign.raised) > 0;

      setCampaignData({
        ...campaign, 
        deadline: Number(deadlineWei), 
        owner: ownerAddress.toLowerCase(),
        userContribution: ethers.formatEther(userContributionWei),
        isWithdrawn: isWithdrawnStatus 
      });
      
    } catch (error) {
      console.error("Lỗi khi tải chi tiết dự án:", error);
    }
  };

  const handleWithdraw = async () => {
    try {
      const tx = await campaignState.contract.withdraw();
      alert("⏳ Đang xử lý giải ngân...");
      await tx.wait();
      alert("🎉 Giải ngân thành công!");
      window.location.reload(); 
    } catch (error) { alert("Lỗi!"); }
  };

  const handleRefund = async () => {
    try {
      const tx = await campaignState.contract.refund();
      alert("⏳ Đang xử lý hoàn tiền...");
      await tx.wait();
      alert("✅ Đã hoàn tiền thành công!");
      window.location.reload();
    } catch (error) { alert("Lỗi!"); }
  };

  if (selectedCampaign) {
    const currentTime = Math.floor(Date.now() / 1000);
    const timeLeft = campaignData.deadline - currentTime;
    const daysLeft = timeLeft > 0 ? Math.ceil(timeLeft / (24 * 60 * 60)) : 0;
    const isEnded = currentTime >= campaignData.deadline;
    const isSuccess = Number(campaignData.raised) >= Number(campaignData.target);
    const isOwner = account && campaignData.owner && account.toLowerCase() === campaignData.owner.toLowerCase();
    const hasContributed = Number(campaignData.userContribution) > 0;

    return (
      <main className="project-detail-wrapper" style={{ maxWidth: '1200px', margin: '20px auto', padding: '0 20px', fontFamily: 'Arial, sans-serif' }}>
        <button onClick={() => setSelectedCampaign(null)} style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '10px 20px', background: '#ffffff', border: '1px solid #dcdde1', borderRadius: '25px', color: '#2c3e50', cursor: 'pointer', fontWeight: '600', fontSize: '1rem', marginBottom: '20px', boxShadow: '0 4px 10px rgba(0,0,0,0.03)', transition: 'all 0.2s ease' }} onMouseOver={(e) => { e.currentTarget.style.background = '#fcf2f2'; e.currentTarget.style.borderColor = '#fbced0'; e.currentTarget.style.transform = 'translateY(-2px)'; }} onMouseOut={(e) => { e.currentTarget.style.background = '#ffffff'; e.currentTarget.style.borderColor = '#dcdde1'; e.currentTarget.style.transform = 'translateY(0px)'; }}>
          <span style={{ fontSize: '1.2rem', color: '#f39c12' }}>←</span> Quay lại
        </button>

        <h2 style={{ fontSize: '1.8rem', color: '#1a1a1a', marginBottom: '25px', fontWeight: 'bold' }}>{campaignData.title}</h2>

        <div style={{ display: 'flex', gap: '30px', flexWrap: 'wrap', alignItems: 'flex-start' }}>
          <div style={{ flex: '1 1 65%', minWidth: '300px' }}>
            <img src={campaignData.image} alt="Campaign" style={{ width: '100%', borderRadius: '12px', objectFit: 'cover', maxHeight: '500px' }} />
            <div style={{ marginTop: '20px', background: '#fff', borderRadius: '12px', border: '1px solid #eaeaea', overflow: 'hidden' }}>
              <div style={{ display: 'flex', borderBottom: '1px solid #eaeaea', overflowX: 'auto' }}>
                <div onClick={() => setActiveTab("story")} style={{ padding: '15px 20px', borderBottom: activeTab === "story" ? '3px solid #f39c12' : '3px solid transparent', color: activeTab === "story" ? '#f39c12' : '#7f8c8d', fontWeight: activeTab === "story" ? 'bold' : 'normal', cursor: 'pointer', transition: 'all 0.2s', whiteSpace: 'nowrap' }}>Câu chuyện & Hoạt động</div>
                <div onClick={() => setActiveTab("supporters")} style={{ padding: '15px 20px', borderBottom: activeTab === "supporters" ? '3px solid #f39c12' : '3px solid transparent', color: activeTab === "supporters" ? '#f39c12' : '#7f8c8d', fontWeight: activeTab === "supporters" ? 'bold' : 'normal', cursor: 'pointer', transition: 'all 0.2s', whiteSpace: 'nowrap' }}>Danh sách ủng hộ</div>
                <div onClick={() => setActiveTab("expenses")} style={{ padding: '15px 20px', borderBottom: activeTab === "expenses" ? '3px solid #f39c12' : '3px solid transparent', color: activeTab === "expenses" ? '#f39c12' : '#7f8c8d', fontWeight: activeTab === "expenses" ? 'bold' : 'normal', cursor: 'pointer', transition: 'all 0.2s', whiteSpace: 'nowrap' }}>📊 Sao kê minh bạch</div>
              </div>
              <div style={{ padding: '25px', color: '#4a4a4a', lineHeight: '1.8', minHeight: '300px' }}>
                
                {activeTab === "story" && <div style={{ whiteSpace: 'pre-wrap', fontSize: '1.05rem' }}>{campaignData.story}</div>}
                
                {activeTab === "supporters" && <div><h3 style={{ fontSize: '1.2rem', color: '#1a1a1a', marginBottom: '20px', marginTop: 0 }}>Danh sách người ủng hộ chiến dịch</h3><Memos state={campaignState} /></div>}
                
                {activeTab === "expenses" && (
                  <div>
                    <h3 style={{ fontSize: '1.2rem', color: '#1a1a1a', marginBottom: '20px', marginTop: 0 }}>Báo cáo chi tiêu dự án</h3>
                    
                    {(() => {
                      const totalSpent = campaignData.expenses?.reduce((sum, exp) => sum + exp.amount, 0) || 0;
                      const remaining = Number(campaignData.raised) - totalSpent;
                      return (
                        <div style={{ display: 'flex', gap: '15px', marginBottom: '30px', flexWrap: 'wrap' }}>
                          <div style={{ background: '#f0fdf4', padding: '15px', borderRadius: '10px', flex: 1, minWidth: '150px', border: '1px solid #bbf7d0' }}>
                            <p style={{ margin: '0 0 5px 0', fontSize: '0.85rem', color: '#166534' }}>Tổng đã quyên góp</p>
                            <p style={{ margin: 0, fontSize: '1.2rem', fontWeight: 'bold', color: '#15803d' }}>{campaignData.raised} TCRO</p>
                          </div>
                          <div style={{ background: '#fef2f2', padding: '15px', borderRadius: '10px', flex: 1, minWidth: '150px', border: '1px solid #fecaca' }}>
                            <p style={{ margin: '0 0 5px 0', fontSize: '0.85rem', color: '#991b1b' }}>Tổng đã chi tiêu</p>
                            <p style={{ margin: 0, fontSize: '1.2rem', fontWeight: 'bold', color: '#b91c1c' }}>{totalSpent} TCRO</p>
                          </div>
                          <div style={{ background: '#f0f9ff', padding: '15px', borderRadius: '10px', flex: 1, minWidth: '150px', border: '1px solid #bae6fd' }}>
                            <p style={{ margin: '0 0 5px 0', fontSize: '0.85rem', color: '#075985' }}>Còn tồn quỹ</p>
                            <p style={{ margin: 0, fontSize: '1.2rem', fontWeight: 'bold', color: '#0369a1' }}>{remaining > 0 ? remaining.toFixed(4) : 0} TCRO</p>
                          </div>
                        </div>
                      );
                    })()}

                    {(!campaignData.expenses || campaignData.expenses.length === 0) ? (
                      <p style={{ textAlign: 'center', color: '#95a5a6', padding: '30px', border: '1px dashed #ccc', borderRadius: '10px' }}>Chưa có bản ghi chi tiêu nào được cập nhật.</p>
                    ) : (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '15px' }}>
                        {campaignData.expenses.map((exp, idx) => (
                          <div key={idx} style={{ display: 'flex', gap: '20px', padding: '20px', border: '1px solid #eaeaea', borderRadius: '12px', background: '#fcfcfc', alignItems: 'center' }}>
                            <img src={exp.image} alt="Hóa đơn" style={{ width: '120px', height: '120px', objectFit: 'cover', borderRadius: '8px', border: '1px solid #ddd' }} />
                            <div>
                              <h4 style={{ margin: '0 0 8px 0', fontSize: '1.1rem', color: '#2c3e50' }}>{exp.name}</h4>
                              <p style={{ margin: '0 0 8px 0', color: '#e74c3c', fontWeight: 'bold', fontSize: '1.1rem' }}>- {exp.amount} TCRO</p>
                              <p style={{ margin: 0, fontSize: '0.85rem', color: '#7f8c8d' }}>📅 {new Date(exp.date).toLocaleDateString('vi-VN')} {new Date(exp.date).toLocaleTimeString('vi-VN')}</p>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>

          <div style={{ flex: '1 1 30%', minWidth: '300px', position: 'sticky', top: '20px' }}>
            <div style={{ background: '#fff', borderRadius: '12px', padding: '25px', border: '1px solid #eaeaea', boxShadow: '0 4px 12px rgba(0,0,0,0.05)' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '15px', borderBottom: '1px dashed #eaeaea', paddingBottom: '15px', marginBottom: '15px' }}>
                <div style={{ width: '45px', height: '45px', borderRadius: '50%', background: '#f39c12', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 'bold', fontSize: '1.2rem' }}>{campaignData.owner.substring(2, 4).toUpperCase()}</div>
                <div>
                  <p style={{ margin: 0, fontSize: '0.85rem', color: '#7f8c8d' }}>Người vận động</p>
                  <p style={{ margin: 0, fontWeight: 'bold', color: '#1a1a1a' }}>Ví: {campaignData.owner.substring(0, 6)}...{campaignData.owner.substring(38)}</p>
                </div>
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '20px' }}>
                <div><p style={{ margin: '0 0 5px 0', fontSize: '0.85rem', color: '#7f8c8d', display: 'flex', alignItems: 'center', gap: '5px' }}>🎯 Mục tiêu</p><p style={{ margin: 0, fontWeight: 'bold', color: '#1a1a1a' }}>{campaignData.target} TCRO</p></div>
                <div style={{ textAlign: 'right' }}><p style={{ margin: '0 0 5px 0', fontSize: '0.85rem', color: '#7f8c8d', display: 'flex', alignItems: 'center', gap: '5px', justifyContent: 'flex-end' }}>⏳ Thời gian còn</p><p style={{ margin: 0, fontWeight: 'bold', color: '#1a1a1a' }}>{isEnded ? "Đã kết thúc" : `${daysLeft} ngày`}</p></div>
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', marginBottom: '10px' }}>
                <p style={{ margin: 0, color: '#7f8c8d', fontSize: '0.9rem' }}>Đã đạt được <span style={{ color: '#f39c12', fontWeight: 'bold', fontSize: '1.1rem' }}>{campaignData.raised} TCRO</span></p>
                <p style={{ margin: 0, fontWeight: 'bold', color: '#7f8c8d' }}>{campaignData.progress.toFixed(1)}%</p>
              </div>

              <div style={{ width: '100%', height: '8px', background: '#f0f0f0', borderRadius: '4px', marginBottom: '25px', overflow: 'hidden' }}>
                <div style={{ width: `${campaignData.progress}%`, height: '100%', background: '#f39c12', borderRadius: '4px' }}></div>
              </div>

              <div>
                {isSuccess ? (
                  <div style={{ textAlign: 'center' }}>
                    <p style={{ color: '#27ae60', fontWeight: 'bold', margin: '0 0 10px 0' }}>🎉 Đã đạt mục tiêu!</p>
                    {campaignData.isWithdrawn ? (
                      <div style={{ padding: '15px', background: '#e8f8f5', color: '#16a085', borderRadius: '8px', fontSize: '1rem', fontWeight: 'bold', border: '1px solid #a3e4d7' }}>✅ Đã giải ngân về Quỹ</div>
                    ) : isEnded ? (
                      isOwner ? ( <button onClick={handleWithdraw} style={{ width: '100%', padding: '15px', background: '#27ae60', color: '#fff', border: 'none', borderRadius: '8px', fontWeight: 'bold', cursor: 'pointer', fontSize: '1rem' }}>💰 Giải Ngân Về Quỹ</button> ) : ( <div style={{ padding: '12px', background: '#f0fdf4', color: '#166534', borderRadius: '8px', fontSize: '0.9rem' }}>Ban quản trị đang xử lý giải ngân.</div> )
                    ) : ( <div style={{ padding: '12px', background: '#fffbeb', color: '#b45309', borderRadius: '8px', fontSize: '0.9rem' }}>Chờ hết hạn để giải ngân.</div> )}
                  </div>
                ) : isEnded && !isSuccess ? (
                  <div style={{ textAlign: 'center' }}>
                    <p style={{ color: '#e74c3c', fontWeight: 'bold', margin: '0 0 10px 0' }}>Thất bại (Chưa đủ vốn)</p>
                    {hasContributed ? ( <button onClick={handleRefund} style={{ width: '100%', padding: '15px', background: '#e74c3c', color: '#fff', border: 'none', borderRadius: '8px', fontWeight: 'bold', cursor: 'pointer', fontSize: '1rem' }}>🔄 Rút Lại Tiền Ủng Hộ</button> ) : ( <div style={{ padding: '12px', background: '#fef2f2', color: '#991b1b', borderRadius: '8px', fontSize: '0.9rem' }}>Dự án đã đóng góp.</div> )}
                  </div>
                ) : (
                  account === "None" || !account ? ( <button onClick={() => alert("Vui lòng đăng nhập ví ở góc trên!")} style={{ width: '100%', padding: '15px', background: '#f0f0f0', color: '#a0a0a0', border: 'none', borderRadius: '8px', fontWeight: 'bold', cursor: 'not-allowed', fontSize: '1rem' }}>🔒 Đăng nhập để ủng hộ</button> ) : ( <Buy state={campaignState} /> )
                )}
              </div>

              <div style={{ marginTop: '20px', textAlign: 'center', borderTop: '1px solid #eee', paddingTop: '15px' }}>
                <a href={`https://explorer.cronos.org/testnet/address/${campaignData.address}`} target="_blank" rel="noreferrer" style={{ color: '#2980b9', fontSize: '0.9rem', textDecoration: 'none', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '5px' }}>
                  🔍 Xác minh dòng tiền trên Blockchain
                </a>
              </div>
            </div>
          </div>
        </div>

        {/* === THÊM MỤC: CÁC CHIẾN DỊCH KHÁC TẠI ĐÂY === */}
        <div style={{ marginTop: '60px', paddingTop: '40px', borderTop: '2px dashed #ecf0f1' }}>
          <h3 style={{ fontSize: '1.6rem', color: '#2c3e50', marginBottom: '30px', fontWeight: 'bold' }}>
             🌍 Các chiến dịch khác có thể bạn quan tâm
          </h3>
          
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))', gap: '25px' }}>
            {campaignList
              .filter(camp => camp.address !== selectedCampaign) 
              .slice(0, 3) 
              .map(camp => (
                <div 
                  key={camp.address}
                  onClick={() => {
                    openCampaignDetails(camp); 
                    window.scrollTo({ top: 0, behavior: 'smooth' }); 
                  }} 
                  style={{ background: '#fff', borderRadius: '15px', overflow: 'hidden', boxShadow: '0 4px 15px rgba(0,0,0,0.05)', cursor: 'pointer', transition: 'transform 0.2s ease', border: '1px solid #f1f2f6', display: 'flex', flexDirection: 'column' }}
                  onMouseOver={(e) => e.currentTarget.style.transform = 'translateY(-6px)'}
                  onMouseOut={(e) => e.currentTarget.style.transform = 'translateY(0)'}
                >
                  <div style={{ position: 'relative', height: '200px', width: '100%' }}>
                    <img src={camp.image} alt={camp.title} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                    <div style={{ position: 'absolute', bottom: 0, left: 0, right: 0, background: 'linear-gradient(to top, rgba(0,0,0,0.9) 0%, rgba(0,0,0,0.4) 50%, transparent 100%)', padding: '15px', display: 'flex', flexDirection: 'column', justifyContent: 'flex-end' }}>
                      <span style={{ color: '#fff', fontWeight: 'bold', fontSize: '1.2rem', textShadow: '1px 1px 3px rgba(0,0,0,0.5)' }}>
                        {camp.raised} TCRO
                      </span>
                    </div>
                  </div>

                  <div style={{ padding: '20px', display: 'flex', flexDirection: 'column', flexGrow: 1, justifyContent: 'space-between' }}>
                    <h4 style={{ margin: '0 0 15px 0', fontSize: '1.05rem', color: '#1a1a1a', lineHeight: '1.4' }}>{camp.title}</h4>
                    
                    <div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '5px', fontSize: '0.85rem', color: '#7f8c8d', fontWeight: 'bold' }}>
                        <span>Tiến độ</span>
                        <span style={{ color: '#f39c12' }}>{camp.progress.toFixed(0)}%</span>
                      </div>
                      <div style={{ width: '100%', height: '6px', background: '#f0f0f0', borderRadius: '3px', overflow: 'hidden' }}>
                        <div style={{ width: `${camp.progress}%`, height: '100%', background: '#f39c12', borderRadius: '3px' }}></div>
                      </div>
                    </div>
                  </div>
                </div>
            ))}
          </div>
        </div>
      </main>
    );
  }

  return (
    <main className="project-container" style={{ flexDirection: 'column', marginTop: '20px' }}>
      
      <div style={{ width: '100%', height: '700px', backgroundImage: 'url("https://cdn.tienphong.vn/images/6d2c3836cc8836afa1de1ad196e2f4a4ccb856250cd4a1263a548162777dbd260ebab55a5300b918fd8170f64202ebcf/tang-qua-8.jpg")', backgroundSize: 'cover', backgroundPosition: 'center', display: 'flex', alignItems: 'center', justifyContent: 'flex-start', paddingLeft: '10%', position: 'relative' }}>
        <div style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.3)', zIndex: 1 }}></div>
        <div style={{ zIndex: 2, maxWidth: '600px' }}>
          <h2 style={{ fontSize: '3.5rem', margin: '0 0 10px 0', color: '#fff', fontStyle: 'italic', textShadow: '2px 2px 8px rgba(0,0,0,0.8)' }}>"Mỗi người một chút<br/>Ít thôi nhưng đều đặn"</h2>
          <p style={{ color: '#ecf0f1', fontSize: '1.2rem', textShadow: '1px 1px 5px rgba(0,0,0,0.8)', marginLeft: '20px' }}>- Quỹ Trò Nghèo Vùng Cao -</p>
        </div>
      </div>

      <div style={{ padding: '40px 0' }}>
        <div style={{ display: 'flex', gap: '40px', padding: '20px 0 50px 0', justifyContent: 'center', flexWrap: 'wrap' }}>
          {CATEGORIES.map((cat) => (
            <div key={cat.id} onClick={() => navigate(`/category/${cat.id}`)} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '15px', minWidth: '80px', cursor: 'pointer', transition: 'all 0.3s ease', opacity: 0.5 }} onMouseOver={(e) => { e.currentTarget.style.transform = 'translateY(-5px)'; e.currentTarget.style.opacity = '1'; }} onMouseOut={(e) => { e.currentTarget.style.transform = 'translateY(0)'; e.currentTarget.style.opacity = '0.5'; }}>
              <div style={{ width: '75px', height: '75px', borderRadius: '50%', backgroundColor: '#fffaf0', display: 'flex', alignItems: 'center', justifyContent: 'center', border: '1px solid #fce4ec', boxShadow: '0 4px 10px rgba(0,0,0,0.04)' }}>
                <img src={cat.icon} alt={cat.name} style={{ width: '40px', height: '40px', objectFit: 'contain' }} />
              </div>
              <span style={{ fontSize: '1.05rem', fontWeight: 'bold', color: '#2c3e50', textAlign: 'center' }}>{cat.name}</span>
            </div>
          ))}
        </div>
        
        <div style={{ marginBottom: '50px', display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
          <div style={{ position: 'relative', width: '100%', maxWidth: '550px' }}>
            <span style={{ position: 'absolute', left: '20px', top: '50%', transform: 'translateY(-50%)' }}>🔍</span>
            <input type="text" placeholder="Tìm kiếm tên dự án..." value={searchTerm} onChange={(e) => setSearchTerm(e.target.value)} style={{ width: '100%', padding: '16px 20px 16px 50px', borderRadius: '30px', border: '1px solid #dcdde1', background: '#ffffff', color: '#2c3e50', outline: 'none', boxShadow: '0 4px 20px rgba(0,0,0,0.05)', fontSize: '1.1rem' }} />
          </div>
        </div>

        <div style={{ maxWidth: '1190px', margin: '0 auto' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', marginBottom: '20px', padding: '0 10px' }}>
            <h2 style={{ margin: 0, fontSize: '1.8rem', color: '#4a4a4a', fontWeight: 'bold' }}>Chiến dịch của Tổ chức / Cá nhân</h2>
            <Link to="/category/all" style={{ textDecoration: 'none', color: '#7f8c8d', fontWeight: 'bold', fontSize: '0.95rem', transition: 'color 0.2s' }} onMouseOver={(e) => e.target.style.color = '#e67e22'} onMouseOut={(e) => e.target.style.color = '#7f8c8d'}>Xem tất cả ➔</Link>
          </div>

          {isLoadingList && campaignList.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '50px', color: 'var(--primary-green)' }}><h2>⏳ Đang tải dữ liệu...</h2></div>
          ) : filteredCampaigns.length === 0 ? (
            <p style={{color: 'var(--text-muted)', textAlign: 'center'}}>Không tìm thấy dự án nào.</p>
          ) : (
            <>
              <div ref={scrollRef} onMouseEnter={() => setIsHovered(true)} onMouseLeave={() => setIsHovered(false)} onScroll={handleScroll} style={{ display: 'flex', gap: '25px', overflowX: 'auto', paddingBottom: '10px', scrollbarWidth: 'none', msOverflowStyle: 'none' }}>
                {filteredCampaigns.map((camp) => (
                  <div key={camp.address} onClick={() => openCampaignDetails(camp)} style={{ minWidth: '380px', maxWidth: '380px', flex: '0 0 auto', background: '#fff', borderRadius: '20px', overflow: 'hidden', boxShadow: '0 4px 15px rgba(0,0,0,0.06)', cursor: 'pointer', transition: 'transform 0.2s ease', border: '1px solid #f1f2f6', display: 'flex', flexDirection: 'column' }} onMouseOver={(e) => e.currentTarget.style.transform = 'translateY(-6px)'} onMouseOut={(e) => e.currentTarget.style.transform = 'translateY(0)'}>
                    <div style={{ position: 'relative', height: '400px', width: '100%' }}>
                      <img src={camp.image} alt={camp.title} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                      <div style={{ position: 'absolute', bottom: 0, left: 0, right: 0, background: 'linear-gradient(to top, rgba(0,0,0,0.9) 0%, rgba(0,0,0,0.6) 40%, transparent 100%)', padding: '20px', display: 'flex', flexDirection: 'column', justifyContent: 'flex-end' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', marginBottom: '10px', paddingRight: '70px' }}>
                          <span style={{ color: '#fff', fontWeight: 'bold', fontSize: '1.2rem', textShadow: '1px 1px 3px rgba(0,0,0,0.5)' }}>{camp.raised} TCRO</span>
                          <span style={{ color: '#fff', fontWeight: 'bold', fontSize: '1rem', textShadow: '1px 1px 3px rgba(0,0,0,0.5)' }}>{camp.progress.toFixed(0)}%</span>
                        </div>
                        <div style={{ width: 'calc(100% - 70px)', height: '6px', background: 'rgba(255,255,255,0.3)', borderRadius: '3px', overflow: 'hidden' }}><div style={{ width: `${camp.progress}%`, height: '100%', background: 'linear-gradient(90deg, #f39c12, #e67e22)', borderRadius: '3px' }}></div></div>
                      </div>
                      <div style={{ position: 'absolute', bottom: '15px', right: '15px', width: '50px', height: '50px', background: '#ffffff', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', boxShadow: '0 4px 10px rgba(0,0,0,0.3)', zIndex: 2 }}><span style={{ fontSize: '1.4rem' }}>🧡</span></div>
                    </div>
                    <div style={{ padding: '20px', background: '#fff', flexGrow: 1, display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
                      <h3 style={{ margin: '0 0 10px 0', fontSize: '1.1rem', color: '#1a1a1a', lineHeight: '1.4' }}>{camp.title}</h3>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '15px', paddingTop: '15px', borderTop: '1px solid #f1f2f6' }}>
                        <span style={{ color: '#7f8c8d', fontSize: '0.85rem' }}>Đích: {camp.target} TCRO</span>
                        {(() => {
                          const currentTime = Math.floor(Date.now() / 1000);
                          const timeLeft = camp.deadline - currentTime;
                          const daysLeft = timeLeft > 0 ? Math.ceil(timeLeft / (24 * 60 * 60)) : 0;
                          const isEnded = currentTime >= camp.deadline;
                          return <span style={{ color: isEnded ? '#e74c3c' : '#7f8c8d', fontSize: '0.85rem', fontWeight: isEnded ? 'bold' : 'normal', display: 'flex', alignItems: 'center', gap: '5px' }}>{isEnded ? "Đã kết thúc" : `⏳ Còn ${daysLeft} ngày`}</span>;
                        })()}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
              {totalPages > 1 && (
                <div style={{ display: 'flex', justifyContent: 'center', gap: '8px', marginTop: '20px', marginBottom: '20px' }}>
                  {Array.from({ length: totalPages }).map((_, index) => (
                    <div key={index} onClick={() => { if (scrollRef.current) smoothScrollTo(scrollRef.current, index * scrollRef.current.clientWidth, 1500); }} style={{ height: '10px', width: currentPage === index ? '30px' : '10px', backgroundColor: currentPage === index ? '#f39c12' : '#ffeaa7', borderRadius: '10px', transition: 'all 0.3s ease', cursor: 'pointer' }} />
                  ))}
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {/* === THỐNG KÊ ĐỒNG HÀNH CÙNG CỘNG ĐỒNG === */}
      <div style={{ padding: '80px 20px', background: '#ffffff', borderTop: '1px solid #f1f2f6', marginTop: '60px', width: '100%' }}>
        <div style={{ maxWidth: '1200px', margin: '0 auto' }}>
          
          <div style={{ textAlign: 'center', marginBottom: '60px' }}>
            <h2 style={{ fontSize: '2.2rem', color: '#2c3e50', fontWeight: 'bold', lineHeight: '1.4' }}>
              Đồng hành cùng cộng đồng <br/> thiện nguyện minh bạch từ năm 2024
            </h2>
          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '50px', justifyContent: 'center' }}>
            
            <div style={{ flex: '1 1 400px', display: 'flex', justifyContent: 'center' }}>
              <img 
                src="https://cdn-icons-png.flaticon.com/512/3389/3389081.png" 
                alt="Network" 
                style={{ width: '100%', maxWidth: '350px', objectFit: 'contain', opacity: 0.9 }} 
              />
            </div>

            <div style={{ flex: '1 1 500px', display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: '40px 20px' }}>
              
              <div>
                <p style={{ margin: '0 0 10px 0', color: '#7f8c8d', fontSize: '1rem', display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <span style={{ width: '12px', height: '12px', borderRadius: '50%', background: '#8e44ad', display: 'inline-block' }}></span>
                  Tổ chức
                </p>
                <p style={{ margin: 0, fontSize: '2rem', fontWeight: 'bold', color: '#2c3e50' }}>12</p>
              </div>

              <div>
                <p style={{ margin: '0 0 10px 0', color: '#7f8c8d', fontSize: '1rem', display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <span style={{ width: '12px', height: '12px', borderRadius: '50%', background: '#1abc9c', display: 'inline-block' }}></span>
                  Cá nhân
                </p>
                <p style={{ margin: 0, fontSize: '2rem', fontWeight: 'bold', color: '#2c3e50' }}>1.613</p>
              </div>

              <div>
                <p style={{ margin: '0 0 10px 0', color: '#7f8c8d', fontSize: '1rem', display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <span style={{ width: '12px', height: '12px', borderRadius: '50%', background: '#e74c3c', display: 'inline-block' }}></span>
                  Chiến dịch (Thực tế)
                </p>
                <p style={{ margin: 0, fontSize: '2rem', fontWeight: 'bold', color: '#2c3e50' }}>
                  {campaignList.length}
                </p>
              </div>

              <div>
                <p style={{ margin: '0 0 10px 0', color: '#7f8c8d', fontSize: '1rem', display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <span style={{ width: '12px', height: '12px', borderRadius: '50%', background: '#27ae60', display: 'inline-block' }}></span>
                  Thành viên
                </p>
                <p style={{ margin: 0, fontSize: '2rem', fontWeight: 'bold', color: '#2c3e50' }}>2.272</p>
              </div>

              <div>
                <p style={{ margin: '0 0 10px 0', color: '#7f8c8d', fontSize: '1rem', display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <span style={{ width: '12px', height: '12px', borderRadius: '50%', background: '#f39c12', display: 'inline-block' }}></span>
                  Lượt ủng hộ
                </p>
                <p style={{ margin: 0, fontSize: '2rem', fontWeight: 'bold', color: '#2c3e50' }}>6.421</p>
              </div>

              <div>
                <p style={{ margin: '0 0 10px 0', color: '#7f8c8d', fontSize: '1rem', display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <span style={{ width: '12px', height: '12px', borderRadius: '50%', background: '#3498db', display: 'inline-block' }}></span>
                  Tổng TCRO đã nhận
                </p>
                <p style={{ margin: 0, fontSize: '2rem', fontWeight: 'bold', color: '#2c3e50' }}>
                  {campaignList.reduce((sum, camp) => sum + Number(camp.raised), 0).toFixed(4)}
                </p>
              </div>

            </div>
          </div>
        </div>
      </div>

    </main>
  );
};

export default Home;