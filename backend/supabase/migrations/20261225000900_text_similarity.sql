-- SIBOOK 9: kemiripan isi buku dengan TF-IDF dan cosine similarity
-- Rumus sama dengan TfidfVectorizer bawaan scikit-learn: idf = ln((1 + n) / (1 + df)) + 1, vektor dinormalkan (L2).
-- Kata dasar diambil dengan stemmer bahasa Indonesia bawaan PostgreSQL.

alter table public.app_settings
  add column similarity_weight numeric not null default 10 check (similarity_weight >= 0), -- poin jika kemiripan = 1
  add column similarity_min numeric not null default 0.1 check (similarity_min between 0 and 1); -- batas untuk alasan "Isinya mirip"

-- Sinopsis ditulis sendiri oleh tim, bukan salinan dari sampul buku.
update public.books b set description = s.description from (values
  ('9789793062792', 'Sepuluh anak dari keluarga miskin di Belitong belajar di sekolah kampung yang hampir ditutup. Dibimbing dua guru yang tulus, mereka bersahabat, bermimpi besar, dan membuktikan bahwa kemiskinan tidak menghalangi semangat menuntut ilmu.'),
  ('9789792248616', 'Alif merantau dari Minangkabau untuk belajar di pondok pesantren di Jawa Timur. Bersama lima sahabat, ia menempa disiplin, memegang mantra bahwa siapa yang bersungguh-sungguh akan berhasil, dan bermimpi menjelajahi dunia.'),
  ('9786020324654', 'Margio, pemuda desa yang tubuhnya dihuni harimau putih warisan kakeknya, membunuh tetangganya dengan cara mengerikan. Cerita bergerak mundur menyingkap kekerasan ayah, luka ibu, dan rahasia dua keluarga di balik peristiwa itu.'),
  ('9786020651927', 'Sebuah kafe tua di Tokyo memungkinkan pengunjung kembali ke masa lalu, asalkan pulang sebelum kopinya dingin. Empat orang duduk di kursi itu untuk menemui kekasih, suami, saudara, dan anak yang ingin mereka ajak bicara sekali lagi.'),
  ('9786020644394', 'Keiko sudah belasan tahun bekerja paruh waktu di minimarket dan merasa nyaman dengan rutinitasnya. Namun keluarga dan teman terus menuntutnya menikah serta mencari pekerjaan tetap agar dianggap normal oleh masyarakat Jepang.'),
  ('9786020636191', 'Kim Ji-yeong, ibu rumah tangga di Seoul, mulai berbicara seolah menjadi perempuan lain. Kisah hidupnya sejak kecil, sekolah, bekerja, hingga menikah memperlihatkan diskriminasi yang dialami perempuan dalam keluarga dan masyarakat Korea.'),
  ('9786024246945', 'Biru Laut dan kawan-kawan mahasiswa aktivis melawan rezim Orde Baru, lalu diculik dan disiksa pada 1998. Keluarga yang ditinggalkan, terutama adiknya, terus mencari jawaban tentang mereka yang dihilangkan.'),
  ('9789799105158', 'Dimas Suryo, wartawan Indonesia, tidak bisa kembali ke tanah air setelah tragedi 1965 dan menjadi eksil politik di Paris. Puluhan tahun kemudian putrinya, Lintang, datang ke Jakarta dan menyaksikan gerakan mahasiswa Mei 1998.'),
  ('9786231340825', 'Segara Alam mengingat setiap peristiwa hidupnya dengan ingatan fotografis. Ia tumbuh pada masa Orde Baru dengan cap anak pengkhianat negara karena ayahnya dieksekusi setelah peristiwa 1965, sambil mencari sejarah yang sebenarnya.'),
  ('9789799731234', 'Minke, pemuda pribumi yang bersekolah di sekolah Belanda, jatuh cinta kepada Annelies dan belajar dari ibunya, Nyai Ontosoroh. Mereka menghadapi ketidakadilan hukum kolonial di Hindia Belanda pada akhir abad ke-19.'),
  ('9789792281415', 'Menjelang ajal, seorang juragan kretek menyebut nama Jeng Yah, perempuan yang bukan istrinya. Tiga anaknya menelusuri Jawa untuk mencarinya dan menemukan kisah cinta, persaingan pabrik kretek, serta sejarah Indonesia sejak masa penjajahan hingga 1965.'),
  ('9789792288797', 'Amba meninggalkan tunangannya demi Bhisma, dokter lulusan Jerman yang kemudian hilang setelah tragedi 1965. Puluhan tahun kemudian ia pergi ke Pulau Buru, bekas tempat pembuangan tahanan politik, untuk mencari jejak kekasihnya.'),
  ('9786020301129', 'Raib, gadis lima belas tahun yang bisa menghilang, menemukan bahwa dirinya berasal dari dunia lain. Bersama Seli dan Ali, ia berpetualang ke dunia paralel dengan teknologi canggih dan melawan penguasa yang jahat.'),
  ('9786020337647', 'Harry, anak yatim piatu yang tinggal bersama paman dan bibinya, mengetahui bahwa ia penyihir pada ulang tahun kesebelas. Di sekolah sihir Hogwarts ia menemukan sahabat, keajaiban, dan musuh yang membunuh orang tuanya.'),
  ('9789792286335', 'Bilbo Baggins, hobbit yang menyukai kenyamanan rumah, diajak penyihir Gandalf dan tiga belas kurcaci berpetualang merebut harta yang dijaga naga. Di perjalanan ia menghadapi troll, goblin, dan menemukan cincin ajaib.'),
  ('9786232422537', 'Percy Jackson mengetahui bahwa ayahnya adalah dewa Yunani. Dituduh mencuri petir milik Zeus, ia berpetualang bersama dua sahabatnya melawan monster dan makhluk mitologi untuk mencegah perang antardewa.'),
  ('9789792250756', 'Di negeri Panem, setiap distrik harus mengirim remaja untuk bertarung sampai mati dalam acara televisi. Katniss menggantikan adiknya dan berjuang bertahan hidup sambil menentang penguasa yang menindas.'),
  ('9786020661988', 'Winston Smith hidup di negara totaliter yang mengawasi setiap gerak dan pikiran warganya atas nama Bung Besar. Pekerjaannya memalsukan catatan sejarah, sampai ia berani jatuh cinta dan memberontak terhadap penguasa.'),
  ('9789792229806', 'Seorang penumpang kaya ditemukan tewas ditikam di kereta mewah yang terjebak salju. Detektif Hercule Poirot memeriksa belasan penumpang, menyusun petunjuk dan alibi, lalu mengungkap pembunuh yang tidak terduga.'),
  ('9789792235241', 'Sepuluh orang asing diundang ke sebuah pulau terpencil dan dituduh pernah menyebabkan kematian. Satu per satu mereka dibunuh mengikuti sajak anak-anak, sementara tersangka pembunuh ada di antara mereka sendiri.'),
  ('9786020635514', 'Kumpulan kasus yang dipecahkan detektif Sherlock Holmes dan diceritakan sahabatnya, Dokter Watson. Dengan pengamatan dan deduksi yang tajam, Holmes mengungkap pencurian, pemerasan, dan kejahatan ganjil di London.'),
  ('9786025297281', 'Itsumi, ketua klub sastra di sekolah khusus putri, ditemukan mati. Dalam pertemuan yang digelar dalam gelap, setiap anggota membacakan naskah yang menuduh anggota lain sebagai pembunuh dan membuka rahasia kelam.'),
  ('9786022911845', 'Pembunuhan kurator museum Louvre menyeret ahli simbol Robert Langdon ke dalam pencarian. Bersama kriptolog Sophie, ia memecahkan kode dalam karya Leonardo da Vinci dan mengejar rahasia yang disembunyikan perkumpulan kuno.'),
  ('9786020346403', 'Ale dan Anya bertemu dalam penerbangan ke Sydney, jatuh cinta, lalu menikah. Setelah kehilangan anak yang mereka nantikan, pernikahan itu retak dan keduanya berusaha menemukan jalan untuk saling memaafkan.'),
  ('9786020380711', 'Alranita dan rekan-rekannya di kantor konsultan Jakarta berlomba mengundurkan diri karena tidak tahan dengan bos mereka, Tigran. Usaha itu selalu gagal, sementara hubungan Alranita dan bosnya pelan-pelan berubah menjadi cinta.'),
  ('9786027870994', 'Milea mengenang masa pacarannya dengan Dilan, anak geng motor yang jenaka, di Bandung pada 1991. Cinta masa SMA itu diuji oleh perkelahian, rasa khawatir, dan pilihan yang membuat mereka berpisah.'),
  ('9789797809638', 'Ann, gadis pendiam yang beranjak dewasa, bertemu Geez, kakak kelas yang penuh kejutan. Kisah cinta pertama mereka diwarnai janji, jarak, kepergian ke luar negeri, dan penantian yang panjang.'),
  ('9789793604022', 'Fahri, mahasiswa Indonesia yang belajar di Al-Azhar, Kairo, berusaha hidup sesuai ajaran Islam. Beberapa perempuan jatuh cinta kepadanya, lalu pernikahan dan sebuah fitnah menguji iman serta kesabarannya.'),
  ('9780735211292', 'Perubahan besar lahir dari kebiasaan kecil yang diulang setiap hari. Buku ini menjelaskan cara membangun kebiasaan baik dan menghentikan kebiasaan buruk dengan membuatnya terlihat, menarik, mudah, dan memuaskan.'),
  ('9786024526986', 'Hidup yang baik tidak berarti selalu positif. Penulis mengajak pembaca memilih hal yang pantas dipedulikan, menerima kegagalan dan keterbatasan diri, serta bertanggung jawab atas masalah yang datang.'),
  ('9786020633213', 'Melalui percakapan seorang filsuf dan pemuda, buku ini memperkenalkan psikologi Alfred Adler. Kebahagiaan dicapai dengan melepaskan kebutuhan akan pengakuan, tidak terikat masa lalu, dan berani menjadi diri sendiri.'),
  ('9786026486356', 'Hasil penelitian psikologi tentang dua pola pikir: tetap dan berkembang. Orang yang percaya kemampuannya dapat dikembangkan lebih berani menghadapi kegagalan dan mencapai sukses dalam sekolah, pekerjaan, dan hubungan.'),
  ('9786020620930', 'Penelitian psikologi menunjukkan bahwa kegigihan dan minat jangka panjang lebih menentukan sukses daripada bakat. Buku ini menjelaskan cara menumbuhkan ketekunan melalui latihan, tujuan, dan harapan.'),
  ('9786021201800', 'Rahasia panjang umur dan bahagia warga Okinawa di Jepang: menemukan alasan untuk bangun setiap pagi. Buku ini membahas kebiasaan makan, bergerak, berteman, dan tenggelam dalam kegiatan yang dicintai.'),
  ('9781455586691', 'Kemampuan bekerja fokus tanpa gangguan makin langka sekaligus makin berharga. Buku ini memberi aturan untuk melatih konsentrasi, mengurangi media sosial, dan menyusun waktu kerja agar lebih produktif.'),
  ('9786238371044', 'Mengelola uang lebih berkaitan dengan perilaku daripada kecerdasan. Melalui kisah pendek, buku ini membahas keserakahan, keberuntungan, kesabaran menabung dan berinvestasi, serta arti cukup dalam kekayaan.'),
  ('9786020333175', 'Pelajaran keuangan dari dua sosok ayah dengan pandangan berbeda tentang uang. Pembaca diajak membedakan aset dan liabilitas, membangun bisnis, berinvestasi, dan tidak hanya bergantung pada gaji.'),
  ('9786020628837', 'Pemimpin dan perusahaan yang menginspirasi selalu memulai dari alasan mengapa mereka ada. Melalui contoh Apple dan tokoh dunia, buku ini menjelaskan cara tujuan membangun kepercayaan pelanggan dan karyawan.'),
  ('9786027228955', 'Tujuh kebiasaan yang membentuk pribadi efektif, mulai dari proaktif, menentukan tujuan, dan mendahulukan yang utama, sampai bekerja sama dengan orang lain. Prinsipnya berlaku untuk pekerjaan, kepemimpinan, dan keluarga.'),
  ('9786024125189', 'Filsafat Stoa dari Yunani dan Romawi kuno diterapkan untuk mengatasi kecemasan masa kini. Pembaca belajar membedakan hal yang bisa dan tidak bisa dikendalikan, mengelola emosi negatif, dan hidup lebih tenang.'),
  ('9786024413668', 'Sophie, gadis empat belas tahun, menerima surat misterius berisi pertanyaan tentang siapa dirinya dan asal dunia. Dari situ ia mempelajari sejarah filsafat, mulai dari Yunani kuno, Descartes, sampai Freud.'),
  ('9786025792403', 'Tan Malaka menawarkan cara berpikir berdasarkan materialisme, dialektika, dan logika sebagai pengganti pemikiran mistik. Ia menghubungkan filsafat dan sains agar bangsa Indonesia mampu berpikir kritis dan merdeka.'),
  ('9786023854165', 'Seorang psikiater menceritakan pengalamannya bertahan hidup di kamp konsentrasi Nazi. Dari penderitaan itu ia merumuskan logoterapi, pendekatan psikologi yang menempatkan pencarian makna sebagai dorongan utama manusia.'),
  ('9786024244064', 'Kumpulan bab pendek tentang kesalahan berpikir yang sering memengaruhi keputusan, seperti bias konfirmasi dan ikut-ikutan. Pembaca diajak mengenali jebakan psikologi itu agar bisa berpikir lebih jernih dan logis.'),
  ('9786024244163', 'Riwayat umat manusia sejak zaman purba, melalui revolusi kognitif, pertanian, dan sains. Buku ini menjelaskan bagaimana uang, agama, dan kerajaan membuat spesies kita menguasai bumi.'),
  ('9789791255134', 'Kisah nyata perjalanan cinta B.J. Habibie dan istrinya, Ainun, sejak masa muda, hidup di Jerman, membangun industri pesawat terbang, menjadi presiden Indonesia, sampai Ainun wafat.'),
  ('9786020636016', 'Kenangan masa kecil penulis yang dikeluarkan dari sekolah karena dianggap nakal, lalu diterima di sekolah unik dengan kelas di gerbong kereta. Kepala sekolahnya mendidik murid dengan kebebasan, pada masa Perang Dunia II di Jepang.'),
  ('9789794338407', 'Kisah nyata Malala, gadis Pakistan yang memperjuangkan hak perempuan untuk bersekolah dan ditembak Taliban saat pulang sekolah. Ia selamat dan menjadi suara dunia bagi pendidikan anak perempuan.'),
  ('9786020650357', 'Memoar Tara yang dibesarkan keluarga penganut paham bertahan hidup di pegunungan Idaho tanpa pernah bersekolah. Ia belajar sendiri, masuk universitas, meraih gelar doktor, dan harus memilih antara keluarga dan pendidikan.'),
  ('9789793062617', 'Kajian sejarah tentang Sarekat Islam Semarang pada 1917 sampai 1920. Soe Hok Gie menelusuri bagaimana pergerakan kaum buruh dan tokoh seperti Semaun mengubah organisasi itu menjadi gerakan politik kiri di Hindia Belanda.'),
  ('9789792292121', 'Penjelasan tentang alam semesta untuk pembaca awam: dentuman besar, lubang hitam, sifat ruang dan waktu, serta upaya fisika menyatukan relativitas dan mekanika kuantum dalam satu teori.'),
  ('9786026577337', 'Setelah menaklukkan kelaparan, wabah, dan perang, manusia mengejar keabadian dan kekuatan seperti dewa. Buku ini membahas masa depan umat manusia bersama kecerdasan buatan, rekayasa genetika, dan kuasa data.'),
  ('9786024815370', 'Berangkat dari foto Bumi yang tampak sebagai titik biru pucat, buku ini menjelajahi tata surya, misi pesawat antariksa ke planet-planet, dan alasan manusia perlu menjelajah ruang angkasa pada masa depan.'),
  ('9786024810436', 'Pembelaan terhadap sains dan cara berpikir kritis di tengah kepercayaan pada alien, sihir, dan ilmu semu. Buku ini memberi perangkat untuk menguji klaim dan mengenali tipuan dengan metode ilmiah.'),
  ('9786020639222', 'Perjalanan menelusuri empat belas miliar tahun evolusi kosmik, asal kehidupan, dan para ilmuwan yang membuka rahasia alam. Buku ini membayangkan masa depan manusia di antara bintang jika sains dipakai dengan bijaksana.'),
  ('9789794330852', 'Tafsir tematik Al-Quran atas berbagai persoalan umat, seperti keimanan, ibadah, takdir, keadilan, perempuan, pernikahan, kemiskinan, dan persatuan. Setiap tema dijelaskan dengan mengumpulkan ayat-ayat yang saling berkaitan.'),
  ('9789794332511', 'Ajakan untuk hidup bersama Al-Quran dalam keseharian. Penulis menguraikan pesan ayat-ayat tentang iman, ibadah, akhlak, dan hubungan dengan Allah sebagai cahaya yang menuntun hati.'),
  ('9789799873705', 'Kumpulan esai Gus Dur tentang Islam, negara, demokrasi, dan kebudayaan. Ia menolak pemaksaan tafsir tunggal dan mengajak umat menghargai perbedaan, keadilan, serta kemanusiaan dalam kehidupan berbangsa.'),
  ('9789791273664', 'Renungan tentang persaudaraan dalam Islam yang dibangun di atas iman dan takwa. Melalui kisah Nabi dan para sahabat, buku ini mengajak saling mencintai, berprasangka baik, dan menjaga lisan.'),
  ('9789792110432', 'Uraian filsafat ketuhanan yang menjawab apakah iman kepada Tuhan bisa dipertanggungjawabkan secara rasional. Penulis menanggapi ateisme Feuerbach, Marx, Nietzsche, dan Freud, lalu menunjukkan jalan akal menuju Tuhan.'),
  ('9789792117554', 'Pemetaan cara teologi Kristen memandang agama-agama lain melalui empat model: penggantian, pemenuhan, mutualitas, dan penerimaan. Buku ini menjadi dasar untuk dialog dan kerja sama antarumat beragama.')
) as s (isbn, description) where b.isbn = s.isbn;

create table private.stopwords (term text primary key);
insert into private.stopwords
select distinct lexeme from unnest(to_tsvector('indonesian', '
  ada adalah agar akan aku anda antara apa apakah atas atau awal bagaimana bagi bahwa banyak
  baru beberapa begitu belasan belum berbagai berisi bersama bisa buku cara dalam dan dapat dari dengan
  di dia diajak diri dirinya dua empat hal hanya harus hingga ia ini itu jika juga
  kamu karena ke kemudian kepada kepadanya kita kumpulan lagi lain lalu lebih lima maka makin masa
  masih melalui membahas memberi membuat mengajak menjadi menjelaskan mereka mulai namun nya oleh orang pada paling
  para pembaca penulis per pernah puluhan saat saling sambil sampai sangat satu sebagai sebelum sebuah secara
  sedang sejak selalu sementara semua sendiri seolah seorang seperti sepuluh sering serta setelah setiap siapa suatu
  sudah tanpa telah tentang terhadap tersebut terus terutama tetapi tidak tiga tujuh untuk utama yaitu yang
'));

create table private.book_similarity (
  book_id uuid not null references public.books (id) on delete cascade,
  other_id uuid not null references public.books (id) on delete cascade,
  similarity double precision not null,
  primary key (book_id, other_id)
);
revoke all on private.stopwords, private.book_similarity from public, anon, authenticated;

-- Menghitung ulang kemiripan semua buku yang punya sinopsis.
create function private.refresh_book_similarity() returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform pg_advisory_xact_lock(hashtext('book_similarity'));
  delete from private.book_similarity;
  insert into private.book_similarity
  with terms as (
    select b.id, t.lexeme as term, cardinality(t.positions) as tf
    from public.books b
    cross join lateral unnest(to_tsvector('pg_catalog.indonesian', b.title || '. ' || b.description)) t
    where b.description is not null
      and not exists (select 1 from private.stopwords s where s.term = t.lexeme)
  ),
  idf as (
    select term, ln((1 + (select count(distinct id) from terms))::float8 / (1 + count(*))) + 1 as idf
    from terms group by term
  ),
  weights as (select t.id, t.term, t.tf * i.idf as w from terms t join idf i using (term)),
  vectors as (select id, term, w / sqrt(sum(w * w) over (partition by id)) as w from weights)
  select a.id, b.id, sum(a.w * b.w) from vectors a join vectors b on b.term = a.term and b.id <> a.id
  group by a.id, b.id;
end $$;
select private.refresh_book_similarity();

create function private.on_book_text_changed() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform private.refresh_book_similarity();
  return null;
end $$;
create trigger books_similarity_insert after insert on public.books
  for each row when (new.description is not null) execute function private.on_book_text_changed();
create trigger books_similarity_update after update of title, description on public.books
  for each row when (new.title <> old.title or new.description is distinct from old.description)
  execute function private.on_book_text_changed();

-- Poin minat dari satu buku di rak.
create function private.interest_points(p_status public.book_status, p_rating int) returns int
language sql immutable set search_path = '' as $$
  select case
    when p_rating >= 4 then 5
    when p_rating <= 2 then -3
    when p_status = 'completed' then 3
    when p_status = 'ongoing' then 2
    else 1
  end
$$;

-- Kemiripan setiap buku dengan profil bacaan pengguna. Profil = jumlah vektor buku di rak dikali
-- poinnya (rating rendah bernilai minus), lalu dibandingkan dengan cosine similarity.
create function private.profile_similarity(p_user uuid)
returns table (book_id uuid, similarity double precision, closest_title text, closest_similarity double precision)
language sql stable security definer set search_path = '' as $$
  with shelf as (
    select b.id, b.title, private.interest_points(ub.status, ub.rating) as points
    from public.user_books ub join public.books b on b.id = ub.book_id
    where ub.user_id = p_user and b.description is not null
  ),
  norm as (
    select sqrt(greatest(sum(x.points * y.points * case when x.id = y.id then 1 else coalesce(s.similarity, 0) end), 0)) as value
    from shelf x cross join shelf y
    left join private.book_similarity s on s.book_id = x.id and s.other_id = y.id
  )
  select s.other_id, sum(shelf.points * s.similarity) / norm.value,
    (array_agg(shelf.title order by s.similarity desc) filter (where shelf.points > 0))[1],
    max(s.similarity) filter (where shelf.points > 0)
  from shelf join private.book_similarity s on s.book_id = shelf.id cross join norm
  where norm.value > 1e-9
  group by s.other_id, norm.value
$$;

-- Rekomendasi buku yang belum ada di rak pengguna, beserta alasannya.
drop function public.get_book_recommendations(int);
create function public.get_book_recommendations(p_limit int default 3)
returns table (book_id uuid, title text, author text, cover_url text, total_pages int, category text, score numeric, reason text)
language sql stable security definer set search_path = '' as $$
  with me as (
    select p.id, p.favorite_categories, least(greatest(coalesce(p_limit, 3), 1), 12) as n
    from public.profiles p where p.id = private.require_user()
  ),
  shelf as (
    select b.title, lower(trim(b.author)) as author, b.category, ub.status, ub.rating, ub.created_at,
      coalesce(ub.total_pages, b.total_pages) as pages,
      private.interest_points(ub.status, ub.rating) as points
    from public.user_books ub join public.books b on b.id = ub.book_id
    where ub.user_id = (select me.id from me)
  ),
  interest as (
    select x.category, sum(x.points)::int as points
    from (
      select shelf.category, shelf.points from shelf
      union all
      select unnest(me.favorite_categories), 3 from me
    ) x where x.category <> 'Lainnya' group by x.category
  ),
  comfortable as (
    select coalesce(avg(pages) filter (where status = 'completed') * 1.5, 300) as pages from shelf
  ),
  scored as (
    select b.*, same_author.title as author_of, ps.closest_title, ps.closest_similarity, coalesce(i.points, 0)
        + case when same_author.title is null then 0 else 3 end
        + case when b.total_pages <= comfortable.pages then 1 else 0 end
        + round((c.similarity_weight * coalesce(ps.similarity, 0))::numeric, 1) as total,
      md5(current_date::text || me.id::text || b.id::text) as shuffle -- urutan skor seri berganti tiap hari
    from public.books b cross join me cross join comfortable cross join public.app_settings c
    left join private.profile_similarity((select me.id from me)) ps on ps.book_id = b.id
    left join interest i on i.category = b.category
    left join lateral (
      select s.title from shelf s
      where s.author = lower(trim(b.author)) and s.status <> 'want_to_read' and coalesce(s.rating, 3) >= 3
      order by s.points desc, s.created_at desc limit 1
    ) same_author on true
    where coalesce(i.points, 0) >= 0 -- kategori yang tidak disukai dilewati
      and not exists (select 1 from public.user_books ub where ub.user_id = me.id and ub.book_id = b.id)
      -- Buku tambahan pengguna baru muncul setelah ada di rak 3 pengguna.
      and (b.is_curated or (select count(*) from public.user_books ub where ub.book_id = b.id) >= 3)
  ),
  ranked as (
    select scored.*, row_number() over (partition by scored.category order by scored.total desc, scored.shuffle) as category_rank
    from scored
  )
  select r.id, r.title, r.author, r.cover_url, r.total_pages, r.category, r.total,
    case
      when r.author_of is not null then 'Dari penulis ' || r.author_of
      when r.closest_similarity >= (select similarity_min from public.app_settings) then 'Isinya mirip dengan ' || r.closest_title
      when liked.points >= 5 then 'Karena kamu menyukai ' || liked.title
      when liked.points = 3 then 'Karena kamu selesai membaca ' || liked.title
      when liked.points = 2 then 'Karena kamu sedang membaca ' || liked.title
      when r.category = any (me.favorite_categories) then 'Kategori favoritmu: ' || r.category
      when liked.points = 1 then 'Mirip dengan ' || liked.title || ' di daftar bacaanmu'
      when not exists (select 1 from interest) then 'Cocok untuk mulai membaca'
      else 'Coba kategori lain: ' || r.category
    end
  from ranked r cross join me
  left join lateral (
    select s.title, s.points from shelf s
    where s.category = r.category and s.category <> 'Lainnya' and s.points > 0
    order by s.points desc, s.created_at desc limit 1
  ) liked on true
  where r.category_rank <= ceil(me.n * 2 / 3.0) -- untuk 3 buku: maksimal 2 per kategori
  order by r.total desc, r.shuffle
  limit (select me.n from me)
$$;

revoke execute on function private.refresh_book_similarity(), private.on_book_text_changed(), private.profile_similarity(uuid),
  private.interest_points(public.book_status, int) from public, anon, authenticated;
revoke execute on function public.get_book_recommendations(int) from public, anon;
grant execute on function public.get_book_recommendations(int) to authenticated;
