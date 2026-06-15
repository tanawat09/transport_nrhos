# Hospital Executive Dashboard 2025

แดชบอร์ดนี้สร้างจากไฟล์ `hospital_dashboard_mock_data.xlsx` สำหรับโจทย์นำเสนอผู้อำนวยการโรงพยาบาล

## ไฟล์ส่งงาน

- `index.html` หน้า dashboard
- `styles.css` รูปแบบหน้าจอ
- `app.js` logic คำนวณ KPI, RAG, trend, comparison, insight
- `dashboard-data.js` ข้อมูลที่แปลงจาก Excel
- `screenshot-dashboard.png` ภาพหน้าจอ dashboard

## วิธีเปิด

เปิดไฟล์ `index.html` ด้วย browser ได้ทันที หรือรัน server ในโฟลเดอร์นี้:

```powershell
python -m http.server 8000
```

แล้วเข้า `http://localhost:8000`

## คำอธิบายสั้นสำหรับส่งงาน

Dashboard ช่วยให้ผู้อำนวยการเห็นภาพรวมบริการ การเงิน เตียง และคุณภาพในหน้าเดียว โดยมี KPI summary, trend รายเดือน, comparison รายแผนก, RAG status เทียบเป้าหมาย และ filter ตามเดือน ไตรมาส กลุ่มบริการ และแผนก จึงใช้ตัดสินใจเรื่องคอขวดเวลารอ การใช้เตียง ความเสี่ยงคุณภาพ และผลการเงินของแต่ละหน่วยงานได้รวดเร็ว
