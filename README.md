# bio-site

Statik, tek klasörlük kişisel bio-link sayfası. Build adımı, framework ya da bağımlılık yok: sadece `index.html`, `style.css`, `script.js` ve `config.js`. Harici kaynak olarak yalnızca Google Fonts (Anybody, Unbounded, Inter) kullanılır.

## Yerelde çalıştırma

Ses dosyasının çözülmesi ve sözlerin düzgün çalışması için dosyayı çift tıklayıp açmak yerine basit bir sunucu kullan:

```
python .claude/devserver.py 5173
```

Sonra tarayıcıda `http://localhost:5173` adresini aç. (Python'un düz `http.server`'ı da açar ama şarkıda ileri sarmayı desteklemez; `startAt` ve dalga formuna tıklama orada çalışmaz. Node kuruluysa `npx serve` da olur.)

## İçeriği değiştirme

Kişisel içeriğin hepsi **`config.js`** dosyasında. Boş bırakılan alanlar (`""`) sayfada gizlenir.

| Alan | Ne işe yarar |
|---|---|
| `name` | Ortadaki dev metalik isim |
| `pageTitle` | Sekme başlığı (boşsa `name` kullanılır) |
| `awayTitle` | Ziyaretçi başka sekmeye geçince görünen başlık (ör. `come back`); boşsa değişmez |
| `favicon` | Sekmedeki küçük resim (ör. `assets/sitekapak.jpg`) |
| `bio` | Yazılıp silinen satırlar (dizi) |
| `avatar` | Sol üstteki yuvarlak görsel. Dosya yoksa ismin baş harfi görünür |
| `location.city` / `location.timeZone` | Şehir adı ve canlı saatin saat dilimi (ör. `Europe/Berlin`) |
| `discordId` | Sağ üstteki Discord profil kartı (opsiyonel, aşağıya bak) |
| `links` | Link çubuğu. Her öğe `{ label, icon, url }` ya da `{ label, icon, copy }` |
| `intro.label` / `intro.holdMs` | Giriş ekranındaki yazı ve kara deliğin kaç ms basılı tutunca tamamlanacağı |
| `music.tracks` | Şarkı listesi. Her şarkı: `src`, `cover`, `title`, `artist`, `lyricsFile`; ilk şarkıda isteğe bağlı `startAt` (girişten sonra şarkının başlayacağı saniye) |
| `music.volume` / `music.loop` | Başlangıç sesi (0–1) ve son şarkıdan sonra başa sarma |

**Link ikonları:** `link`, `mail`, `instagram`, `github`, `discord`, `spotify`, `youtube`, `x`, `tiktok`, `steam`, `web`.
`url` verilen öğe yeni sekmede açılır; `copy` verilen öğe metni panoya kopyalar ve küçük bir bildirim gösterir.

### assets/ dosya adları

```
assets/avatar.jpg    → profil fotoğrafı (kare, ~400×400)
assets/sarki1.mp3    → 1. şarkı (girişte bu başlar)
assets/kapak1.jpg    → 1. şarkının kapağı (kare, ~600×600)
assets/sozler1.lrc   → 1. şarkının senkron sözleri
assets/sarki2.mp3    → 2. şarkı
assets/kapak2.jpg    → 2. şarkının kapağı
assets/sozler2.lrc   → 2. şarkının senkron sözleri
```

Klasördeki dosyalar yalnızca yer tutucu: kendi dosyalarını aynı adlarla koyman, sonra `config.js` içinde şarkı adı ve sanatçıyı düzeltmen yeterli. Daha fazla şarkı için `tracks` listesine yeni bir öğe ekle. Birden fazla şarkı varsa çalarda ⏮ ⏭ butonları çıkar, şarkı bitince sıradaki başlar. Farklı ad ya da biçim (`.png`, `.webp`, `.ogg` …) kullanacaksan `config.js` içindeki yolu değiştir. Herhangi bir dosya eksik olursa sayfa bozulmaz: avatar yerine baş harf görünür, kapak boş kalır, müzik yoksa çalar devre dışı görünür.

> 15 MB'tan küçük ses dosyalarında dalga formu gerçek sesten çıkarılır; daha büyük dosyalarda hafif bir sahte dalga gösterilir.

### LRC söz formatı

```
[00:12.50]Satır, 12.5. saniyede başlar
[00:16.00]<00:16.00>Kelime <00:16.60>kelime <00:17.30>zamanlama
[00:20.00]
[offset:+200]
```

- `[dk:sn.ss]metin`: satırın başlama zamanı. Kelimeler satır süresine otomatik dağıtılıp sırayla parlar.
- `<dk:sn.ss>kelime`: gelişmiş LRC ile her kelimenin zamanını tam olarak ver.
- Boş satır damgası (`[00:20.00]`) önceki satırı ekrandan kaldırır (enstrümantal arası).
- Aynı satır birden çok kez geçiyorsa: `[00:30.00][01:10.00]nakarat`.
- `[offset:+200]`: tüm sözleri milisaniye cinsinden kaydırır; pozitif değer sözleri erken gösterir.

Her şarkının sözleri ayrı bir `.lrc` metin dosyasında durur; Türkçe karakterler bozulmasın diye UTF-8 olarak kaydet. Hazır bir `.lrc` dosyan varsa adını `sozler1.lrc` / `sozler2.lrc` yapıp `assets/` içine koyman yeterli. `.lrc` dosyaları sunucu üzerinden okunur; sözleri görmek için siteyi yukarıdaki gibi sunucuyla aç.

### Discord durumu (opsiyonel)

1. [Lanyard](https://github.com/Phineas/lanyard) Discord sunucusuna katıl.
2. Discord'da Geliştirici Modu'nu aç, profiline sağ tıkla, **Kullanıcı ID'sini Kopyala**.
3. ID'yi `discordId` alanına yaz.

Sağ üstte bir profil kartı çıkar: Discord avatarın, aksesuarın (avatar dekorasyonu), varsa isim plakan, renkli isim stilin ve sunucu etiketin, özel durumun ("Durum ayarla" yazısı) ve o an ne yaptığın (oyun, Spotify'da şarkı ve ilerleme çubuğu, geçen süre). Kart canlıdır (WebSocket): Discord'da bir şey değişince anında güncellenir. Discord profilindeki "Hakkımda" yazısı dışarıya açık olmadığı için gösterilmez.

## Kullanım ipuçları

- **Giriş:** yıldızlar ekranda dolaşır ve imleçten (mobilde parmaktan) kaçar. Ekranın herhangi bir yerine basılı tut: siyah nokta büyüyüp kara deliğe dönüşür, yıldızları ve ortadaki yazıyı sarmal çizerek yutar. Bu sırada ilk şarkının başı ağır çekimde (yavaş ve kalın) sessizden yükselerek çalar. Kara delik ekranı kaplayınca müzik de iyice yavaşlayıp söner; kısa bir karanlık ve sessizlikten sonra patlamayla ana sayfa açılır ve şarkı normal hızda `startAt` saniyesinden başlar. İsim önce noktalardan oluşur, birkaç saniye sonra patlayıp gerçek yazıya döner. Erken bırakırsan kara delik küçülür, müzik susar, yıldızlar geri gelir. Klavyede Space/Enter'ı basılı tut.
- **Çalar:** dalga formuna tıkla ya da sürükle. Odaktayken ←/→ ile 5 sn sarar. ⏮ şarkının ilk 3 saniyesinden sonra basılırsa önce başa sarar.
- **Tam ekran sözler:** çalardaki ⤢ butonu. `Space` oynat/duraklat, `←`/`→` önceki/sonraki şarkı, `Esc` ya da ✕ ile kapanır. İmleçle (mobilde parmakla) parçacıkları itebilirsin.
- Sistemde **hareketi azalt** ayarı açıksa animasyonlar kapanır, sözler parçacık yerine düz yazı olarak görünür.

## Yayınlama

### GitHub Pages

1. GitHub'da yeni bir depo aç ve bu klasördeki dosyaları yükle (`index.html` deponun kökünde olmalı).
2. Depoda **Settings → Pages → Build and deployment → Source: Deploy from a branch** seç, `main` dalını ve `/ (root)` klasörünü seçip kaydet.
3. Bir iki dakika sonra site `https://kullaniciadi.github.io/depo-adi/` adresinde yayında olur.

### Vercel

1. [vercel.com](https://vercel.com) → **Add New → Project** → GitHub deposunu içe aktar.
2. Framework Preset: **Other**. Build Command ve Output Directory alanlarını boş bırak.
3. **Deploy**. Sonraki her `git push` siteyi otomatik günceller.

Alternatif: Vercel'de depo olmadan, proje klasörünü sürükleyip bırakarak da yükleyebilirsin.

> `.claude/` klasörü yalnızca yerel önizleme ayarıdır (önbelleği kapatan küçük bir geliştirme sunucusu: `python .claude/devserver.py`); yayına koymana gerek yok.
