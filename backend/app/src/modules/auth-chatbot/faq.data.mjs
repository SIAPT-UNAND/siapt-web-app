// FAQ bawaan chatbot. Dimasukkan ke tabel faq oleh scripts/seed-auth-chatbot.mjs.
// Penanda {maks_pinjam}, {durasi_pinjam}, dan {tarif_denda} diisi otomatis dari konfigurasi sistem.
// Isi hanya aturan yang benar-benar ada di sistem. Jam buka, alamat, dan aturan lain
// tambahkan setelah dipastikan ke Pustakawan.

export const FAQ_AWAL = [
  {
    pertanyaan: 'Bagaimana cara meminjam koleksi?',
    jawaban:
      'Buka menu Peminjaman Mandiri atau cari koleksi di Beranda, lalu pilih Pinjam. Sistem memeriksa status akun, denda yang belum lunas, ketersediaan koleksi, dan batas peminjaman aktif. Jika semua syarat terpenuhi, peminjaman langsung tercatat dengan status Dipinjam.',
    kata_kunci: 'pinjam,cara pinjam,mau pinjam,pinjam buku,peminjaman mandiri',
  },
  {
    pertanyaan: 'Apa saja syarat meminjam buku?',
    jawaban:
      'Akunmu harus aktif, tidak ada denda yang belum lunas, koleksi aktif dan eksemplarnya tersedia, serta jumlah pinjaman aktifmu belum mencapai batas, yaitu {maks_pinjam}.',
    kata_kunci: 'syarat,syarat pinjam,persyaratan,ketentuan pinjam',
  },
  {
    pertanyaan: 'Berapa maksimal buku yang boleh dipinjam?',
    jawaban: 'Batas pinjaman aktif saat ini adalah {maks_pinjam}.',
    kata_kunci: 'maksimal,batas pinjam,berapa buku,jumlah buku,maksimal pinjam',
  },
  {
    pertanyaan: 'Berapa lama batas waktu peminjaman?',
    jawaban:
      'Lama peminjaman saat ini adalah {durasi_pinjam}. Tanggal jatuh tempo setiap pinjaman bisa dilihat di menu Informasi Peminjaman.',
    kata_kunci: 'berapa lama,lama pinjam,durasi,batas waktu,berapa hari',
  },
  {
    pertanyaan: 'Kenapa saya tidak bisa meminjam buku?',
    jawaban:
      'Penyebab yang umum: akun tidak aktif, masih ada denda yang belum lunas, batas pinjaman aktif ({maks_pinjam}) sudah tercapai, koleksi tidak aktif, atau stoknya sedang habis. Pesan yang muncul saat meminjam menjelaskan penyebabnya.',
    kata_kunci: 'tidak bisa pinjam,gagal pinjam,ditolak,tidak bisa meminjam',
  },
  {
    pertanyaan: 'Bagaimana jika stok buku habis?',
    jawaban:
      'Koleksi yang semua eksemplarnya sedang dipinjam belum bisa kamu pinjam. Cek lagi nanti di Beranda, atau minta rekomendasi buku lain dengan topik yang sama.',
    kata_kunci: 'stok habis,habis,tidak tersedia,kosong',
  },
  {
    pertanyaan: 'Bagaimana cara melihat buku yang sedang saya pinjam?',
    jawaban:
      'Buka menu Informasi Peminjaman. Di sana ada daftar pinjaman, tanggal jatuh tempo, status, dan denda jika ada.',
    kata_kunci: 'sedang dipinjam,pinjaman saya,daftar pinjam,informasi peminjaman,status pinjam',
  },
  {
    pertanyaan: 'Kapan tanggal jatuh tempo saya?',
    jawaban: 'Tanggal jatuh tempo tiap pinjaman tampil di menu Informasi Peminjaman.',
    kata_kunci: 'jatuh tempo,tanggal kembali,deadline,tenggat',
  },
  {
    pertanyaan: 'Bagaimana cara melihat riwayat peminjaman?',
    jawaban:
      'Buka menu Informasi Peminjaman, lalu gunakan filter status atau cari berdasarkan judul atau nomor transaksi.',
    kata_kunci: 'riwayat,history,riwayat pinjam,transaksi lama',
  },
  {
    pertanyaan: 'Bagaimana cara mencari koleksi?',
    jawaban:
      'Gunakan kolom pencarian di Beranda dengan judul, pengarang, kategori, atau kata kunci. Kamu juga bisa memakai filter kategori. Di chatbot ini kamu bisa menulis "cari buku tentang" diikuti topiknya.',
    kata_kunci: 'cari,cari buku,judul,pengarang,filter kategori',
  },
  {
    pertanyaan: 'Bagaimana cara mengetahui lokasi buku di rak?',
    jawaban:
      'Lihat detail koleksi di Beranda untuk lokasi rak dan nomor panggilnya. Rekomendasi buku dari chatbot juga menampilkan rak jika datanya tersedia.',
    kata_kunci: 'rak,lokasi,lokasi buku,nomor panggil,letak buku',
  },
  {
    pertanyaan: 'Bagaimana cara mengembalikan koleksi?',
    jawaban:
      'Serahkan koleksi secara fisik kepada Pustakawan. Pengembalian diproses dan dikonfirmasi oleh Pustakawan di sistem.',
    kata_kunci: 'kembali,cara kembali,kembali buku',
  },
  {
    pertanyaan: 'Kapan denda dikenakan?',
    jawaban:
      'Denda terbentuk jika koleksi melewati tanggal jatuh tempo. Tarif saat ini {tarif_denda}, dan hari Minggu tidak dihitung.',
    kata_kunci: 'denda,telat,kena denda,jatuh tempo lewat',
  },
  {
    pertanyaan: 'Berapa tarif denda keterlambatan?',
    jawaban:
      'Tarif denda saat ini {tarif_denda}. Hari Minggu tidak dihitung sebagai hari keterlambatan.',
    kata_kunci: 'tarif,tarif denda,berapa denda,biaya telat,besar denda',
  },
  {
    pertanyaan: 'Apakah hari Minggu dihitung dalam denda?',
    jawaban: 'Tidak. Hari Minggu tidak dihitung sebagai hari keterlambatan.',
    kata_kunci: 'minggu,hari minggu,hari libur denda',
  },
  {
    pertanyaan: 'Bagaimana cara membayar denda?',
    jawaban:
      'Bayar di luar sistem sesuai informasi pembayaran yang ditampilkan, lalu unggah bukti pembayarannya di menu Informasi Peminjaman. Status menjadi Menunggu verifikasi dan baru Lunas setelah disetujui Pustakawan.',
    kata_kunci: 'bayar,bayar denda,bukti bayar,unggah bukti,qris',
  },
  {
    pertanyaan: 'Berapa lama verifikasi pembayaran denda?',
    jawaban:
      'Pembayaran diverifikasi oleh Pustakawan dan statusnya tampil di menu Informasi Peminjaman. Jika terlalu lama belum berubah, tanyakan langsung ke Pustakawan.',
    kata_kunci: 'verifikasi,menunggu verifikasi,belum lunas padahal sudah bayar',
  },
  {
    pertanyaan: 'Mengapa bukti pembayaran saya ditolak?',
    jawaban:
      'Lihat alasan penolakan di menu Informasi Peminjaman, perbaiki sesuai alasan itu, lalu unggah ulang bukti pembayaran.',
    kata_kunci: 'bukti ditolak,pembayaran ditolak,unggah ulang',
  },
  {
    pertanyaan: 'Bagaimana cara masuk ke SIAPT?',
    jawaban: 'Di halaman login, masukkan pengenal akunmu (misalnya NIM) dan kata sandi.',
    kata_kunci: 'login,cara login,sign in',
  },
  {
    pertanyaan: 'Saya lupa kata sandi, bagaimana?',
    jawaban:
      'Pilih Lupa kata sandi di halaman login, lalu hubungi Admin lewat WhatsApp. Admin akan membantu mengatur ulang akunmu.',
    kata_kunci: 'lupa password,password,reset password,lupa',
  },
  {
    pertanyaan: 'Mengapa akun saya tidak bisa digunakan?',
    jawaban:
      'Periksa kembali pengenal dan kata sandimu. Jika terlalu sering salah, tunggu beberapa menit. Akun yang dinonaktifkan hanya bisa dipulihkan oleh Admin.',
    kata_kunci: 'akun nonaktif,akun diblokir,tidak bisa login,gagal login',
  },
  {
    pertanyaan: 'Bagaimana cara bertanya langsung kepada Pustakawan?',
    jawaban:
      'Jika chatbot belum bisa menjawab, akan muncul tombol WhatsApp dan tombol Ajukan ke Pustakawan. Tanggapan atas pengajuanmu bisa dilihat di tab Permintaan saya.',
    kata_kunci: 'tanya pustakawan,hubungi pustakawan,whatsapp,kontak pustakawan',
  },
  {
    pertanyaan: 'Di mana saya melihat tanggapan permintaan saya?',
    jawaban: 'Buka chatbot, lalu pilih tab Permintaan saya untuk melihat status dan tanggapan Pustakawan.',
    kata_kunci: 'tanggapan,permintaan saya,status permintaan,balasan pustakawan',
  },
  {
    pertanyaan: 'Apa saja yang bisa dibantu chatbot ini?',
    jawaban:
      'Aku bisa menjawab soal peminjaman, pengembalian, denda, dan akun, merekomendasikan buku dari katalog, serta memberi tips mencari referensi. Coba tulis "rekomendasi buku tentang pemrograman".',
    kata_kunci: 'bisa apa,fitur chatbot,bantuan,help',
  },
];
