/* Ringkasan Materi & Rumus Cepat (Cheat Sheet) per Subtes UTBK-SNBT
   Mendukung sintaks LaTeX inline $...$ dan blok $$...$$ untuk KaTeX. */

export const CHEATSHEETS = {
  PU: [
    {
      title: "Logika Implikasi & Ekuivalensi",
      tag: "Wajib Kuasai",
      body: "Pernyataan $p \\Rightarrow q$ ekuivalen dengan kontraposisinya $\\neg q \\Rightarrow \\neg p$ dan disjungsi $\\neg p \\lor q$. Ingkaran (negasi) dari $p \\Rightarrow q$ adalah $p \\land \\neg q$.",
    },
    {
      title: "Penarikan Kesimpulan (Modus)",
      tag: "Sering Keluar",
      body: "• Modus Ponens: $p \\Rightarrow q$, terjadi $p$ $\\therefore q$.\n• Modus Tollens: $p \\Rightarrow q$, terjadi $\\neg q$ $\\therefore \\neg p$.\n• Silogisme: $p \\Rightarrow q$ dan $q \\Rightarrow r$ $\\therefore p \\Rightarrow r$.",
    },
    {
      title: "Kuantor 'Semua' vs 'Sebagian'",
      tag: "Trik Cepat",
      body: "Jika ada premis 'Semua A adalah B' dan 'Sebagian C adalah A', kesimpulan selalu memakai kata 'Sebagian'. Jangan pernah menarik kesimpulan 'Semua' jika salah satu premis berkuantor 'Sebagian'.",
    },
    {
      title: "Pola Bilangan Bertingkat & Lompat",
      tag: "Kuantitatif PU",
      body: "Cek dulu selisih antar suku berdekatan ($U_2 - U_1$). Jika tidak beraturan, coba pola lompat 1 suku ($U_1, U_3, U_5$) atau pola Fibonacci ($U_n = U_{n-1} + U_{n-2}$).",
    },
  ],
  PPU: [
    {
      title: "Makna Konotatif vs Denotatif & Asosiasi",
      tag: "Konsep Inti",
      body: "Denotatif = makna kamus (lugas). Konotatif = makna kias/nilai rasa. Saat soal menanyakan makna kata tertentu dalam paragraf, selalu uji dengan mengganti kata itu di dalam konteks kalimat aslinya.",
    },
    {
      title: "Hubungan Antarparagraf & Kata Rujukan",
      tag: "Sering Keluar",
      body: "Perhatikan konjungsi antarkalimat: 'Oleh karena itu' (sebab-akibat), 'Namun/Akan tetapi' (pertentangan), 'Selain itu' (penambahan). Kata rujukan ('hal tersebut', 'ia') selalu mengacu pada kalimat tepat sebelumnya.",
    },
    {
      title: "Imbuhan & Perubahan Kelas Kata",
      tag: "Trik Cepat",
      body: "• meN- / ber- / di- umumnya membentuk verba (kata kerja).\n• peN-...-an / ke-...-an / -an umumnya membentuk nomina (kata benda).\n• Cek kesamaan pola makna imbuhan pada soal analogi kalimat.",
    },
  ],
  PBM: [
    {
      title: "Kalimat Efektif (SPOK & Kehematan)",
      tag: "Wajib Kuasai",
      body: "Kalimat baku minimal punya Subjek + Predikat jelas. Hindari preposisi ('di', 'bagi', 'untuk', 'dalam') di depan Subjek! Hindari pleonasme seperti 'sangat ... sekali', 'para siswa-siswa', 'agar supaya'.",
    },
    {
      title: "EYD V: Penulisan Huruf Kapital & Miring",
      tag: "Sering Keluar",
      body: "• Kapital: nama geografi spesifik ('Sungai Brantas'), jabatan diikuti nama ('Presiden ...').\n• Tidak kapital: jenis/satuan ('jeruk bali', 'bika ambon', 'gula jawa').\n• Miring: judul buku/media & istilah asing belum terserap.",
    },
    {
      title: "Tanda Koma & Konjungsi Intrakalimat",
      tag: "Trik Cepat",
      body: "Wajib koma SEBELUM: 'melainkan', 'sedangkan', 'tetapi'. JANGAN pakai koma sebelum 'bahwa', 'karena', 'agar', 'sehingga' di tengah kalimat (kecuali anak kalimat mendahului induk kalimat!).",
    },
  ],
  LBI: [
    {
      title: "Menemukan Gagasan Utama & Simpulan",
      tag: "Wajib Kuasai",
      body: "Baca kalimat pertama dan terakhir tiap paragraf terlebih dahulu. Pilihan jawaban yang terlalu sempit (hanya 1 contoh) atau terlalu luas (membawa info di luar teks) hampir pasti pengecoh.",
    },
    {
      title: "Fakta vs Opini & Keberpihakan Penulis",
      tag: "Sering Keluar",
      body: "Fakta didukung angka, tanggal, lokasi, atau riset nyata. Opini ditandai kata evaluatif ('seharusnya', 'sangat penting', 'diduga', 'terbaik'). Cek nada penulis: netral/informatif, kritis, atau persuasif.",
    },
    {
      title: "Strategi Teks Panjang (Scan First)",
      tag: "Hemat Waktu",
      body: "Baca pertanyaannya DULU sebelum membaca teks 4–5 paragraf! Garis bawahi kata kunci pertanyaan (nama tokoh, tahun, istilah khusus) lalu pindai cepat letaknya di bacaan.",
    },
  ],
  LBE: [
    {
      title: "Main Idea, Purpose & Author's Tone",
      tag: "High Yield",
      body: "Topic = what the text is about (noun phrase). Main Idea = Topic + Author's point. Tone clues: neutral ('explains', 'describes'), critical ('fails to', 'flawed'), supportive ('promising', 'crucial').",
    },
    {
      title: "Inference & True/False Traps",
      tag: "Watch Out",
      body: "Be suspicious of extreme qualifiers in options: 'always', 'never', 'only', 'all', 'must'. Correct inferences usually use hedged language ('may', 'likely', 'some', 'tends to') grounded directly in the passage.",
    },
    {
      title: "Vocabulary in Context & Pronoun Reference",
      tag: "Quick Hack",
      body: "Plug each option back into the sentence to test meaning + collocation. For pronoun reference ('it', 'they', 'this', 'which'), check singular/plural agreement with the closest preceding noun phrase.",
    },
  ],
  PK: [
    {
      title: "Eksponen & Logaritma Kilat",
      tag: "Rumus Inti",
      body: "• Eksponen: $a^m \\cdot a^n = a^{m+n}$, $\\frac{a^m}{a^n} = a^{m-n}$, $(a^m)^n = a^{mn}$, $a^{-n} = \\frac{1}{a^n}$.\n• Logaritma: ${^a\\log(b \\cdot c)} = {^a\\log b} + {^a\\log c}$, ${^a\\log b^n} = n \\cdot {^a\\log b}$.",
    },
    {
      title: "Persamaan Kuadrat & Vieta",
      tag: "Sering Keluar",
      body: "Untuk $ax^2 + bx + c = 0$ dengan akar $x_1, x_2$:\n$$x_1 + x_2 = -\\frac{b}{a}, \\quad x_1 \\cdot x_2 = \\frac{c}{a}, \\quad D = b^2 - 4ac$$\nIdentitas penting: $x_1^2 + x_2^2 = (x_1 + x_2)^2 - 2x_1 x_2$.",
    },
    {
      title: "Kecukupan Data (Pernyataan 1 & 2)",
      tag: "Trik SNBT",
      body: "Uji Pernyataan (1) SENDIRI dulu, lalu lupakan (1) dan uji Pernyataan (2) SENDIRI! Ingat: pertanyaan 'Apakah $x > 0$?' cukup dijawab 'YA pasti' atau 'TIDAK pasti' (bukan harus bernilai positif).",
    },
    {
      title: "Geometri Sudut, Segitiga & Lingkaran",
      tag: "Wajib Hafal",
      body: "Triple Pythagoras cepat: $(3,4,5)$, $(5,12,13)$, $(7,24,25)$, $(8,15,17)$. Luas lingkaran $L = \\pi r^2$, sudut pusat $= 2 \\times$ sudut keliling yang menghadap busur sama.",
    },
  ],
  PM: [
    {
      title: "Barisan & Deret Aritmetika / Geometri",
      tag: "Rumus Inti",
      body: "Aritmetika: $U_n = a + (n-1)b$, $S_n = \\frac{n}{2}(a + U_n)$.\nGeometri: $U_n = ar^{n-1}$, $S_\\infty = \\frac{a}{1-r}$ (untuk $|r| < 1$).",
    },
    {
      title: "Statistika & Rata-Rata Gabungan",
      tag: "Sering Keluar",
      body: "$$\\bar{x}_{\\text{gab}} = \\frac{n_1 \\bar{x}_1 + n_2 \\bar{x}_2}{n_1 + n_2}$$\nIngat: jika semua data dikali $k$ lalu ditambah $c$, maka mean/median/kuartil ikut $\\times k + c$, sedangkan jangkauan & simpangan baku hanya $\\times |k|$!",
    },
    {
      title: "Peluang, Kombinasi & Permutasi",
      tag: "Wajib Kuasai",
      body: "Urutan diperhatikan $\\rightarrow$ Permutasi $P(n,r) = \\frac{n!}{(n-r)!}$. Urutan bebas $\\rightarrow$ Kombinasi $C(n,r) = \\frac{n!}{r!(n-r)!}$. Peluang komplemen: $P(A^c) = 1 - P(A)$.",
    },
    {
      title: "Aritmetika Sosial, Diskon & Laju",
      tag: "Soal Cerita",
      body: "Diskon bertingkat $d_1\\%$ lalu $d_2\\%$ $\\neq (d_1+d_2)\\%$, melainkan harga akhir $= (1-d_1)(1-d_2)H_0$. Kecepatan rata-rata $= \\frac{\\text{Total Jarak}}{\\text{Total Waktu}}$.",
    },
  ],
};
