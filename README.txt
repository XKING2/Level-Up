LEVELUP GAMING SERVICE - WEBSITE FRONTEND v4 (MOTION & 3D)

CARA MENJALANKAN
1. Ekstrak ZIP ke sebuah folder.
2. Buka index.html menggunakan Chrome, Edge, Firefox, atau browser modern lainnya.
3. Website berjalan tanpa instalasi framework atau server. Animasi inti dibuat dengan CSS dan JavaScript Canvas tanpa library tambahan.

FITUR INTERAKTIF
- Navigasi mobile dengan auto-close ketika pengguna memilih menu atau klik di luar.
- Penanda navigasi aktif berdasarkan bagian halaman yang sedang dibaca.
- Indikator progres scroll dan perubahan header saat halaman digulir.
- Animasi elemen ketika masuk ke area layar dengan jeda bertahap (reveal-on-scroll).
- Ambient particle canvas dengan garis penghubung halus dan efek interaksi pointer.
- Efek spotlight yang mengikuti pointer pada desktop.
- Hero player card dengan tilt 3D interaktif, glare, dan animasi floating.
- Geometri 3D dekoratif: energy rings, orbit, dan holographic cube.
- Progress rank dengan efek pengisian dan kilau animasi.
- Kartu layanan dengan 3D tilt, spotlight, dan hover micro-interactions.
- Marquee berjalan untuk highlight layanan.
- Counter XP yang menghitung naik saat masuk viewport.
- Animasi tombol, ikon brand, elemen about, CTA, dan navigasi.
- Semua animasi menghormati pengaturan prefers-reduced-motion.
- FAQ accordion, satu pertanyaan terbuka pada satu waktu.
- Form pemesanan dengan pilihan game, layanan, durasi, dan tanggal.
- Estimasi harga otomatis: Coaching Rp35.000/jam; Mabar Rp20.000/jam;
  Progress Support mulai Rp25.000/pesanan dan harga akhir dikonfirmasi.
- Konfirmasi tambahan sebelum memilih Progress Support.
- Validasi input, ringkasan pesanan, salin pesanan, dan tautan WhatsApp.
- Simulasi payment gateway lokal: QRIS Demo, Virtual Account Demo, dan E-Wallet Demo.
- Alur pembayaran: buat pesanan -> pilih metode -> tampilkan instruksi demo -> simulasikan pembayaran berhasil.
- Notifikasi sukses di website (toast + panel status) dan browser desktop jika izin notifikasi diberikan.
- Status pesanan berubah dari MENUNGGU PEMBAYARAN menjadi LUNAS · DEMO setelah tombol simulasi ditekan.
- Nomor VA, referensi transaksi, serta tampilan QR bersifat fiktif dan tidak dapat digunakan untuk transaksi.
- Modal mendukung Escape, focus trap, dan mengembalikan fokus setelah ditutup.

MENGAKTIFKAN WHATSAPP
1. Buka script.js.
2. Cari: const WHATSAPP_NUMBER = "";
3. Isi nomor WhatsApp bisnis dalam format internasional tanpa tanda +, spasi,
   atau strip. Contoh: const WHATSAPP_NUMBER = "6281234567890";
4. Simpan dan muat ulang index.html.

KONFIGURASI HARGA
Harga layanan diatur pada objek SERVICE_CONFIG di bagian atas script.js.
Ubah basePrice untuk menyesuaikan harga bisnis.

CATATAN
- Harga yang tampil masih simulasi untuk proposal usaha.
- Website ini frontend statis dan belum terhubung ke database, autentikasi,
  payment gateway sungguhan, bank, QRIS, e-wallet, atau dashboard admin.
- Simulasi pembayaran hanya mengubah status di browser. Tidak ada uang yang
  ditransfer, tidak ada bukti pembayaran resmi, dan tidak ada verifikasi server.
- Untuk transaksi nyata, integrasikan penyedia payment gateway resmi melalui
  backend/server. Jangan pernah menaruh secret key di JavaScript frontend.
- Progress Support hanya tersedia untuk game yang mengizinkannya.
- Jangan meminta atau mengirim password, OTP, maupun informasi pemulihan akun.
- Data pesanan tidak disimpan ke server atau localStorage.
