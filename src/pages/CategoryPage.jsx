import { useState, useEffect } from "react";
import { useParams, Link, useNavigate } from "react-router-dom"; // THÊM useNavigate
import { ethers } from "ethers";
import campaignAbi from "../contract/Campaign.json"; 
import Buy from "../components/Buy";
import Memos from "../components/Memos";
import { db } from "../firebase";
import { doc, getDoc } from "firebase/firestore";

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

const CategoryPage = ({ account, factoryContract, signer }) => {
  const { categoryId } = useParams(); 
  const navigate = useNavigate(); // KHỞI TẠO ĐIỀU HƯỚNG
  
  const currentCategory = categoryId === "all" 
    ? { id: "all", name: "Tất cả chiến dịch", icon: "https://cdn-icons-png.flaticon.com/512/718/718398.png" } 
    : CATEGORIES.find(c => c.id === categoryId) || { name: "Danh mục", icon: "" };

  const [campaignList, setCampaignList] = useState([]); 
  const [isLoading, setIsLoading] = useState(false); 
  const [selectedCampaign, setSelectedCampaign] = useState(null); 
  const [campaignState, setCampaignState] = useState({ contract: null }); 
  
  const [campaignData, setCampaignData] = useState({
    title: "", target: "0", raised: "0", progress: 0, image: "", expenses: []
  });
  const [activeTab, setActiveTab] = useState("story");

  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 12;

  useEffect(() => {
    setCurrentPage(1);
  }, [categoryId]);

  useEffect(() => {
    const fetchCategoryCampaigns = async () => {
      if (factoryContract) {
        setIsLoading(true); 
        try {
          const addresses = await factoryContract.getDeployedCampaigns();
          const provider = factoryContract.runner?.provider || factoryContract.provider;

          const detailedCampaigns = await Promise.all(
            addresses.map(async (address) => {
              try {
                const contract = new ethers.Contract(address, campaignAbi.abi, provider);
                const code = await provider.getCode(address);
                if (code === "0x" || code === "0x0") return null;

                const [title, targetWei, raisedWei, deadlineWei] = await Promise.all([
                  contract.title().catch(()=>""),
                  contract.getFunction("target")().catch(()=>0n),
                  contract.raisedAmount().catch(()=>0n),
                  contract.deadline().catch(()=>0)
                ]);

                const targetTCRO = ethers.formatEther(targetWei);
                const raisedTCRO = ethers.formatEther(raisedWei);
                
                let imageUrl = "https://images.unsplash.com/photo-1488521787991-ed7bbaae773c?ixlib=rb-4.0.3";
                let category = "khac";
                let expenses = [];

                try {
                  const docSnap = await getDoc(doc(db, "campaigns", address));
                  if (docSnap.exists()) {
                    const dbData = docSnap.data();
                    imageUrl = dbData.imageUrl || imageUrl;
                    category = dbData.category || "khac";
                    if(dbData.expenses) expenses = dbData.expenses;
                  }
                } catch (fErr) { console.warn("Firebase kẹt"); }

                const campaignObj = { 
                  address, title, target: targetTCRO, raised: raisedTCRO, 
                  progress: Number(targetTCRO) > 0 ? (Number(raisedTCRO) / Number(targetTCRO)) * 100 : 0, 
                  image: imageUrl, category, expenses: expenses, deadline: Number(deadlineWei) 
                };

                if (categoryId === "all" || category === categoryId) {
                  return campaignObj;
                }
                return null;
              } catch (err) { return null; }
            })
          );
          setCampaignList(detailedCampaigns.filter(c => c !== null).reverse());
        } catch (error) {
          console.error("Lỗi trang danh mục:", error);
        }
        setIsLoading(false);
      }
    };
    fetchCategoryCampaigns();
  }, [factoryContract, categoryId]);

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
      
      const runner = signer || factoryContract.runner?.provider || factoryContract.provider;
      const checkProvider = factoryContract.runner?.provider || factoryContract.provider; 
      
      const contract = new ethers.Contract(campaign.address, campaignAbi.abi, runner);
      setCampaignState({ contract });
      
      const currentAddress = (account && account !== "None") ? account : "0x0000000000000000000000000000000000000000";

      const [deadlineWei, ownerAddress, userContributionWei, balanceWei] = await Promise.all([
        contract.deadline(),
        contract.owner(),
        contract.contributions(currentAddress),
        checkProvider.getBalance(campaign.address) 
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
      alert("⏳ Đang xử lý giải ngân, vui lòng chờ...");
      await tx.wait();
      alert("🎉 Giải ngân thành công! Tiền đã về ví Admin.");
      window.location.reload(); 
    } catch (error) {
      console.error(error);
      alert("Lỗi: Bạn không đủ quyền hoặc chưa đủ điều kiện rút!");
    }
  };

  const handleRefund = async () => {
    try {
      const tx = await campaignState.contract.refund();
      alert("⏳ Đang xử lý hoàn tiền, vui lòng chờ...");
      await tx.wait();
      alert("✅ Đã hoàn tiền thành công về ví của bạn!");
      window.location.reload();
    } catch (error) {
      console.error(error);
      alert("Lỗi: Giao dịch thất bại!");
    }
  };

  const totalPages = Math.ceil(campaignList.length / itemsPerPage);
  const indexOfLastItem = currentPage * itemsPerPage;
  const indexOfFirstItem = indexOfLastItem - itemsPerPage;
  const currentCampaigns = campaignList.slice(indexOfFirstItem, indexOfLastItem);

  const paginate = (pageNumber) => {
    setCurrentPage(pageNumber);
    window.scrollTo({ top: 0, behavior: 'smooth' });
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
        <button 
          onClick={() => setSelectedCampaign(null)} 
          style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '10px 20px', background: '#ffffff', border: '1px solid #dcdde1', borderRadius: '25px', color: '#2c3e50', cursor: 'pointer', fontWeight: '600', fontSize: '1rem', marginBottom: '20px', boxShadow: '0 4px 10px rgba(0,0,0,0.03)', transition: 'all 0.2s ease' }}
          onMouseOver={(e) => { e.currentTarget.style.background = '#fcf2f2'; e.currentTarget.style.borderColor = '#fbced0'; e.currentTarget.style.transform = 'translateY(-2px)'; }}
          onMouseOut={(e) => { e.currentTarget.style.background = '#ffffff'; e.currentTarget.style.borderColor = '#dcdde1'; e.currentTarget.style.transform = 'translateY(0px)'; }}
        >
          <span style={{ fontSize: '1.2rem', color: '#f39c12' }}>←</span> Quay lại danh sách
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
                              <p style={{ margin: 0, fontSize: '0.85rem', color: '#7f8c8d' }}>📅 {new Date(exp.date).toLocaleDateString('vi-VN')}</p>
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
                  account === "None" || !account ? ( <button onClick={() => alert("Vui lòng đăng nhập ví!")} style={{ width: '100%', padding: '15px', background: '#f0f0f0', color: '#a0a0a0', border: 'none', borderRadius: '8px', fontWeight: 'bold', cursor: 'not-allowed', fontSize: '1rem' }}>🔒 Đăng nhập để ủng hộ</button> ) : ( <Buy state={campaignState} /> )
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
      </main>
    );
  }

  return (
    <main className="project-container" style={{ flexDirection: 'column', marginTop: '40px', maxWidth: '1200px', margin: '40px auto' }}>
      
      <Link to="/" style={{ textDecoration: 'none', color: '#7f8c8d', display: 'flex', alignItems: 'center', gap: '5px', marginBottom: '20px', fontWeight: 'bold' }}>
        ← Quay lại Trang chủ
      </Link>

      <div style={{ textAlign: 'center', marginBottom: '20px' }}>
        <h2 style={{ fontSize: '2.5rem', color: '#e67e22', margin: '0 0 20px 0', display: 'flex', justifyContent: 'center', alignItems: 'center', gap: '15px' }}>
          <img src={currentCategory.icon} alt="icon" style={{ width: '40px' }}/>
          {currentCategory.name}
        </h2>
      </div>

      {/* === BỘ LỌC DANH MỤC VÀ NÚT REFRESH TẠI ĐÂY === */}
      <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', gap: '15px', marginBottom: '30px', flexWrap: 'wrap' }}>
        
        {/* Dropdown chọn Danh mục */}
        <div style={{ position: 'relative' }}>
          <select 
            value={categoryId} 
            onChange={(e) => navigate(`/category/${e.target.value}`)}
            style={{ 
              padding: '10px 35px 10px 15px', borderRadius: '8px', border: '1px solid #dcdde1', 
              outline: 'none', cursor: 'pointer', fontSize: '1rem', color: '#2c3e50', 
              background: '#fff', appearance: 'none', minWidth: '200px', boxShadow: '0 2px 8px rgba(0,0,0,0.03)' 
            }}
          >
            <option value="all">📁 Tất cả danh mục</option>
            {CATEGORIES.map(cat => (
              <option key={cat.id} value={cat.id}>{cat.name}</option>
            ))}
          </select>
          <span style={{ position: 'absolute', right: '12px', top: '50%', transform: 'translateY(-50%)', pointerEvents: 'none', fontSize: '0.8rem', color: '#7f8c8d' }}>
            ▼
          </span>
        </div>

        {/* Nút Load lại trang */}
        <button 
          onClick={() => window.location.reload()}
          title="Tải lại dữ liệu mới nhất"
          style={{ 
            padding: '10px 15px', borderRadius: '8px', border: '1px solid #dcdde1', 
            background: '#fff', cursor: 'pointer', fontSize: '1.2rem', display: 'flex', 
            alignItems: 'center', justifyContent: 'center', boxShadow: '0 2px 8px rgba(0,0,0,0.03)',
            transition: 'all 0.2s', color: '#7f8c8d'
          }}
          onMouseOver={(e) => { e.currentTarget.style.borderColor = '#e67e22'; e.currentTarget.style.color = '#e67e22'; }}
          onMouseOut={(e) => { e.currentTarget.style.borderColor = '#dcdde1'; e.currentTarget.style.color = '#7f8c8d'; }}
        >
          🔄
        </button>
      </div>
      {/* ================================================== */}

      <div style={{ display: 'flex', justifyContent: 'center', gap: '30px', borderBottom: '1px solid #eaeaea', paddingBottom: '10px', maxWidth: '400px', margin: '0 auto 30px auto' }}>
        <span style={{ color: '#e67e22', fontWeight: 'bold', borderBottom: '3px solid #e67e22', paddingBottom: '10px' }}>
          Tất cả ({campaignList.length})
        </span>
      </div>

      {isLoading ? (
        <div style={{ textAlign: 'center', padding: '50px', color: '#e67e22' }}><h2>⏳ Đang tải dữ liệu...</h2></div>
      ) : campaignList.length === 0 ? (
        <div style={{ textAlign: 'center', padding: '50px', color: '#7f8c8d', background: '#fff', borderRadius: '20px', border: '1px dashed #ccc' }}>
          <h3>Chưa có dự án nào thuộc mục này</h3>
        </div>
      ) : (
        <>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(320px, 1fr))', gap: '30px', paddingBottom: '20px' }}>
            {currentCampaigns.map((camp) => (
              <div 
                key={camp.address}
                onClick={() => openCampaignDetails(camp)} 
                style={{ background: '#fff', borderRadius: '20px', overflow: 'hidden', boxShadow: '0 4px 15px rgba(0,0,0,0.06)', cursor: 'pointer', transition: 'transform 0.2s ease', border: '1px solid #f1f2f6', display: 'flex', flexDirection: 'column' }}
                onMouseOver={(e) => e.currentTarget.style.transform = 'translateY(-6px)'}
                onMouseOut={(e) => e.currentTarget.style.transform = 'translateY(0)'}
              >
                <div style={{ position: 'relative', height: '250px', width: '100%' }}>
                  <img src={camp.image} alt={camp.title} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                  <div style={{ position: 'absolute', bottom: 0, left: 0, right: 0, background: 'linear-gradient(to top, rgba(0,0,0,0.9) 0%, rgba(0,0,0,0.6) 40%, transparent 100%)', padding: '20px', display: 'flex', flexDirection: 'column', justifyContent: 'flex-end' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', marginBottom: '10px', paddingRight: '60px' }}>
                      <span style={{ color: '#fff', fontWeight: 'bold', fontSize: '1.2rem', textShadow: '1px 1px 3px rgba(0,0,0,0.5)' }}>{camp.raised} TCRO</span>
                      <span style={{ color: '#fff', fontWeight: 'bold', fontSize: '1rem', textShadow: '1px 1px 3px rgba(0,0,0,0.5)' }}>{camp.progress.toFixed(0)}%</span>
                    </div>
                    <div style={{ width: 'calc(100% - 60px)', height: '6px', background: 'rgba(255,255,255,0.3)', borderRadius: '3px', overflow: 'hidden' }}>
                      <div style={{ width: `${camp.progress}%`, height: '100%', background: 'linear-gradient(90deg, #f39c12, #e67e22)', borderRadius: '3px' }}></div>
                    </div>
                  </div>
                  <div style={{ position: 'absolute', bottom: '15px', right: '15px', width: '45px', height: '45px', background: '#ffffff', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', boxShadow: '0 4px 10px rgba(0,0,0,0.3)', zIndex: 2 }}><span style={{ fontSize: '1.2rem' }}>🧡</span></div>
                </div>

                <div style={{ padding: '20px', background: '#fff', flexGrow: 1, display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
                  <h3 style={{ margin: '0 0 10px 0', fontSize: '1.1rem', color: '#1a1a1a', lineHeight: '1.4' }}>{camp.title}</h3>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '15px', paddingTop: '15px', borderTop: '1px solid #f1f2f6' }}>
                    <span style={{ color: '#7f8c8d', fontSize: '0.9rem' }}>Đích: {camp.target} TCRO</span>
                    {(() => {
                      const currentTime = Math.floor(Date.now() / 1000);
                      const timeLeft = camp.deadline - currentTime;
                      const daysLeft = timeLeft > 0 ? Math.ceil(timeLeft / (24 * 60 * 60)) : 0;
                      const isEnded = currentTime >= camp.deadline;
                      return ( <span style={{ color: isEnded ? '#e74c3c' : '#7f8c8d', fontSize: '0.9rem', fontWeight: isEnded ? 'bold' : 'normal', display: 'flex', alignItems: 'center', gap: '5px' }}>{isEnded ? "Đã kết thúc" : `⏳ Còn ${daysLeft} ngày`}</span> );
                    })()}
                  </div>
                </div>
              </div>
            ))}
          </div>

          {totalPages > 1 && (
            <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', gap: '8px', marginTop: '40px', flexWrap: 'wrap' }}>
              <div style={{ padding: '8px 15px', border: '1px solid #ddd', borderRadius: '5px', background: '#f9f9f9', color: '#555', fontSize: '0.9rem', marginRight: '10px' }}>
                {indexOfFirstItem + 1}/{Math.min(indexOfLastItem, campaignList.length)} trên {campaignList.length}
              </div>
              <button onClick={() => paginate(currentPage - 1)} disabled={currentPage === 1} style={{ padding: '8px 15px', border: '1px solid #ddd', borderRadius: '5px', background: '#fff', color: currentPage === 1 ? '#ccc' : '#e67e22', cursor: currentPage === 1 ? 'not-allowed' : 'pointer', fontWeight: 'bold' }}>&lt; Trang trước</button>
              {Array.from({ length: totalPages }, (_, i) => i + 1).map(number => (
                <button key={number} onClick={() => paginate(number)} style={{ padding: '8px 15px', border: '1px solid', borderColor: currentPage === number ? '#e67e22' : '#ddd', borderRadius: '5px', background: '#fff', color: currentPage === number ? '#e67e22' : '#555', fontWeight: currentPage === number ? 'bold' : 'normal', cursor: 'pointer', transition: 'all 0.2s' }}>{number}</button>
              ))}
              <button onClick={() => paginate(currentPage + 1)} disabled={currentPage === totalPages} style={{ padding: '8px 15px', border: '1px solid #ddd', borderRadius: '5px', background: '#fff', color: currentPage === totalPages ? '#ccc' : '#e67e22', cursor: currentPage === totalPages ? 'not-allowed' : 'pointer', fontWeight: 'bold' }}>Trang sau &gt;</button>
            </div>
          )}
        </>
      )}
    </main>
  );
};

export default CategoryPage;