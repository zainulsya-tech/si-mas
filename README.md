# SI - MAS (Sistem Informasi Manajemen Asrama Haji Jakarta)

Build web mirip 100% full https://sim-asrama-haji.pplx.app/?utm_source=perplexity#/

Login Super Admin: username "Superadmin". Buat akun Superadmin ini secara aman — minta pengguna mengisi kata sandinya lewat secure flow, jangan tampilkan atau tulis nilai kata sandi di kode/chat.

Struktur situs asli yang terlihat (bahasa Indonesia, semua label sama persis):

HALAMAN LOGIN
- Header: logo, "SI - MAS" (h1), "Sistem Informasi Manajemen Asrama Haji Jakarta", "KEMENTERIAN HAJI DAN UMRAH REPUBLIK INDONESIA"
- "Masuk ke akun petugas" — "Gunakan username / NIP dan kata sandi yang diberikan Administrator."
- Field "Username / NIP Petugas", "Kata Sandi" (tombol tampilkan kata sandi), checkbox "Ingat sesi saya" — "Sesi dibatasi maksimal 12 jam — aman untuk komputer bersama/kantor.", tombol "Masuk" (saat proses: "Menyinkronkan Data")
- "Layanan akun": tombol "Daftar Akun" dan "Lupa Password?"; catatan "Pendaftaran akun dan permohonan lupa password akan diverifikasi oleh Administrator."
- Link "Verifikasi keaslian Invoice / Kwitansi"
- Footer: "Hak Cipta © 2026 Kementerian Haji dan Umrah Republik Indonesia · Helpdesk 0816243154 · Senin–Jumat, 08.00–16.00 WIB · v2.0.0"

LAYOUT SETELAH LOGIN
- Header: "SI - MAS" / "Sistem Informasi Manajemen Asrama Haji Jakarta", "Selamat datang, ADMINISTRATOR MANAGEMENT. (Super Admin)", tombol Pemberitahuan (badge 4), Chat operasional, Mode gelap, Profil | Keluar
- Menu utama horizontal: Dasbor, Reservasi (dropdown), Master Data, Laporan, Pemeliharaan (dropdown), Inventaris, Administrasi (dropdown), Bantuan
- Baris breadcrumb (mis. "Reservasi › Buat Reservasi") + "Semua gedung · WIB"
- Dropdown Reservasi: Buat Reservasi (Form reservasi: data pemesan di kiri, fasilitas per tab di kanan), Daftar Reservasi (Semua reservasi, check-in, pelunasan, dan check-out), Denah & Ketersediaan (Status kamar per gedung, lantai, dan kalender)
- Dropdown Pemeliharaan: Daftar Pemeliharaan (Laporan kerusakan RINGAN/BERAT, penugasan teknisi, dan status perbaikan), Kebersihan Kamar (Antrean pembersihan, checklist, dan foto bukti), Quality Control (Periksa hasil kebersihan dan perbaikan), Clearance Check-out (Pemeriksaan kamar saat tamu check-out)
- Dropdown Administrasi: Pengguna (Akun pengguna, peran, dan penempatan gedung), Matriks Hak Akses (Hak akses tiap divisi (RBAC)), Sesi Aktif (Perangkat yang sedang login), Audit Trail (Jejak semua perubahan data), Pengaturan Sistem (Identitas instansi, rekening, dan kebijakan)

DASBOR
- Tab: Papan / Tabel / Operasional; tombol "Reservasi baru"; tombol "Agenda" (panel agenda)
- Sub-tab: Ringkasan / Kamar / Aula Serbaguna / Ruang Rapat / Manasik
- "Sorotan Hari Ini · Rabu, 23 Desember 2026": kartu Kamar 8,5% (4 dari 47 terpakai), Aula Serbaguna 0% (0 dari 3), Ruang Rapat 0% (0 dari 28), Manasik 0 peserta hari ini · 0/1 lapangan
- 4 grafik bulanan Jan–Des 2026: Jumlah Reservasi Kamar (kamar-malam), Jumlah Reservasi Aula Serbaguna (hari), Jumlah Reservasi Ruang Rapat (hari), Jumlah Peserta Manasik (orang)
- Panel kanan "Agenda Administrator Management" dengan tab Agenda / What's New / Private Note, tombol Muat ulang; contoh agenda: Rabu 23 Desember "A | 4 KAMAR | PUSDIKLAT KEMENAG RI (CONTOH)", Jumat 25 Desember "RR-BA1 | 1 RUANG | RAPAT KERJA DITJEN PHU (CONTOH)"

BUAT RESERVASI
- Tombol Daftar Reservasi, Baru, Simpan; "Rentang pemakaian: -"
- Kiri "Data Reservasi": No. Reservasi (auto), Tanggal (auto), Jenis, Kategori*, Nama Pelanggan*, Penanggung Jawab (PIC), Jenis ID, No. ID, Alamat, No. Telepon* (08xxxxxxxxxx), No. Telepon 2, No. Surat, Jumlah Peserta* (default 1), Keterangan ("Permintaan khusus, jam tiba, dll."), Total Rp 0, Potongan
- Kanan tab: Kamar / Serbaguna / Aula / Ruang Rapat / Manasik / Masjid; tombol Tambah, Ubah, Hapus; tabel kolom # | Mulai | Selesai | Malam | Kode / Nama Layanan | Harga | Total | Gedung | Unit | Transit ("Belum ada kamar dipilih. Klik Tambah."); footer "Draft · 0 baris pemakaian · Total Harga Rp 0"

MASTER DATA (sidebar "NAVIGASI" yang bisa diciutkan)
- Master Data: Kamar (47), Aula & Fasilitas (33), Gedung (17), Zona (4); Tarif: Tarif Kamar (20), Paket Layanan (62), Tarif Periode (0); Referensi: Satuan Barang, Pemeriksaan Data (43)
- Tabel Kamar dengan Cari, filter Gedung, Status, Reset Filter; kolom KAMAR | GEDUNG | TIPE | KAP. | TARIF | STATUS | AKSI (Ubah/Hapus). Contoh baris: A-101 Lt 1 | Gedung A | Superior · Double Bed | 2 | Rp 300.000/kmr | Siap Huni; B-101 Gedung B Standar · 2 Single Bed Rp 55.000; B-105 status Menunggu Bersih; gedung A, B, C, D1–D5, E, G, Gedung Utama (GU), H

LAPORAN (sidebar)
- Laporan Reservasi: Reservation Report, Report Detail, Report Finance, Kendali Akomodasi
- Keuangan & Operasional: Laporan Keuangan, Buku Besar, Laporan Operasional, Ringkasan Zona, Berita Acara Harian
- Halaman laporan: filter Tanggal dari/sampai, tombol Muat, Cetak PDF, Unduh Excel, tabel dengan paginasi (25/50/100 baris per halaman, Hal x dari y, Muat ulang, "Menampilkan 0–0 dari 0 data")

Halaman lain (Inventaris, Bantuan, Daftar Reservasi, Denah & Ketersediaan, Pemeliharaan, Administrasi) mengikuti gaya yang sama.

This project was built with [Lovable](https://lovable.dev).

## Build with Lovable

Continue developing this project in the [Lovable editor](https://lovable.dev/projects/a9536d0f-5eac-4ada-aae3-0e88bfde5f30).

- **Ship faster**: describe what you want to build and Lovable handles the code.
- **Stay in sync**: every change made in Lovable is committed straight to this repository.
- **Full ownership**: this code is yours. Push to `main` on GitHub and your changes sync back into Lovable, ready for your next prompt.

## Development

Prefer working locally? You need Node.js and npm — [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating).

```sh
git clone <this-repository-url>
cd <repository-name>
npm i
npm run dev
```

Perubahan yang di-push ke branch `main` disinkronkan ke editor Lovable.
