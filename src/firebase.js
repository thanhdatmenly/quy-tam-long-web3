// client/src/firebase.js
import { initializeApp } from "firebase/app";
import { getFirestore } from "firebase/firestore"; // Import công cụ Database

// Chìa khóa của bạn (Đã giữ nguyên chính xác)
const firebaseConfig = {
  apiKey: "AIzaSyA1Jia6Jyx5jaUeM7JwqkenlbETdzkG00c",
  authDomain: "quytamlong-web3.firebaseapp.com",
  projectId: "quytamlong-web3",
  storageBucket: "quytamlong-web3.firebasestorage.app",
  messagingSenderId: "819531142351",
  appId: "1:819531142351:web:f35f3305f3e1da0fa4d3ba",
  measurementId: "G-R34Z0DYL1K"
};

// 1. Khởi tạo ứng dụng Firebase
const app = initializeApp(firebaseConfig);

// 2. Mở cửa kho Database (Firestore) và xuất ra để trang Admin lấy dùng
export const db = getFirestore(app);