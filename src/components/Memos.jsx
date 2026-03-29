import { useState, useEffect } from "react";

const Memos = ({ state }) => {
  const [memos, setMemos] = useState([]);
  const { contract } = state;

  useEffect(() => {
    const memosMessage = async () => {
      // Gọi hàm getMemos từ Smart Contract của bạn
      const memos = await contract.getMemos();
      setMemos(memos);
    };
    contract && memosMessage();
  }, [contract]);

  return (
    <div className="memos-container">
      <h3>Những người đã ủng hộ:</h3>
      <table border="1" style={{ width: "100%", marginTop: "10px" }}>
        <thead>
          <tr>
            <th>Tên</th>
            <th>Lời nhắn</th>
            <th>Thời gian</th>
            <th>Địa chỉ ví</th>
          </tr>
        </thead>
        <tbody>
          {memos.map((memo) => {
            return (
              <tr key={Math.random()}>
                <td>{memo.name}</td>
                <td>{memo.message}</td>
                <td>{new Date(Number(memo.timestamp) * 1000).toLocaleString()}</td>
                <td>{memo.from}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
};

export default Memos;