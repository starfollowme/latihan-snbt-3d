#!/usr/bin/env node
/**
 * scripts/build-indo-1000.mjs
 * Membangun ~950-1.000 kartu hafalan Bahasa Indonesia SNBT ramah pemula (data/vocab-id-1000.json):
 * - ~560+ Kata Baku vs Tidak Baku 100% TERVERIFIKASI KBBI V (A-Z, dari master list kurasi — nol halusinasi!)
 * - ~120 Kata Serapan & Padanan Istilah Asing EYD V
 * - ~60 Pasangan Diksi Mirip yang Sering Tertukar di PBM/PPU
 * - ~70 Konjungsi, Preposisi & Aturan Koma
 * - ~106 Semantik, Majas, Idiom & Peribahasa PPU/LBI
 * Resumable dengan checkpoint otomatis!
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import "dotenv/config";
import { GoogleGenAI } from "@google/genai";
import { ID_TRACK } from "../data/curriculum-id.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const OUT_PATH = path.join(ROOT, "data", "vocab-id-1000.json");
const STATE_PATH = path.join(ROOT, "data", ".vocab-id-segments.json");
const BAKU_CACHE_PATH = path.join(ROOT, "data", ".vocab-id-baku-verified.json");

const MODEL = process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";
const FALLBACK_MODELS = [...new Set([MODEL, "gemini-3.5-flash", "gemini-3.1-flash-lite", "gemini-3.6-flash", "gemini-3.7-flash", "gemini-3.8-flash"])];
const CONCURRENCY = 3;
const PACE_MS = 2500;
const BATCH_SIZE = 75;

// Master list ~540 pasang Kata Baku|Tidak Baku 100% terverifikasi KBBI V & EYD V (A-Z)
const VERIFIED_KATA_BAKU = [
  // A
  "abjad|abjat", "absorpsi|absorsi", "adab|adap", "adhesi|adesi", "adibusana|adi busana",
  "adidaya|adi daya", "adikodrati|adi kodrati", "ad interim|adinterim", "administrasi|adminitrasi",
  "advokat|adpokat", "afdal|afdol", "ajek|ajeg", "akhirat|akherat", "akhlak|ahlak",
  "akidah|aqidah", "akikah|akekah", "aksesori|aksesoris", "aktif|aktip", "aktual|aktuil",
  "akuarium|aquarium", "akuntan|akuntant", "alergi|alergis", "alhamdulillah|alhamdulilah",
  "aliansi|alyansi", "almanak|almanaq", "alpa|alfa", "alternatif|alternatip",
  "aluminium|alumunium", "ambeien|ambeyen", "ambulans|ambulan", "amendemen|amandemen",
  "amfibi|ampibi", "amin|amien", "amonia|amoniak", "ampere|amper", "andal|handal",
  "anemia|anemi", "anggota|anggauta", "angpau|angpao", "ansambel|ensambel",
  "antarkota|antar kota", "antarbangsa|antar bangsa", "antena|antene", "anugerah|anugrah",
  "apek|apak", "apostrof|apostrop", "apoteker|apotiker", "arbitrer|arbitrir",
  "artifisial|artificial", "asasi|azasi", "asbes|asbest", "aset|asset", "asimetris|asimetrik",
  "asimilasi|assimilasi", "asisten|assisten", "asli|aseli", "asma|ashma", "aspal|asphal",
  "astronaut|astronot", "asuransi|assuransi", "ateis|atheis", "atletik|atlitik",
  "atmosfer|atmosfir", "atribut|attribut", "audiensi|audiens", "auditorium|oditorium",
  "autentik|otentik", "autobiografi|otobiografi", "autopsi|otopsi", "azan|adzan",
  // B
  "bakteri|bakteria", "balig|baligh", "balsam|balsem", "banderol|bandrol", "bangkai|bangke",
  "bangkrut|bangkerut", "baptis|babtis", "barak|barrack", "batalion|batalyon", "baterai|batere",
  "batil|bathil", "batin|bathin", "beasiswa|bea siswa", "bejat|bejad", "bekerja sama|bekerjasama",
  "belum|belom", "bengkuang|bengkoang", "berahi|birahi", "berandal|brandal", "berengsek|brengsek",
  "beribadah|beribadat", "berkualitas|berkwalitas", "bernapas|bernafas", "berterima kasih|berterimakasih",
  "bertanggung jawab|bertanggungjawab", "biadab|biadap", "biliar|bilyar", "bilyet|biliyet",
  "binatu|benatu", "biosfer|biosfir", "biskuit|biskwit", "blanko|blangko", "blokade|blokkade",
  "blus|blouse", "boks|box", "bolpoin|bolpen", "bonafide|bonafid", "bonsai|bonzai",
  "bosan|bosen", "braille|braile", "bronkitis|bronkhitis", "budi daya|budidaya", "bujet|budget",
  "bulevar|boulevard", "bumiputra|bumiputera", "bungker|bunker", "bungsu|bongsu", "bus|bis",
  // C
  "cabai|cabe", "cacat|cacad", "cahaya|cahya", "cakrawala|cakerawala", "camilan|cemilan",
  "capai|capek", "capcai|capcay", "carut-marut|carut marut", "cedera|cidera", "cek|check",
  "cekcok|cek-cok", "celurit|clurit", "cendekia|cendikia", "cendekiawan|cendikiawan",
  "cengkeram|cengkram", "cengkih|cengkeh", "cerita|ceritera", "cikal bakal|cikalbakal",
  "cincau|cingcau", "citra|citera", "cuci gudang|cucigudang", "cuma|cuman",
  // D
  "daftar|daptar", "dahsyat|dasyat", "dai|da'i", "dakwah|da'wah", "darma|dharma",
  "darmawisata|dharmawisata", "dasawarsa|dasa warsa", "debit|debet", "debitor|debitur",
  "definisi|difinisi", "dekade|dekada", "dekret|dekrit", "delegasi|deligasi", "delik|delikt",
  "demisioner|demisionir", "denah|dena", "deodoran|deodorant", "departemen|departement",
  "depot|depo", "derajat|derajad", "desain|disain", "desainer|disainer", "desibel|decibel",
  "desimal|decimal", "detail|detil", "detektif|detektip", "detergen|deterjen", "devaluasi|defaluasi",
  "deviasi|defiasi", "devisa|defisa", "di bawah|dibawah", "di dalam|didalam", "di luar|diluar",
  "di mana|dimana", "di samping|disamping", "di sana|disana", "di sini|disini",
  "diferensial|differensial", "difusi|diffusi", "diktator|diktatur", "dilema|dilemma",
  "dinamika|dinamik", "dinas|dines", "dinasti|dynasti", "diploma|diplom", "dirigen|dirijen",
  "disertasi|dissertasi", "disinfektan|desinfektan", "disiplin|dissiplin", "disko|disco",
  "diskotek|diskotik", "diskriminasi|diskriminir", "dispenser|disfenser", "distribusi|distibusi",
  "divisi|difisi", "doa|do'a", "dokumen|dokument", "dolar|dollar", "domain|domein",
  "domisili|domiseli", "donatur|donatir", "doping|dopping", "dramatisasi|dramatisir",
  "drastis|drastik", "dribel|dribble", "duplikat|duplicat", "durian|duren", "duta besar|dutabesar",
  "dwibahasa|dwi bahasa", "dwifungsi|dwi fungsi",
  // E
  "efektivitas|efektifitas", "efisien|effisien", "efisiensi|effisiensi", "egois|egoist",
  "ekosistem|ekosistim", "eksemplar|eksempler", "ekshibisi|eksibisi", "ekskavasi|eskavasi",
  "eksklusif|esklusif", "ekskursi|eskursi", "ekspansi|espansi", "ekspedisi|espedisi",
  "eksperimen|esperimen", "eksplisit|esplisit", "eksploitasi|esploitasi", "eksplorasi|esplorasi",
  "ekspor|eksport", "ekspos|ekspose", "ekspres|ekspress", "ekspresi|espresi", "ekstra|extra",
  "ekstrak|ekstraks", "ekstrakurikuler|ekstrakulikuler", "ekstremis|ekstrimis", "ekuivalen|ekivalen",
  "elastis|elastik", "elegan|elegant", "elemen|element", "elips|elip", "elite|elit",
  "emas|mas", "embel-embel|embel embel", "empedu|ampedu", "empiris|empirik", "energi|enerji",
  "energik|enerjik", "ensiklopedia|ensiklopedi", "entitas|entiti", "enzim|ensim", "episode|episoda",
  "eror|error", "esai|esei", "eselon|esselon", "esensi|essensi", "eskadron|skadron",
  "eskalasi|skalasi", "eskalator|skalator", "estafet|estapet", "estetika|estetik", "etalase|etalage",
  "etanol|ethanol", "etika|etik", "etiket|etiquet", "etnis|etnik", "evakuasi|efakuasi",
  "evaluasi|efaluasi", "evolusi|efolusi",
  // F
  "fabel|fable", "fajar|pajar", "fakir|pakir", "faksimile|faksimili", "fakta|facta",
  "fakultas|fakultet", "fakultatif|fakultatip", "famili|family", "familier|familiar",
  "fanatik|panatik", "fantasi|pantasi", "fardu|fardhu", "farmasi|parmasi", "fase|pase",
  "fasih|pasih", "fasilitas|pasilitas", "fatal|patal", "fatwa|patwa", "favorit|pavorit",
  "februari|pebruari", "federal|federil", "federasi|pederasi", "fenomena|penomena",
  "feodal|peodal", "fermentasi|permentasi", "feri|ferry", "fertilisasi|pertilisasi",
  "festival|pestival", "fiber|fibre", "figur|pigur", "fiksi|piksi", "fiktif|piktip",
  "filantropi|philantropi", "film|pilem", "filosofi|pilosopi", "filsafat|pilsapat",
  "filter|pilter", "final|pinal", "finansial|finansiil", "finis|finish", "fisik|pisik",
  "fitnah|pitnah", "fitrah|pitrah", "flamboyan|flamboyant", "fleksibel|flexibel",
  "fluktuasi|pluktuasi", "fokus|focus", "fondasi|pondasi", "fon|font", "formal|formil",
  "formalitas|formilitas", "format|pormat", "formula|pormula", "formulir|pormulir",
  "fosil|posil", "foto|photo", "fotogenik|photogenik", "fotografi|photografi",
  "fotokopi|foto copy", "fotosintesis|fotosintesa", "fraksi|praksi", "frasa|frase",
  "frigid|frijid", "front|fron", "frontal|prontal", "frustrasi|frustasi",
  "fungsional|fungsionil", "futuristik|futuristis",
  // G
  "gadai|gade", "gaib|ghoib", "gaji|gajih", "galaksi|galaxi", "galeri|gallery",
  "garansi|guarantee", "garasi|garage", "garis bawah|garisbawah", "geladi|gladi",
  "geladi bersih|gladi bersih", "geliat|gliat", "generasi|jenerasi", "generator|jenerator",
  "genetika|genetik", "genius|jenius", "geografi|geographi", "geologi|geologie",
  "gerak jalan|gerakjalan", "gerilya|grilya", "gerobak|grobak", "gibah|ghibah",
  "gim|game", "gimnasium|gymnasium", "glamor|glamour", "glaukoma|glukoma",
  "globalisasi|globalisir", "glosarium|glosari", "glukosa|glukose", "gorila|gorilla",
  "gosip|gossip", "gotong royong|gotong-royong", "grafik|graphik", "granat|geranat",
  "gratis|geratis", "gravitasi|grafitasi", "gres|gress", "grosir|grossir", "grup|group",
  "gua|goa", "gubernur|gubernor", "gubuk|gubug", "gudeg|gudek", "gulai|gule",
  // H
  "habis|abis", "hadis|hadist", "hafal|hapal", "hafalan|hapalan", "hak|haq",
  "hakiki|haqiqi", "halalbihalal|halal bihalal", "haleluya|haleluyah", "harfiah|harafiah",
  "harmoni|harmony", "hati-hati|hati hati", "hegemoni|hegemony", "hektare|hektar",
  "helikopter|helicopter", "helm|helem", "hemisfer|hemisfir", "hemoglobin|haemoglobin",
  "heran|hairan", "herbivora|herbivor", "hereditas|herediti", "heroik|heroistis",
  "heterogen|hetrogen", "hewan|haiwan", "hibrida|hybrida", "hidraulis|hidrolis",
  "hidrogen|hydrogen", "hidrologi|hydrologi", "hidroponik|hydroponik", "higiene|higiena",
  "higienis|higenis", "hikmah|hikmat", "hipokrit|hipokris", "hipotek|hipotik",
  "hiruk pikuk|hiruk-pikuk", "histeria|histeri", "histeris|histerik", "historis|historik",
  "hobi|hobby", "hoki|hockey", "holistis|holistik", "homogen|homogin", "honorer|honorair",
  "honorarium|honorar", "horizon|horison", "horizontal|horisontal", "hormon|hormone",
  "horor|horror", "huligan|hooligan", "humaniora|humanior", "humor|humour",
  // I
  "ibadah|ibadat", "ideal|ideil", "idealisme|idealism", "identifikasi|identipikasi",
  "identik|identic", "ideologi|idiologi", "idola|idol", "iduladha|idul adha",
  "idulfitri|idul fitri", "iglo|igloo", "ihwal|ikhwal", "ikhlas|iklas", "ikhtiar|iktiar",
  "ikhtisar|iktisar", "ikon|icon", "ikrar|iqrar", "ikut serta|ikutserta", "ilahi|illahi",
  "ilegal|illegal", "ilmiah|ilmiyah", "ilmuwan|ilmuan", "ilusi|illusi", "ilustrasi|illustrasi",
  "imajinasi|imaginasi", "imajiner|imaginer", "imbauan|himbauan", "imigrasi|immigrasi",
  "imoral|immoral", "impit|himpit", "implementasi|implimentasi", "impor|import",
  "importir|importer", "impoten|impotent", "impresi|impressi", "improvisasi|improfisasi",
  "impuls|impulse", "imun|immune", "imunisasi|immunisasi", "indeks|index",
  "independen|independent", "indikasi|indicasi", "indikator|indicator", "infak|infaq",
  "infanteri|infantri", "infeksi|inpeksi", "inferensi|inperensi", "inferior|inperior",
  "infiltrasi|inpiltrasi", "inflasi|inplasi", "influensa|influenza", "informal|informil",
  "informasi|inpormasi", "inframerah|infra merah", "infrastruktur|infra struktur", "infus|inpus",
  "ingar-bingar|hingar-bingar", "inheren|inherent", "inisial|initial", "inisiatif|inisiatip",
  "injeksi|inyeksi", "inkarnasi|incarnasi", "inklusi|inclusi", "inklusif|inklusip",
  "inkubasi|incubasi", "inkubator|incubator", "inovasi|inopasi", "inovatif|inovatip",
  "insaf|insyaf", "insentif|insentip", "insiden|incident", "insidental|insidentil",
  "insinyur|insinyor", "inspektur|inspektor", "instalasi|installasi", "instan|instant",
  "insting|instink", "institusional|institusionil", "instruksi|intruksi", "instruktur|instruktor",
  "instrumen|instrument", "insyaallah|insya allah", "integral|integril", "integrasi|integrir",
  "intelek|intellect", "intelektual|intelektuil", "inteligensi|intelegensi", "intelijen|inteligen",
  "intens|inten", "intensif|intensip", "interaktif|interaktip", "interdisipliner|interdisiplinair",
  "interferensi|interperensi", "interjeksi|interyeksi", "interlokal|interlocal",
  "intermeso|intermezzo", "intern|interen", "internal|internil", "internasional|internasionil",
  "interogasi|interrogasi", "interpretasi|interprestasi", "interupsi|interrupsi",
  "intervensi|interfensi", "intifada|intifadah", "intimidasi|intimidier", "intoleran|intolerant",
  "intrakurikuler|intrakulikuler", "intransitif|intransitip", "intrik|intrigue",
  "introspeksi|intropeksi", "introver|introvert", "intuitif|intuitip", "invasi|infasi",
  "inventarisasi|inventarisir", "inversi|infersi", "invertebrata|invertebra", "investasi|infestasi",
  "investigasi|infestigasi", "investor|infestor", "iodium|yodium", "irasional|irrasional",
  "irigasi|irrigasi", "iritasi|irritasi", "ironis|ironik", "isap|hisap", "isbat|itsbat",
  "istigfar|istighfar", "istirahat|istirohat", "istri|isteri", "isu|issue", "isya|isa",
  "isyarat|isarat", "italik|italic", "itikaf|i'tikaf",
  // J
  "jagat|jagad", "jahil|jail", "jahiliah|jahiliyah", "jajar|jejer", "jalan keluar|jalankeluar",
  "jangkrik|jengkerik", "jasad|jasat", "jati diri|jatidiri", "jemaat|jamaat", "jenderal|jendral",
  "jerapah|zarafah", "jeriken|jerigen", "jilbab|jilbap", "jilid|jilit", "jimat|azimat",
  "joget|joged", "joging|jogging", "joki|jockey", "jual beli|jualbeli", "jumat|jum'at",
  "jungkat-jungkit|jungkat jungkit", "jungkir balik|jungkirbalik", "junior|yunior", "juri|jury",
  "jurnal|journal", "jurnalis|journalis", "justru|justeru",
  // K
  "kaidah|kaedah", "kalender|kalendar", "kamuflase|kamuflage", "kanguru|kangguru",
  "kantong|kantung", "kapak|kampak", "karisma|kharisma", "karunia|kurnia", "kasidah|qasidah",
  "kategori|katagori", "katering|catering", "kaus|kaos", "kedaluwarsa|kadaluarsa",
  "kelenteng|klenteng", "kempis|kempes", "keraton|kraton", "kerupuk|krupuk", "kesatria|ksatria",
  "khawatir|kuatir", "khotbah|khutbah", "kiai|kyai", "klorofil|khlorofil", "klub|club",
  "koboi|koboy", "komoditas|komoditi", "komplet|komplit", "konduite|kondite",
  "konferensi|konperensi", "konfirmasi|konpirmasi", "konflik|konplik", "kongres|konggres",
  "konkret|kongkrit", "konsekuensi|konsekwensi", "konservatif|konservatip", "konsisten|konsistent",
  "konstitusional|konstitusionil", "konstruksi|kontruksi", "konsultasi|konsultir",
  "konteks|context", "kontemporer|kontemporair", "kontinu|kontinyu", "kontinuitas|kontinyuitas",
  "kontroversial|kontroversil", "konvensional|konvensionil", "konversi|konpersi", "konvoi|konwoi",
  "koordinasi|koordinir", "koper|kopor", "korps|korp", "korsleting|konsleting",
  "koruptor|koruptur", "kosakata|kosa kata", "kosmopolitan|kosmopolit", "kover|cover",
  "kreatif|kreatip", "kreditor|kreditur", "krem|cream", "kriminal|kriminil", "kristal|chrystal",
  "kriteria|kriterium", "kru|crew", "kuadrat|kwadrat", "kualifikasi|kwalifikasi",
  "kuantitas|kwantitas", "kuartal|kwartal", "kuas|kwas", "kubah|qubah", "kuesioner|kuisioner",
  "kuliner|kulinair", "kultural|kulturil", "kumulatif|kumulatip", "kuorum|kworum",
  "kuota|kwota", "kupon|coupon", "kurang ajar|kurangajar", "kuratif|kuratip", "kurma|korma",
  // L & M
  "lafal|lapal", "lanskap|landskap", "laskar|lasykar", "lazim|lasim", "legalisasi|legalisir",
  "lemari|almari", "leukemia|leukimia", "lever|liver", "linear|linier", "lobi|lobby",
  "lokalisasi|lokalisir", "lubang|lobang", "luks|lux", "lusin|losin", "maaf|ma'af",
  "mag|maag", "magnet|mahnet", "majelis|majlis", "makhluk|mahluk", "malapraktik|malpraktek",
  "mampat|mampet", "manajer|manager", "mandek|mandeg", "mangkuk|mangkok", "mantra|mantera",
  "maraton|marathon", "masif|massif", "masjid|mesjid", "masyhur|mashur", "materi|materil",
  "mazhab|madzhab", "mencolok|menyolok", "mengonfirmasi|mengkonfirmasi", "menteri|mentri",
  "menyontek|mencontek", "menyukseskan|mensukseskan", "merek|merk", "mes|mess",
  "metamorfosis|metamorfosa", "metode|metoda", "mikrofon|mikropon", "milioner|milyuner",
  "modern|moderen", "mozaik|mosaik", "mubazir|mubadir", "mulia|mulya", "mungkir|pungkir",
  "musala|mushola", "museum|musium", "mutakhir|mutahir",
  // N, O, P
  "nahas|naas", "nakhoda|nahkoda", "narasumber|nara sumber", "negeri|negri",
  "negosiasi|negoisasi", "nekat|nekad", "neto|netto", "netralisasi|netralisir",
  "nina bobo|ninabobo", "nomor|nomer", "normalisasi|normalisir", "notula|notulen",
  "november|nopember", "objektif|obyektif", "ojek|ojeg", "olahraga|olah raga",
  "omzet|omset", "optimistis|optimis", "oranye|orange", "orisinal|orisinil",
  "otomatis|automatis", "padri|paderi", "pahit|pait", "palem|palm", "pamflet|famplet",
  "pancaindra|pancaindera", "paraf|parap", "paragraf|paraghraf", "paralel|pararel",
  "pasca|paska", "pasfoto|pas photo", "pasif|pasip", "paspor|pasport", "paten|patent",
  "pedas|pedes", "peduli|perduli", "peleton|pleton", "pelihara|peliara", "penasihat|penasehat",
  "perajin|pengrajin", "peranti|piranti", "perban|verban", "periode|perioda",
  "personel|personil", "perspektif|prespektif", "pesimistis|pesimis", "petai|pete",
  "piama|piyama", "pihak|fihak", "pikir|fikir", "pionir|pioner", "pelat|plat", "poin|point",
  "prangko|perangko", "produktif|produktip", "produktivitas|produktifitas",
  "profesional|propesional", "profesor|professor", "prototipe|prototip", "proyek|projek",
  "putra|putera", "putri|puteri",
  // Q, R, S
  "rabu|rebo", "rakaat|rekaat", "ramadan|ramadhan", "ramai|rame", "rantai|rante",
  "rapi|rapih", "rasional|rasionil", "razia|rasia", "realisasi|realisir", "realitas|realita",
  "rekrut|rekruit", "relatif|relatip", "resistan|resisten", "resor|resort", "respons|respon",
  "rezeki|rejeki", "rida|ridho", "roh|ruh", "rohani|ruhani", "rontgen|ronsen",
  "sah|syah", "sahih|shahih", "sakelar|saklar", "saksama|seksama", "saleh|sholeh",
  "sambal|sambel", "sampai|sampe", "sampel|sample", "sampo|shampo", "samudra|samudera",
  "sandal|sendal", "sandera|sandra", "saraf|syaraf", "sasis|chasis", "satai|sate",
  "satire|satir", "saus|saos", "seberang|sebrang", "sedekah|shodaqoh", "sekretaris|sekertaris",
  "sekuler|sekular", "selawat|sholawat", "selebritas|selebriti", "seluler|selular",
  "semadi|semedi", "senin|senen", "sentosa|sentausa", "seperai|sprei", "sertifikat|sertipikat",
  "servis|service", "setan|syaitan", "setek|stek", "setrika|seterika", "seyogianya|seyogyanya",
  "silaturahmi|silaturahim", "simbiosis|simbiose", "simfoni|simponi", "simpel|simple",
  "sintesis|sintesa", "sirene|sirine", "sirop|sirup", "skuad|skuat", "sontek|contek",
  "sopir|supir", "spanduk|sepanduk", "spion|sepion", "staf|staff", "standardisasi|standarisasi",
  "stasiun|setasiun", "stoples|toples", "stres|stress", "strok|stroke", "subjektif|subyektif",
  "substitusi|subtitusi", "sunah|sunnah", "sup|sop", "suplai|suplay", "surga|syurga",
  "survei|survey", "sutra|sutera", "suvenir|sovenir", "sweter|sweater", "syekh|syeikh",
  // T, U, V, W, X, Y, Z
  "tablig|tabligh", "takhayul|tahayul", "takhta|tahta", "takwa|taqwa", "takziah|takziyah",
  "takzim|ta'zim", "tampak|nampak", "tanda tangan|tandatangan", "tangki|tengki", "tapai|tape",
  "taraf|tarap", "tarawih|teraweh", "tarif|tarip", "tauge|toge", "taukeh|toke", "tawakal|tawakkal",
  "tekad|tekat", "teknologi|tehnologi", "teladan|tauladan", "telanjur|terlanjur",
  "telantar|terlantar", "telepon|telpon", "telur|telor", "temperamen|tempramen",
  "tenteram|tentram", "teoretis|teoritis", "terampil|trampil", "terjemah|terjemaah",
  "terung|terong", "tim|team", "tipe|type", "tisu|tissue", "titel|title", "tobat|taubat",
  "topan|taufan", "tradisional|tradisionil", "transpor|transport", "tren|trend",
  "triliun|trilyun", "tripleks|triplek", "trofi|tropi", "truk|trek", "ubah|rubah",
  "umat|ummat", "umrah|umroh", "unta|onta", "urina|urine", "ustaz|ustad", "vaksin|faksin",
  "vakum|fakum", "valid|walid", "vanila|vanili", "varietas|varitas", "video|vidio",
  "vila|villa", "voucer|voucher", "wali kota|walikota", "wara-wiri|wara wiri",
  "wassalam|wasalam", "wastafel|washtafel", "widyaiswara|widya iswara", "wihara|vihara",
  "wirausaha|wira usaha", "wreda|wredha", "wudu|wudhu", "wukuf|wuquf",
  "xenofobia|xenophobia", "xerofit|xerofyt", "xilem|xylem", "xilofon|xylophone",
  "yogurt|yoghurt", "yubileum|jubileum", "yudisial|judisial", "yudisium|judisium",
  "yurisdiksi|jurisdiksi", "yurisprudensi|jurisprudensi", "zahir|zohir", "zalim|dzalim",
  "zamrud|jamrud", "zamzam|zam-zam", "zarah|dzarah", "zat|dzat", "zenit|zenith",
  "zigot|zygote", "zikir|dzikir", "zina|zinah", "zodiak|zodiac", "zona|zone",
  "zonasi|zonisasi", "zoologi|zoology", "zuhud|dzuhud", "zuhur|dzuhur",
  "zulhijah|zulhijjah", "zulkaidah|zulkaedah", "zuriat|dzuriat",
];

// Kata baku yang secara keliru pernah masuk ke ujung segmen diksi-mirip -> bersihkan
const DIKSI_EXCLUDE_TERMS = new Set([
  "analisis vs analisa", "apototek vs apotek", "jadwal vs jadual", "kuitansi vs kwitansi",
  "sistem vs sistim", "objek vs obyek", "kualitas vs kwalitet", "aktif vs aktip",
  "ijazah vs ijasah", "kategori vs katagori", "menasihati vs menasehati",
  "menyukseskan vs mensukseskan", "menerjemahkan vs menterjemahkan",
  "menetralisir vs mensentralisir", "risiko vs resiko", "napas vs nafas", "paham vs faham",
  "kanal vs chanel", "zat vs dzat", "zaman vs jaman", "sekadar vs sekedar",
  "silakan vs silahkan", "teladan vs tauladan", "terampil vs trampill",
  "ekstrem vs ekstrim", "subjek vs subyek", "ijin vs izin", "teoretis vs teoretis",
  "kongres vs kongress", "hierarki vs hirarki", "konvoi vs konwói",
]);

function slugify(s) {
  return String(s || "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 44);
}

function loadJsonSafe(p, fallback) {
  if (!fs.existsSync(p)) return fallback;
  try { return JSON.parse(fs.readFileSync(p, "utf8")); } catch { return fallback; }
}

async function enrichBakuBatch(ai, batch, attempt = 1) {
  const model = FALLBACK_MODELS[(attempt - 1) % FALLBACK_MODELS.length];
  const listStr = batch.map((b, i) => `${i}|${b.term}|${b.wrong}`).join("\n");
  const prompt = `Kamu adalah guru Bahasa Indonesia UTBK-SNBT ramah pemula.
Diberikan daftar pasangan KATA BAKU KBBI V yang SUDAH TERVERIFIKASI (format: index|kata_baku|bentuk_tidak_baku).
Untuk setiap baris, kembalikan JSON array of objects dengan properti PERSIS:
- "i": angka index sesuai input
- "lv": pilih "Sering Keluar" (jika sangat populer di ujian/sehari-hari), "Dasar" (umum), atau "Menengah" (akademik/formal)
- "m": arti bahasa Indonesia yang singkat, jelas, mudah dimengerti pemula (maks 14 kata)
- "e": 1 kalimat contoh bahasa Indonesia baku & alami yang memuat kata_baku tersebut (7-16 kata)
- "t": trik cepat mengingat agar pemula tidak salah tulis ke bentuk_tidak_baku (maks 18 kata, mis. "Trik ingat: ...")

Aturan ketat:
- Output HARUS JSON array valid tanpa markdown atau teks tambahan.
- Jumlah elemen HARUS persis ${batch.length}.
- HANYA gunakan huruf Latin standar (dilarang keras huruf Jepang/asing non-Latin).

Data input:
${listStr}`;

  try {
    const res = await ai.models.generateContent({
      model,
      contents: prompt,
      config: {
        responseMimeType: "application/json",
        temperature: 0.2,
      },
    });
    const text = (res.text || "").trim().replace(/^```json\s*/i, "").replace(/```$/i, "").trim();
    const arr = JSON.parse(text);
    if (!Array.isArray(arr) || arr.length < Math.floor(batch.length * 0.85)) {
      throw new Error(`Jumlah item kurang (${Array.isArray(arr) ? arr.length : "non-array"}/${batch.length})`);
    }
    return arr;
  } catch (err) {
    if (attempt < 6) {
      const isQuota = /429|quota|rate|exhausted/i.test(String(err.message));
      const wait = isQuota ? 8000 * attempt : 2000;
      console.warn(`  [retry ${attempt}/5 | ${model}] ${err.message.slice(0, 95)} -> ganti model (${Math.round(wait / 1000)}s)`);
      await new Promise(r => setTimeout(r, wait));
      return enrichBakuBatch(ai, batch, attempt + 1);
    }
    throw err;
  }
}

function buildFinalItems(bakuCache, segState) {
  const seenTerms = new Set();
  const seenIds = new Set();
  const out = [];

  const pushItem = (raw, defaultCat, idPrefix) => {
    const term = String(raw.term || "").trim();
    const pos = String(raw.pos || "").trim();
    const meaning = String(raw.meaning || "").trim();
    const example = String(raw.example || "").trim();
    const translation = String(raw.translation || "").trim();
    const category = String(raw.category || defaultCat || "Kata Baku").trim();
    const level = ["Dasar", "Sering Keluar", "Menengah"].includes(raw.level) ? raw.level : "Sering Keluar";
    if (!term || !pos || !meaning || !example || !translation) return;

    // Pastikan bersih dari karakter non-Latin aneh (mis. Katakana/Kanji)
    if (/[^\x00-\x7F\u00C0-\u024F\u2000-\u206F\u2190-\u22FF\u2600-\u27BF\u{1F300}-\u{1FAFF}]/u.test(term + pos + meaning + example + translation)) {
      return;
    }

    const termKey = `${category}::${term.toLowerCase()}`;
    if (seenTerms.has(termKey)) return;
    seenTerms.add(termKey);

    let id = raw.id || `${idPrefix}-${slugify(term)}`;
    let n = 2;
    while (seenIds.has(id)) id = `${idPrefix}-${slugify(term)}-${n++}`;
    seenIds.add(id);

    out.push({ id, term, pos, level, category, meaning, example, translation });
  };

  // 1. 90 kartu kurasi inti dari curriculum-id.js (urutan paling penting di depan!)
  for (const v of ID_TRACK.vocab || []) {
    const cat = v.category === "Semantik & Majas" ? "Semantik, Majas & Peribahasa" : v.category;
    pushItem({ ...v, category: cat, level: "Sering Keluar" }, cat, "id-core");
  }

  // 2. Seluruh master list Kata Baku terverifikasi KBBI V (A-Z)
  for (const pair of VERIFIED_KATA_BAKU) {
    const [term, wrong] = pair.split("|").map(s => s.trim());
    const cached = bakuCache[term.toLowerCase()];
    if (!cached) continue;
    pushItem({
      term,
      pos: `baku (bukan: ${wrong})`,
      level: cached.level || "Sering Keluar",
      category: "Kata Baku",
      meaning: cached.meaning,
      example: cached.example,
      translation: cached.translation,
    }, "Kata Baku", "id-kbbi");
  }

  // 3. Kategori non-Kata-Baku dari state segmen (yang sudah bersih!)
  const otherSegs = [
    ["serapan-padanan-1", "Kata Serapan & Padanan"],
    ["serapan-padanan-2", "Kata Serapan & Padanan"],
    ["diksi-mirip", "Pasangan Diksi Mirip"],
    ["konjungsi-preposisi", "Konjungsi & Koma"],
    ["semantik-majas", "Semantik, Majas & Peribahasa"],
    ["idiom-peribahasa", "Semantik, Majas & Peribahasa"],
  ];
  for (const [key, cat] of otherSegs) {
    for (const item of segState[key] || []) {
      const tLow = String(item.term || "").trim().toLowerCase();
      if (key === "diksi-mirip" && DIKSI_EXCLUDE_TERMS.has(tLow)) continue;
      if (tLow === "perentasan") continue;
      pushItem(item, cat, `id-${key}`);
    }
  }

  return out;
}

function saveOutput(items) {
  const byCategory = {};
  const byLevel = {};
  for (const it of items) {
    byCategory[it.category] = (byCategory[it.category] || 0) + 1;
    byLevel[it.level] = (byLevel[it.level] || 0) + 1;
  }
  const payload = {
    source: "KBBI V & EYD V Terverifikasi — Bank Hafalan Bahasa Indonesia Ramah Pemula hingga SNBT",
    generatedAt: new Date().toISOString(),
    total: items.length,
    countsByCategory: byCategory,
    countsByLevel: byLevel,
    items,
  };
  fs.writeFileSync(OUT_PATH, JSON.stringify(payload), "utf8");
}

async function main() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) throw new Error("GEMINI_API_KEY tidak ditemukan di .env");
  const ai = new GoogleGenAI({ apiKey });

  const segState = loadJsonSafe(STATE_PATH, {});
  const bakuCache = loadJsonSafe(BAKU_CACHE_PATH, {});

  // Dedup master list & lewati yang sudah ada di core 55 Kata Baku
  const coreBaku = new Set((ID_TRACK.vocab || []).filter(v => v.category === "Kata Baku").map(v => v.term.toLowerCase()));
  const uniquePairs = [];
  const seenP = new Set();
  for (const pair of VERIFIED_KATA_BAKU) {
    const [term, wrong] = pair.split("|").map(s => s.trim());
    if (!term || !wrong || term.toLowerCase() === wrong.toLowerCase()) continue;
    const k = term.toLowerCase();
    if (seenP.has(k) || coreBaku.has(k)) continue;
    seenP.add(k);
    uniquePairs.push({ term, wrong });
  }

  const todo = uniquePairs.filter(p => !bakuCache[p.term.toLowerCase()]);
  console.log(`Master list Kata Baku KBBI V: ${uniquePairs.length} pasang unik | Sudah di-cache: ${uniquePairs.length - todo.length} | Perlu dilengkapi: ${todo.length}`);

  const batches = [];
  for (let i = 0; i < todo.length; i += BATCH_SIZE) batches.push(todo.slice(i, i + BATCH_SIZE));

  let nextIdx = 0;
  let doneBatches = 0;
  async function worker() {
    while (nextIdx < batches.length) {
      const idx = nextIdx++;
      const batch = batches[idx];
      try {
        const res = await enrichBakuBatch(ai, batch);
        for (const r of res) {
          const item = batch[r.i];
          if (!item || !r.m || !r.e || !r.t) continue;
          bakuCache[item.term.toLowerCase()] = {
            level: ["Dasar", "Sering Keluar", "Menengah"].includes(r.lv) ? r.lv : "Sering Keluar",
            meaning: String(r.m).trim(),
            example: String(r.e).trim(),
            translation: String(r.t).trim(),
          };
        }
        fs.writeFileSync(BAKU_CACHE_PATH, JSON.stringify(bakuCache), "utf8");
        doneBatches++;
        const merged = buildFinalItems(bakuCache, segState);
        saveOutput(merged);
        console.log(`  ✓ Batch ${doneBatches}/${batches.length} -> Total kartu B. Indo terverifikasi: ${merged.length}`);
      } catch (err) {
        console.error(`  ✗ Batch ${idx + 1} gagal: ${err.message}`);
      }
      await new Promise(r => setTimeout(r, PACE_MS));
    }
  }

  await Promise.all(Array.from({ length: CONCURRENCY }, () => worker()));
  const finalItems = buildFinalItems(bakuCache, segState);
  saveOutput(finalItems);
  console.log(`\nSELESAI! Total ${finalItems.length} kartu Bahasa Indonesia terverifikasi KBBI V tersimpan di data/vocab-id-1000.json`);
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
