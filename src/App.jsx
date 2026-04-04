import { useState, useEffect } from "react";
import { BrowserRouter as Router, Routes, Route, Link } from "react-router-dom";
import { ethers } from "ethers";
import factoryAbi from "./contract/CampaignFactory.json"; 
import Footer from "./components/Footer";
import Home from "./pages/Home";
import Admin from "./pages/Admin";
import CategoryPage from "./pages/CategoryPage"; 
import "./App.css";
import myLogo from "./assets/logo.jpg";

function App() {
  const [account, setAccount] = useState("None");
  // Lưu ví khách (VD: 0x123...), chưa đăng nhập là "None"
  const [signer, setSigner] = useState(null);
  // Lưu cây bút ký tên giao dịch
  const [factoryContract, setFactoryContract] = useState(null);
  // Lưu bản kết nối với Blockchain

  const ADMIN_WALLET = "0xeF272516dCFA500fbe3Dd086e895aB8A6F6A51bE".toLowerCase();
  // Ví Ban Quản Trị
  
  const factoryAddress = "0x55D7f469e7983f053bA3f113A2bC8D6A6FFFB56a"; 
  // Tọa độ Smart Contract mẹ trên Cronos
  useEffect(() => {
const checkConnection = async () => {
      try {
        const cronosRpcUrl = "https://evm-t3.cronos.org"; 
        const cronosProvider = new ethers.JsonRpcProvider(cronosRpcUrl);
        
        let isVIP = false; // Tạo một biến cờ hiệu, mặc định ai vào cũng là Khách vãng lai

        if (window.ethereum) {
          const provider = new ethers.BrowserProvider(window.ethereum);
          const accounts = await window.ethereum.request({ method: "eth_accounts" });
          
          if (accounts.length > 0) {
            // NHÁNH 1: Phát hiện ra khách VIP (Đã kết nối ví)
            const signerWallet = await provider.getSigner();
            const writeFactory = new ethers.Contract(factoryAddress, factoryAbi.abi, signerWallet);
            setAccount(accounts[0]);
            setSigner(signerWallet);
            setFactoryContract(writeFactory);
            
            isVIP = true; // Bật cờ hiệu xác nhận đây là VIP
          }
        }

        // NHÁNH 2 + 3 (GỘP LẠI CHUNG): Dành cho toàn bộ những người KHÔNG PHẢI VIP
        if (!isVIP) {
           const readOnlyFactory = new ethers.Contract(factoryAddress, factoryAbi.abi, cronosProvider);
           setFactoryContract(readOnlyFactory);
        }

      } catch (error) {
        console.log("Lỗi kết nối dữ liệu Cronos:", error);
      }
    };
    checkConnection();
  }, []);
const connectWallet = async () => {
  try {
    if (window.ethereum) {
      const chainId = '0x152'; // Cronos zkEVM Testnet
      
      try {
        // Bước 1: Thử chuyển sang mạng Cronos
        await window.ethereum.request({
          method: 'wallet_switchEthereumChain',
          params: [{ chainId: chainId }],
        });
      } catch (switchError) {
        // Bước 2: Nếu mạng chưa có trong ví (Lỗi 4902), thì yêu cầu thêm mạng mới
        if (switchError.code === 4902) {
          try {
            await window.ethereum.request({
              method: 'wallet_addEthereumChain',
              params: [
                {
                  chainId: chainId,
                  chainName: 'Cronos zkEVM Testnet',
                  nativeCurrency: {
                    name: 'Cronos',
                    symbol: 'TCRO',
                    decimals: 18
                  },
                  rpcUrls: ['https://evm-t3.cronos.org'],
                  blockExplorerUrls: ['https://cronos.org/explorer/testnet3']
                },
              ],
            });
          } catch (addError) {
            console.error("Khách từ chối thêm mạng:", addError);
          }
        }
      }

      // Sau khi đã đảm bảo mạng chuẩn, mới bắt đầu đăng nhập
      const accounts = await window.ethereum.request({ method: "eth_requestAccounts" });
      const provider = new ethers.BrowserProvider(window.ethereum);
      const signerWallet = await provider.getSigner();
      
      const writeFactory = new ethers.Contract(factoryAddress, factoryAbi.abi, signerWallet);
      
      setAccount(accounts[0]);
      setSigner(signerWallet);
      setFactoryContract(writeFactory);

    } else {
      alert("Vui lòng cài đặt MetaMask!");
    }
  } catch (error) {
    console.log("Lỗi đăng nhập:", error);
  }
};

  // === 2. HÀM ĐĂNG XUẤT ===
const disconnectWallet = () => {
  setAccount("None");
  setSigner(null);
  
  try {
    const cronosRpcUrl = "https://evm-t3.cronos.org"; 
    const cronosProvider = new ethers.JsonRpcProvider(cronosRpcUrl);
    
    const readOnlyFactory = new ethers.Contract(factoryAddress, factoryAbi.abi, cronosProvider);
    setFactoryContract(readOnlyFactory);
    
    console.log("Đã đăng xuất, đang dùng chế độ khách qua mạng Cronos.");
  } catch (error) {
    console.log("Lỗi khi chuyển sang chế độ khách:", error);
  }
};
  return (
    <Router>
      <div className="App dark-theme">
        
        <header className="header glass-panel" style={{ 
          display: 'flex', justifyContent: 'space-between', alignItems: 'center', 
          padding: '20px 50px', borderBottom: '1px solid #eaeaea', background: '#ffffff'
        }}>
          
          <div style={{ flex: 1, display: 'flex', justifyContent: 'flex-start' }}>
            <Link to="/" style={{ textDecoration: 'none', display: 'flex', alignItems: 'center', gap: '15px' }}>
              <img src={myLogo} alt="Logo" style={{ width: '45px', height: '45px', objectFit: 'contain', boxShadow: '0 4px 10px rgba(0,0,0,0.05)', borderRadius: '50%' }} />
              <h1 className="logo" style={{ margin: 0, padding: 0, display: 'flex', alignItems: 'center', gap: '8px', fontSize: '1.5rem', fontWeight: 'bold' }}>
                <span style={{ color: '#2c3e50', fontStyle: 'normal' }}>QUỸ TẤM LÒNG</span> 
                <span style={{ color: '#1abc9c', fontStyle: 'italic', fontWeight: '500' }}>Web3</span>
              </h1> 
            </Link>
          </div>

          <nav style={{ flex: 2, display: 'flex', justifyContent: 'center', gap: '40px', fontWeight: '600', fontSize: '1.05rem' }}>
          </nav>

          <div className="wallet-status" style={{ flex: 1, display: 'flex', justifyContent: 'flex-end', alignItems: 'center', gap: '20px' }}>
            
            {account !== "None" && account.toLowerCase() === ADMIN_WALLET && (
              <Link to="/admin" style={{ textDecoration: 'none' }}>
                <button style={{
                  background: '#fff', color: '#e67e22', border: '2px solid #e67e22', padding: '10px 20px', borderRadius: '8px',
                  fontWeight: 'bold', cursor: 'pointer', fontSize: '1rem', transition: 'all 0.2s ease'
                }}
                onMouseOver={(e) => { e.currentTarget.style.background = '#e67e22'; e.currentTarget.style.color = '#fff'; }}
                onMouseOut={(e) => { e.currentTarget.style.background = '#fff'; e.currentTarget.style.color = '#e67e22'; }}
                >
                  + Tạo chiến dịch
                </button>
              </Link>
            )}

            {/* === 3. HIỂN THỊ VÍ VÀ NÚT ĐĂNG XUẤT NẾU ĐÃ ĐĂNG NHẬP === */}
            {account !== "None" ? (
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '12px', padding: '10px 20px', background: 'rgba(39, 174, 96, 0.1)', border: '1px solid rgba(39, 174, 96, 0.3)', borderRadius: '30px', color: '#2c3e50', fontWeight: '600', fontSize: '1.05rem' }}>
                  <div style={{ width: '12px', height: '12px', backgroundColor: '#2ecc71', borderRadius: '50%', boxShadow: '0 0 10px rgba(46, 204, 113, 1)' }}></div>
                  Ví: {account.substring(0, 6)}...{account.substring(38)}
                </div>
                
                {/* NÚT ĐĂNG XUẤT */}
                <button 
                  onClick={disconnectWallet}
                  style={{
                    background: '#fff', color: '#e74c3c', border: '1px solid #e74c3c', padding: '10px 15px',
                    borderRadius: '30px', fontWeight: 'bold', cursor: 'pointer', fontSize: '0.9rem', transition: 'all 0.2s ease'
                  }}
                  onMouseOver={(e) => { e.currentTarget.style.background = '#fce4e4'; }}
                  onMouseOut={(e) => { e.currentTarget.style.background = '#fff'; }}
                >
                  Thoát
                </button>
              </div>
            ) : (
              <button 
                onClick={connectWallet} 
                style={{ background: '#1abc9c', color: '#ffffff', border: 'none', padding: '12px 24px', borderRadius: '8px', fontWeight: 'bold', cursor: 'pointer', fontSize: '1.05rem', boxShadow: '0 4px 10px rgba(26, 188, 156, 0.3)' }}
              >
                🦊 Đăng Nhập  
              </button>
            )}
          </div>
        </header>

        <Routes>
          <Route path="/" element={<Home account={account} factoryContract={factoryContract} signer={signer} />} />
          <Route path="/category/:categoryId" element={<CategoryPage account={account} factoryContract={factoryContract} signer={signer} />} />
          <Route path="/admin" element={<Admin account={account} factoryContract={factoryContract} />} />
        </Routes>
        <Footer />
      </div>
    </Router>
  );
}

export default App;