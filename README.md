# SET100 งบการเงินและปันผล

เว็บไซต์ static แสดงหุ้น SET100 ทั้ง 100 บริษัท (ชุดที่ใช้คำนวณดัชนี 1 ม.ค. ถึง 30 มิ.ย. 2570) แบ่งตามหมวดธุรกิจ แต่ละบริษัทมีรายได้แยกตามธุรกิจ นโยบายและประวัติปันผล งบการเงินย้อนหลัง 5 ปีและ 8 ไตรมาส อัตราส่วนการเงิน กราฟราคา 10 ปี บทวิเคราะห์ และแหล่งที่มา

ไม่มีขั้นตอน build ไฟล์ทั้งหมดที่เว็บใช้อยู่ในโฟลเดอร์ `public/`

## โครงสร้าง

```
public/
  index.html               หน้าเว็บ (หน้าเดียว ใช้ #PTT, #sector-banking เป็นเส้นทาง)
  assets/app.js, style.css
  data/set100.json         รายชื่อ 100 บริษัทและหมวด
  data/summary.json        ตารางสรุปหน้าแรก (สร้างโดยสคริปต์)
  data/fin/<SYMBOL>.json   ราคา งบการเงิน ปันผล (สร้างโดยสคริปต์ อัปเดตอัตโนมัติ)
  data/research/<SYMBOL>.json  รายได้แยกธุรกิจ นโยบายปันผล บทวิเคราะห์ (เขียนจากการค้นคว้า แก้ด้วยมือ)
data/set100.json           รายชื่อต้นฉบับที่สคริปต์อ่าน
scripts/fetch_financials.py  ดึงข้อมูลจาก Yahoo Finance
.github/workflows/refresh-data.yml  รันสคริปต์ทุกวันทำการ 18:23 น. แล้ว commit ถ้ามีข้อมูลใหม่
```

## ขึ้น GitHub และ Cloudflare Pages

1. สร้าง repo ใหม่บน GitHub แล้ว push ทั้งโฟลเดอร์นี้ขึ้นไป
2. ใน repo ไปที่ Settings > Actions > General ตั้ง Workflow permissions เป็น Read and write permissions (ให้บอท commit ข้อมูลได้)
3. ใน Cloudflare Dashboard ไปที่ Workers & Pages > Create > Pages > Connect to Git เลือก repo นี้
4. ตั้งค่า Framework preset: None, Build command: เว้นว่าง, Build output directory: `public`
5. กด Save and Deploy จะได้เว็บที่ `<ชื่อโปรเจกต์>.pages.dev`
6. ทดสอบการอัปเดต: ที่แท็บ Actions ของ GitHub เลือก Refresh SET100 data แล้วกด Run workflow ถ้ามีข้อมูลใหม่ บอทจะ commit และ Cloudflare จะ deploy ใหม่เองภายในไม่กี่นาที

## อะไรอัปเดตเอง อะไรไม่

อัปเดตเองทุกวันทำการ: ราคา มูลค่าตลาด P/E P/BV อัตราปันผล ประวัติปันผล งบปีและงบไตรมาสใหม่เมื่อ Yahoo Finance มีข้อมูล และอัตราส่วนที่คำนวณจากงบ

ไม่อัปเดตเอง: ไฟล์ใน `public/data/research/` (รายได้แยกธุรกิจ นโยบายปันผล บทวิเคราะห์) เพราะต้องอ่านจาก One Report และ MD&A ซึ่งไม่มี API ฟรี ควรทบทวนปีละครั้งหลังบริษัทส่ง One Report (มีนาคมถึงเมษายน) หรือทุกไตรมาสหลังงบออก

เมื่อ SET100 เปลี่ยนรายชื่อ (ประกาศกลางเดือนมิถุนายนและธันวาคม) ให้แก้ `data/set100.json` และ `public/data/set100.json` และเพิ่มไฟล์ research ของบริษัทใหม่

## รันบนเครื่อง

```
pip install -r requirements.txt
python scripts/fetch_financials.py          # ทุกตัว ราว 10 นาที
python scripts/fetch_financials.py PTT KBANK  # เฉพาะบางตัว
cd public && python -m http.server 8000     # เปิด http://localhost:8000
```

## ข้อควรรู้

Yahoo Finance เป็นแหล่งไม่เป็นทางการ บางบรรทัดในงบอาจจัดหมวดต่างจากงบที่บริษัทยื่น ตัวเลขอาจช้าหรือขาดเป็นบางตัว ถ้าดึงตัวไหนไม่ได้ สคริปต์จะเก็บไฟล์เดิมไว้ PTTEP และ BANPU รายงานงบเป็นดอลลาร์สหรัฐ หน้าเว็บแสดงหน่วยตามนั้น

เว็บนี้มีไว้เพื่อการศึกษา ไม่ใช่คำแนะนำการลงทุน
