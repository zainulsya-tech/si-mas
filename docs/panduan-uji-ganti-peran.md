# Panduan Uji Ganti Peran Aktif (RESEPSIONIS ↔ BENDAHARA)

Uji manual di preview, memakai akun staf yang sudah ada. Tidak perlu akun uji baru.

## Siapa yang dibutuhkan

- Satu akun admin (punya izin `users.manage`). Contoh: `superadmin`.
- Satu akun staf yang akan diberi dua peran.

## Langkah

1. Masuk ke aplikasi sebagai admin.
2. Buka **Administrasi → Pengguna**.
3. Cari akun staf. Klik **Ubah**.
4. Di bagian **Peran (boleh lebih dari satu)**, centang **Resepsionis** dan **Bendahara**.
5. Isi **Kata Sandi Baru (opsional)** dengan sandi sementara. Catat sandinya.
6. Klik **Simpan**. Lalu klik **Keluar**.
7. Masuk lagi dengan akun staf tadi.
8. Dialog **Pilih peran** muncul. Pilih **Resepsionis**.
9. Cek menu: **Buat Reservasi** ada.
10. Klik tombol **Peran: Resepsionis** di header (di HP: buka menu ☰). Ganti ke **Bendahara**.
11. Harus muncul pesan **Peran aktif: Bendahara**. Halaman pindah ke Dasbor.
12. Cek menu: **Buat Reservasi** hilang.
13. Tekan F5. Peran harus tetap **Bendahara**.
14. Ulangi langkah 10–12 untuk kembali ke **Resepsionis**.

## Yang perlu dicatat

- Apakah pesan "Peran aktif: Bendahara" muncul di langkah 11.
- Apakah menu Buat Reservasi muncul dan hilang di langkah 9 dan 12.
- Apakah peran tetap setelah F5 di langkah 13.

## Catatan

- Tombol ganti peran di header hanya muncul jika akun punya lebih dari satu peran.
- Di layar kecil, tombol ada di menu ☰ bagian **Peran aktif**.
- Administrasi tidak muncul untuk Resepsionis dan Bendahara.
- Server preview bisa mati setelah sesi berakhir. Minta agent menyalakan ulang sebelum uji.
- Skrip otomatis `scripts/verify-active-role.mjs` butuh `TEST_USERNAME` dan `TEST_PASSWORD` di Secrets. Belum dijalankan.
