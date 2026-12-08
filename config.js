/* =====================================================================
   config.js — Sitedeki tüm kişisel içerik burada.
   Kod bilmeden değiştirilebilir: sadece tırnak içindeki metinleri düzenle.
   Boş bırakılan ("") alanlar sayfada nazikçe gizlenir.
   ===================================================================== */
window.SITE_CONFIG = {
  // Ortadaki dev isim ve sekme başlığı
  name: "lilpuki",
  pageTitle: "lilpuki",
  awayTitle: "come back",          // başka sekmeye geçince görünen başlık ("" = değişmez)
  favicon: "assets/sitekapak.jpg", // sekmedeki küçük resim

  // Yazılıp silinen bio satırları (sırayla döner)
  bio: [
    "basit şeyleri güzel yapmayı severim",
    "gece yarısı kod, sabaha karşı müzik",
    "1881 - 193∞",
    "minik kedilere bayılırım",
    "lol soloq gold, tek takıntım",
  ],

  // En alttaki noktalı ismin altında açılan kod görünümlü mesaj balonu
  about: "18 yaşında bilişim öğrencisi :c",

  // Sol üst: gök kadranı + ziyaretçinin kendi şehri ve saati.
  // Ayar gerekmez: her ziyaretçi kendi saat dilimini görür (tarayıcıdan okunur).

  // Sağ üst: Discord profil kartı (opsiyonel). Avatar, aksesuar, özel durum
  // ve o an ne yaptığın canlı görünür.
  // Lanyard (https://github.com/Phineas/lanyard) Discord sunucusuna katıl,
  // sonra kendi Discord kullanıcı ID'ni buraya yaz. Boşsa gizlenir.
  discordId: "1223341883200110725",

  // Link çubuğu. Her öğe ya "url" (yeni sekmede açılır) ya da "copy"
  // (panoya kopyalanır) içerir. "text" çubukta ikonun yanında yazan metin
  // (boşsa label küçük harfle yazılır).
  // icon seçenekleri: link, mail, instagram, github, discord, spotify,
  //                   youtube, x, tiktok, steam, web
  links: [
    { label: "Discord", icon: "discord", copy: "lil.puki", text: "lil.puki" },
    { label: "Spotify", icon: "spotify", url: "https://open.spotify.com/user/31ox7hf5htv6gzlxzmzxevko744e?si=1a977eab67d4482e", text: "spotify" },
    { label: "Steam",   icon: "steam",   url: "https://steamcommunity.com/id/zPookiie/", text: "steam" },
  ],

  // Giriş ekranı: ekranın herhangi bir yerine basılı tutunca kara delik büyür
  intro: {
    label: "basılı tut",
    holdMs: 1800, // kara deliğin tam büyüme süresi (ms)
  },
  // Müzik çalar: birden fazla şarkı arasında ⏮ ⏭ ile geçilir.
  // Ziyaretçi girince ilk şarkı başlar; biten şarkıdan sonra sıradaki çalar.
  music: {
    volume: 0.6, // 0 – 1 arası başlangıç sesi
    loop: true,  // son şarkı bitince listeyi başa sar

    // Her şarkı için:
    //   src        → mp3 dosyası
    //   cover      → kare kapak görseli (yoksa boş kalır)
    //   title / artist
    //   lyricsFile → senkron sözler (.lrc). Yoksa ya da sözsüzse satırı sil.
    //   wordColors → "sürtük/kaltak" söylenirken renklendiği gradyan: [soldaki renk, sağdaki renk]
    //   colorWords → (isteğe bağlı) bu şarkıda ayrıca renklenecek kelime/ifadeler, ör. ["runnin' it"]
    //
    // .lrc formatı (README'de ayrıntılı):
    //   [dk:sn.ss]satır             → satır o anda başlar, kelimeler otomatik dağıtılır
    //   [dk:sn.ss]<dk:sn.ss>kelime  → kelime kelime zamanlama
    //   [offset:+200]               → tüm sözleri ms cinsinden kaydır
    //
    // switchMinutes → siteye girince çalan şarkı kaç dakikada bir sıradakine geçsin.
    //   Aynı aralıkta giren herkes aynı şarkıyı duyar (1. → 2. → 3. → 1. ...).
    switchMinutes: 2,
    tracks: [
      {
        src: "assets/sarki3.mp3",
        cover: "assets/kapak3.jpg",
        title: "RUNNIN",
        artist: "DEHA INC.",
        lyricsFile: "assets/sozler3.lrc",
        startAt: 25.9, // girişten sonra buradan başlar (beat kesilir, "Runnin' it" ~27.3'te)
        wordColors: ["#b4d97a", "#3fae6e"], // "sürtük/kaltak" söylenince: kapak gibi yeşil
        colorWords: ["runnin' it", "runnin'"], // bu şarkıda bunlar da renklenir
      },
      {
        src: "assets/sarki2.mp3",
        cover: "assets/kapak2.jpg",
        title: "(> ﹏ <\")",
        artist: "DEHA INC.",
        lyricsFile: "assets/sozler2.lrc",
        wordColors: ["#7cc4ff", "#3d6fff"], // mavi tonları
        colorWords: ["dert", "sert"],
      },
      {
        src: "assets/sarki1.mp3",
        cover: "assets/kapak1.jpg",
        title: "7PAЯADIS",
        artist: "DEHA INC.",
        lyricsFile: "assets/sozler1.lrc",
        wordColors: ["#e0cf86", "#a8975a"], // kapağın sıcak haki tonu, biraz sarıya kaçan
        colorWords: ["bebek", "bebeğim", "aşkım", "yara bere", "dalavere", "paradis"],
      },
    ],
  },
};
