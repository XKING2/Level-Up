# LEVELUP Local Business System

Versi ini menghubungkan website pelanggan LEVELUP ke backend Python Flask dan database SQLite lokal. Tidak memakai framework frontend; tampilan pelanggan tetap HTML, CSS, dan JavaScript.

## Fitur yang tersedia

- Website pelanggan dengan animasi 3D dan alur pemesanan sebelumnya.
- Pesanan langsung disimpan ke SQLite saat pelanggan mengirim form.
- Menu `Pesanan Saya` menampilkan riwayat pesanan yang dibuat dari browser/perangkat dan alamat website yang sama.
- Identitas riwayat dibuat otomatis dengan kunci acak di `localStorage`; pelanggan tidak perlu membuat akun pada versi lokal ini.
- Pesanan berstatus `Menunggu pembayaran` sampai pelanggan menekan tombol simulasi pembayaran.
- Setelah simulasi pembayaran, data pembayaran disimpan sebagai `paid_demo` dan pesanan masuk antrean `Menunggu pekerja`.
- Dashboard admin dengan pencarian, filter status, ringkasan pesanan, dan export CSV.
- Admin dapat menambahkan pekerja, menentukan game, layanan, kapasitas order aktif, serta mengaktifkan/nonaktifkan pekerja.
- Pelanggan dapat memilih pekerja sendiri secara opsional ketika membuat pesanan.
- Jika pelanggan tidak memilih pekerja, pesanan menunggu admin untuk melakukan penugasan manual atau otomatis.
- Jika pelanggan memilih pekerja, sistem akan mencoba menugaskan pekerja itu setelah pembayaran demo berhasil. Jika pekerja sudah penuh/nonaktif saat pembayaran, pesanan tetap menunggu admin.
- Penugasan manual dan otomatis hanya mempertimbangkan layanan yang dapat ditangani serta kapasitas pekerja. Nama game tidak digunakan untuk memfilter pekerja.
- Riwayat siapa yang menugaskan pekerja dan metode penugasannya tersimpan di `assignment_history`.
- Admin dapat mengubah status `Ditugaskan` → `Sedang dikerjakan` → `Selesai`.
- Export seluruh pesanan ke CSV yang bisa dibuka di Excel.

## 1. Persiapan

Disarankan menggunakan Python 3.10 atau lebih baru.

Buka terminal di folder project, lalu jalankan:

```bash
python -m pip install -r requirements.txt
python init_db.py
python app.py
```

Pada Windows, bisa juga klik dua kali `run_windows.bat`.

Buka alamat berikut di browser:

- Website pelanggan: http://127.0.0.1:5000
- Dashboard admin: http://127.0.0.1:5000/admin

## 2. Login admin lokal

Kredensial demo awal:

- Username: `admin`
- Password: `admin123`

Untuk mengganti kredensial, set environment variable sebelum menjalankan aplikasi:

**PowerShell**

```powershell
$env:LEVELUP_ADMIN_USERNAME="admin"
$env:LEVELUP_ADMIN_PASSWORD="password-baru-yang-kuat"
$env:LEVELUP_SECRET_KEY="isi-dengan-random-secret-yang-panjang"
python app.py
```

Jangan gunakan kredensial demo jika aplikasi dibuka melalui jaringan atau dipasang ke server publik.

## 3. Cara menggunakan dashboard

1. Masuk ke `/admin`.
2. Buka bagian Manajemen Pekerja dan tambahkan pekerja.
3. Isi nama pekerja, kontak opsional, layanan yang dikuasai, dan kapasitas pesanan aktif. Daftar game pada profil pekerja hanya informasi, bukan syarat untuk menerima pesanan berdasarkan judul game.
4. Untuk semua game, isi bidang game dengan `*`. Untuk game tertentu, tulis nama game dipisahkan koma, misalnya `Mobile Legends, Valorant`.
5. Pelanggan membuat pesanan, memilih game sebagai informasi pesanan, lalu dapat memilih pekerja yang masih tersedia atau membiarkan admin memilih.
6. Setelah pelanggan menekan tombol `Saya Sudah Membayar`, backend menyimpan status `LUNAS · DEMO`. Jika pelanggan memilih pekerja dan pekerja masih memiliki kapasitas, sistem langsung menugaskannya.
7. Pesanan tanpa pilihan pekerja (atau pilihan yang sudah penuh/nonaktif saat pembayaran) muncul di antrean admin. Admin dapat memilih pekerja manual atau menekan `Pilihkan otomatis`.
8. Nama pekerja yang sudah mencapai kapasitas penuh tidak ditampilkan pada pilihan pelanggan maupun dropdown penugasan admin.
9. Setelah ditugaskan, admin dapat mengubah status menjadi `Sedang dikerjakan` lalu `Selesai`.
10. Pelanggan membuka ikon `Pesanan Saya` untuk melihat riwayat pesanan dari browser/perangkat dan alamat website yang sama.

## 4. Aturan penugasan otomatis

Sistem hanya mempertimbangkan pekerja yang:

- berstatus aktif;
- memiliki jenis layanan yang sesuai;
- belum mencapai kapasitas pesanan aktif.

Nama game pada pesanan hanya dicatat sebagai detail pesanan. Sistem tidak menggunakan game untuk menentukan atau membatasi pekerja. Kolom game pada profil pekerja juga hanya informasi.

Dari kandidat yang cocok, sistem memilih rasio `pesanan aktif / kapasitas maksimum` terendah. Jika nilainya sama, sistem memilih jumlah pesanan aktif paling sedikit, lalu ID pekerja lebih kecil sebagai pemecah seri. Jika tidak ada kandidat, order tetap berstatus Menunggu pekerja dan admin mendapat pesan.

## 5. Database SQLite

Database dibuat pada:

`instance/levelup.sqlite3`

Tabel utama:

| Tabel | Kegunaan |
|---|---|
| `customers` | Data nama pelanggan dan kunci acak untuk menghubungkan riwayat pada browser/perangkat yang sama |
| `orders` | Detail pesanan, preferensi pekerja, estimasi biaya, status pembayaran dan status pekerjaan |
| `workers` | Data pekerja, game/layanan, kapasitas, status aktif |
| `assignment_history` | Riwayat penugasan manual atau otomatis |
| `app_meta` | Versi skema database |

Untuk membuka database secara visual, gunakan aplikasi **DB Browser for SQLite**, lalu buka file `instance/levelup.sqlite3`.

Admin juga dapat mengunduh seluruh pesanan melalui tombol `Export CSV`.

## 6. Status yang digunakan

| Status | Arti |
|---|---|
| `awaiting_payment` | Pesanan sudah masuk, belum dibayar |
| `paid_waiting_worker` | Pembayaran demo tercatat, menunggu pekerja |
| `assigned` | Pekerja sudah dipilih |
| `in_progress` | Pekerjaan sedang berlangsung |
| `completed` | Pekerjaan selesai |
| `cancelled` | Pesanan dibatalkan |

## 7. Batasan penting versi lokal

- Payment gateway masih simulasi. Tombol bayar memperbarui status demo dari browser melalui backend, bukan memverifikasi transfer uang sungguhan.
- Website dan database berjalan pada komputer yang menjalankan Flask. Jangan membuka website sebagai file `index.html` langsung; jalankan `python app.py` agar API dan SQLite aktif.
- Riwayat pelanggan pada versi ini terhubung ke kunci acak yang disimpan di browser/perangkat. Menghapus data situs/browser atau memakai perangkat lain dapat membuat riwayat lama tidak dapat diakses. Untuk lintas perangkat diperlukan registrasi/login atau kode akses yang diverifikasi server.
- Jika pelanggan memilih pekerja, pilihan tersebut dicoba setelah pembayaran demo. Kapasitas tidak dikunci saat pesanan belum dibayar, sehingga pekerja dapat penuh sebelum pembayaran; pada kondisi itu admin yang menangani penugasan.
- Admin login ini dibuat untuk demo lokal. Sebelum deployment publik, perlu HTTPS, CSRF hardening yang lebih lengkap, rate limiting, manajemen akun admin, backup database, audit log tambahan, dan integrasi payment gateway resmi.
- Progress Support hanya boleh dijalankan jika aturan game terkait mengizinkannya. Jangan meminta password, OTP, atau recovery code akun pemain.
- Backup database dengan menyalin file SQLite setelah server dihentikan.

## Struktur folder

```text
LEVELUP_System/
├── app.py
├── init_db.py
├── schema.sql
├── requirements.txt
├── run_windows.bat
├── frontend/
│   ├── index.html
│   ├── style.css
│   └── script.js
├── templates/
│   ├── login.html
│   ├── admin.html
│   └── error.html
└── instance/
    └── levelup.sqlite3
```

## 8. Menghubungkan tombol WhatsApp ke Android

Website pelanggan menyediakan tombol WhatsApp mengambang di kanan bawah. Untuk mengarahkannya ke akun WhatsApp kamu, buka `frontend/script.js` lalu cari pengaturan berikut di bagian atas file:

```js
const WHATSAPP_NUMBER = "";
```

Isi nomor WhatsApp kamu dengan format internasional tanpa tanda `+`, spasi, atau strip. Contoh format Indonesia: `6281234567890`. Jangan menulis awalan `0` jika sudah memakai kode negara `62`.

Setelah nomor disimpan, tombol mengambang dan tombol `Kirim WhatsApp` pada ringkasan pesanan akan menggunakan nomor yang sama. Saat diklik dari Android yang sudah memasang WhatsApp, tautan `https://wa.me/...` akan membuka aplikasi WhatsApp atau menampilkan pilihan aplikasi yang sesuai. Dari desktop, tautan akan membuka WhatsApp Web.

Nomor tujuan belum diisi pada paket ini karena nomor WhatsApp bisnis harus berasal dari pemilik usaha. Selama masih kosong, tombol tetap terlihat tetapi akan menampilkan petunjuk konfigurasi ketika diklik.



## Fantasy landing hero assets

The customer landing hero loads these free 3D models through their public asset URLs:

- **Realistic Knight** — Mint, GLB, CC0 1.0, static mesh (2.2 MB; 19,632 triangles). No attribution required. Source: https://mint.gg/free-3d-models/medieval-knight-character
- **Sunkeeper III** — Carve, GLB, CC0 1.0, animated dragon with a 1.6-second flight loop (8.03 MB; 94,176 triangles). No attribution required. Source: https://www.getcarve.app/assets/sunkeeper-iii

The 3D hero uses Three.js and GLTFLoader via jsDelivr. The knight asset is static; camera movement, cloud layers, atmospheric particles, and the dragon flight loop provide the cinematic motion. A live network connection is needed to load the CDN libraries and models.


## Lightweight fantasy hero artwork

The public landing page now uses transparent 3D-rendered cutout images (no WebGL or live 3D models):

- **Bran Castle** — transparent PNG render from the Mint 3D model library (CC0 1.0): https://mint.gg/free-3d-models/png/bran-castle.png?v=2026-12-09
- **Flying Dragon** — transparent PNG render from the Mint 3D model library (CC0 1.0): https://mint.gg/free-3d-models/png/flying-dragon-three-quarter-left.png?v=1
- **Armored Fantasy Knight (rear three-quarter view)** — transparent PNG render from the Mint 3D model library (CC0 1.0): https://mint.gg/free-3d-models/png/armored-fantasy-knight-three-quarter-rear.png?v=1

Each image is a static render. CSS motion-path animates only the dragon image around the castle; cloud layers and castle use subtle CSS-only movement. The hero no longer downloads Three.js, GLTFLoader, or GLB models, and no JavaScript animation loop is used.
