# # OILMAP — Indonesia Oil Refinery Temporal WebGIS

**OILMAP** merupakan aplikasi *Web Geographic Information System (WebGIS)* yang dikembangkan untuk menyajikan visualisasi spasial dan temporal persebaran serta karakteristik kilang minyak di Indonesia. Aplikasi ini memungkinkan pengguna melihat lokasi kilang minyak, informasi kapasitas pengolahan, produksi LPG, serta perubahan data berdasarkan tahun.

## 1. Deskripsi Produk

OILMAP dikembangkan sebagai media visualisasi informasi geospasial pada sektor industri minyak dan gas bumi (*Oil and Gas*). Sistem ini mengintegrasikan data spasial dan atribut kilang minyak ke dalam platform berbasis web yang interaktif.

Fitur utama OILMAP meliputi:

- Visualisasi persebaran lokasi kilang minyak di Indonesia.
- Pemilihan tahun untuk menampilkan data temporal.
- Informasi atribut kilang melalui *popup* peta.
- Penyajian kapasitas pengolahan dalam satuan BPSD.
- Penyajian data produksi LPG.
- Tabel database kilang yang dilengkapi fitur pencarian dan filter.
- Pengelolaan data melalui fitur tambah, edit, dan hapus sesuai implementasi API.

## 2. Teknologi Pembangun

| Teknologi | Fungsi |
|---|---|
| HTML5 | Struktur halaman aplikasi. |
| CSS3 | Pengaturan tampilan dan desain antarmuka. |
| JavaScript | Interaksi dan pengolahan fitur aplikasi. |
| Bootstrap 5 | Komponen antarmuka responsif. |
| LeafletJS | Visualisasi peta interaktif. |
| GeoServer | Publikasi data spasial melalui layanan WMS. |
| MySQL | Penyimpanan data atribut dan spasial. |
| PHP | Penghubung aplikasi dengan database melalui API. |
| XAMPP | Lingkungan server lokal untuk pengembangan. |
| Esri World Imagery | *Basemap* berupa citra satelit. |

## 3. Sumber Data

Data yang digunakan dalam OILMAP mencakup informasi lokasi dan karakteristik kilang minyak di Indonesia. Data tersebut disusun dalam bentuk data spasial dan atribut untuk mendukung visualisasi serta analisis informasi berdasarkan tahun.

Atribut data meliputi:

- Nama kilang.
- Provinsi dan kabupaten.
- Koordinat geografis (*latitude* dan *longitude*).
- Kapasitas pengolahan (BPSD).
- Produksi LPG (ton).
- Tahun data.
- Sumber informasi.

Periode data yang tersedia dalam database mencakup tahun **2020–2024**, sedangkan data spasial yang dipublikasikan melalui GeoServer pada versi aplikasi ini mencakup tahun **2020–2022**.

**Referensi sumber data:**

- Data lokasi kilang: [Cantumkan nama sumber dan URL referensi].
- Data kapasitas pengolahan: [Cantumkan nama sumber dan URL referensi].
- Data produksi LPG: [Cantumkan nama sumber dan URL referensi].
- *Basemap*: [Esri World Imagery](https://www.arcgis.com/home/item.html?id=10df2279f9684e4a9f6a7f08febac2a9).

## 4. Tangkapan Layar Komponen Produk

Dokumentasi visual berikut memperlihatkan tampilan dan komponen utama aplikasi OILMAP.

### 4.1 Halaman Utama

![Halaman Utama OILMAP](screenshots/halaman-utama.png)

### 4.2 Peta Interaktif

![Peta Interaktif OILMAP](screenshots/peta-interaktif.png)

### 4.3 Informasi Atribut Kilang

![Informasi Atribut Kilang](screenshots/informasi-kilang.png)

### 4.4 Database Kilang

![Database Kilang](screenshots/database-kilang.png)

### 4.5 Filter dan Pencarian Data

![Filter dan Pencarian Data](screenshots/filter-pencarian.png)

## 5. Instalasi dan Menjalankan Aplikasi

1. Instal XAMPP, kemudian jalankan Apache dan MySQL.
2. Letakkan folder OILMAP di direktori `htdocs`.
3. Buat database `oilmap_db` melalui phpMyAdmin dan siapkan struktur serta data tabel yang diperlukan.
4. Sesuaikan konfigurasi koneksi database pada `config/database.php`.
5. Siapkan GeoServer dan publikasikan *layer* spasial OILMAP melalui layanan WMS.
6. Jalankan aplikasi melalui browser menggunakan alamat:

   `http://localhost/OILMAP/`

## 6. Pengembang

**OILMAP — Indonesia Oil Refinery Temporal WebGIS**

Repository GitHub: [AurelFerdinanPradinta/OILMAP](https://github.com/AurelFerdinanPradinta/OILMAP)