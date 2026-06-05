// ╔══════════════════════════════════════╗
// ║        📅 KİŞİSEL HATIRLATICIM       ║
// ║   Format: GG.AA SS:DD Başlık         ║
// ║   Örn: 05.06 14:30 Toplantı          ║
// ╚══════════════════════════════════════╝

const STORAGE_KEY = "hatirlatici_notlar";

// ── Kayıtlı notları yükle ──────────────
function notlariYukle() {
  const veri = Keychain.contains(STORAGE_KEY)
    ? Keychain.get(STORAGE_KEY)
    : "[]";
  try {
    return JSON.parse(veri);
  } catch {
    return [];
  }
}

// ── Notları kaydet ────────────────────
function notlariKaydet(notlar) {
  Keychain.set(STORAGE_KEY, JSON.stringify(notlar));
}

// ── Tarihi parse et ───────────────────
// Format: "05.06 14:30 Toplantı" veya "05.06.2026 14:30 Toplantı"
function parseGiris(giris) {
  giris = giris.trim();

  // Regex: GG.AA veya GG.AA.YYYY sonra SS:DD sonra başlık
  const regex = /^(\d{2})\.(\d{2})(?:\.(\d{4}))?\s+(\d{2}):(\d{2})\s+(.+)$/;
  const eslesen = giris.match(regex);

  if (!eslesen) return null;

  const gun   = parseInt(eslesen[1]);
  const ay    = parseInt(eslesen[2]) - 1; // JS ay 0-indexed
  const yil   = eslesen[3] ? parseInt(eslesen[3]) : new Date().getFullYear();
  const saat  = parseInt(eslesen[4]);
  const dakika = parseInt(eslesen[5]);
  const baslik = eslesen[6].trim();

  const tarih = new Date(yil, ay, gun, saat, dakika, 0);

  if (isNaN(tarih.getTime())) return null;

  return { tarih, baslik };
}

// ── Bildirimleri planla ───────────────
async function bildirimleriPlanla(not) {
  const { tarih, baslik, id } = not;
  const hedef = new Date(tarih);

  const planlar = [
    { etiket: "🔔 Yarın hatırlatma",    offset: -24 * 60 },  // 1 gün önce
    { etiket: "⏰ 15 dakika kaldı",      offset: -15 },        // 15 dk önce
    { etiket: "🚨 Tam zamanı!",          offset: 0 },          // tam saatinde
  ];

  let planlananSayisi = 0;

  for (const plan of planlar) {
    const bildirimZamani = new Date(hedef.getTime() + plan.offset * 60 * 1000);

    // Geçmiş zamanları atla
    if (bildirimZamani <= new Date()) continue;

    const bildirim = new Notification();
    bildirim.identifier = `${id}_${plan.offset}`;
    bildirim.title = plan.etiket;
    bildirim.body = baslik;
    bildirim.sound = "default";
    bildirim.setTriggerDate(bildirimZamani);
    await bildirim.schedule();
    planlananSayisi++;
  }

  return planlananSayisi;
}

// ── Geçmiş notları temizle ────────────
function gecmisNotlariTemizle(notlar) {
  const simdi = new Date();
  return notlar.filter(n => new Date(n.tarih) > simdi);
}

// ── Notları listele ───────────────────
function notListesiOlustur(notlar) {
  if (notlar.length === 0) return "Henüz not yok.";

  return notlar
    .sort((a, b) => new Date(a.tarih) - new Date(b.tarih))
    .map((n, i) => {
      const t = new Date(n.tarih);
      const gun    = String(t.getDate()).padStart(2, "0");
      const ay     = String(t.getMonth() + 1).padStart(2, "0");
      const saat   = String(t.getHours()).padStart(2, "0");
      const dakika = String(t.getMinutes()).padStart(2, "0");
      return `${i + 1}. ${gun}.${ay} ${saat}:${dakika} — ${n.baslik}`;
    })
    .join("\n");
}

// ════════════════════════════════════
//            ANA MENÜ
// ════════════════════════════════════
async function anaMenu() {
  let notlar = gecmisNotlariTemizle(notlariYukle());
  notlariKaydet(notlar);

  const menu = new Alert();
  menu.title = "📅 Hatırlatıcım";
  menu.message = notlar.length > 0
    ? `${notlar.length} aktif hatırlatıcı var.`
    : "Hiç hatırlatıcı yok.";

  menu.addAction("➕ Yeni Not Ekle");
  menu.addAction("📋 Notları Gör");
  menu.addAction("🗑️ Not Sil");
  menu.addDestructiveAction("❌ Kapat");

  const secim = await menu.presentAlert();

  if (secim === 0) await yeniNotEkle(notlar);
  else if (secim === 1) await notlariGoster(notlar);
  else if (secim === 2) await notSil(notlar);
}

// ── Yeni not ekle ─────────────────────
async function yeniNotEkle(notlar) {
  const girisEkrani = new Alert();
  girisEkrani.title = "➕ Yeni Hatırlatıcı";
  girisEkrani.message = "Format: GG.AA SS:DD Başlık\nÖrnek: 05.06 14:30 Toplantı";
  girisEkrani.addTextField("05.06 14:30 Toplantı");
  girisEkrani.addAction("✅ Kaydet");
  girisEkrani.addCancelAction("İptal");

  const secim = await girisEkrani.presentAlert();
  if (secim === -1) return await anaMenu(); // iptal

  const metin = girisEkrani.textFieldValue(0);
  const sonuc = parseGiris(metin);

  if (!sonuc) {
    const hata = new Alert();
    hata.title = "⚠️ Hatalı Format";
    hata.message = "Lütfen şu formatta gir:\nGG.AA SS:DD Başlık\nÖrnek: 05.06 14:30 Toplantı";
    hata.addAction("Tekrar Dene");
    await hata.presentAlert();
    return await yeniNotEkle(notlar);
  }

  if (sonuc.tarih <= new Date()) {
    const uyari = new Alert();
    uyari.title = "⚠️ Geçmiş Tarih";
    uyari.message = "Girdiğin tarih geçmişte. Lütfen gelecek bir tarih gir.";
    uyari.addAction("Tekrar Dene");
    await uyari.presentAlert();
    return await yeniNotEkle(notlar);
  }

  const yeniNot = {
    id: `not_${Date.now()}`,
    baslik: sonuc.baslik,
    tarih: sonuc.tarih.toISOString(),
  };

  notlar.push(yeniNot);
  notlariKaydet(notlar);

  const planlanan = await bildirimleriPlanla(yeniNot);

  const onay = new Alert();
  onay.title = "✅ Kaydedildi!";
  onay.message = `"${yeniNot.baslik}" için ${planlanan} bildirim planlandı.\n\n🔔 1 gün önce\n⏰ 15 dakika önce\n🚨 Tam saatinde`;
  onay.addAction("Tamam");
  await onay.presentAlert();

  await anaMenu();
}

// ── Notları göster ────────────────────
async function notlariGoster(notlar) {
  const ekran = new Alert();
  ekran.title = "📋 Aktif Hatırlatıcılar";
  ekran.message = notListesiOlustur(notlar);
  ekran.addAction("← Geri");
  await ekran.presentAlert();
  await anaMenu();
}

// ── Not sil ───────────────────────────
async function notSil(notlar) {
  if (notlar.length === 0) {
    const bos = new Alert();
    bos.title = "📭 Boş Liste";
    bos.message = "Silinecek not yok.";
    bos.addAction("Tamam");
    await bos.presentAlert();
    return await anaMenu();
  }

  const silEkrani = new Alert();
  silEkrani.title = "🗑️ Hangi Notu Silmek İstiyorsun?";
  silEkrani.message = " ";

  const sirali = [...notlar].sort((a, b) => new Date(a.tarih) - new Date(b.tarih));

  for (const not of sirali) {
    const t = new Date(not.tarih);
    const gun    = String(t.getDate()).padStart(2, "0");
    const ay     = String(t.getMonth() + 1).padStart(2, "0");
    const saat   = String(t.getHours()).padStart(2, "0");
    const dakika = String(t.getMinutes()).padStart(2, "0");
    silEkrani.addDestructiveAction(`${gun}.${ay} ${saat}:${dakika} — ${not.baslik}`);
  }

  silEkrani.addCancelAction("İptal");

  const secim = await silEkrani.presentAlert();
  if (secim === -1) return await anaMenu();

  const silinecek = sirali[secim];

  // Planlanmış bildirimleri iptal et
  const bekleyenler = await Notification.allPending();
  for (const b of bekleyenler) {
    if (b.identifier && b.identifier.startsWith(silinecek.id)) {
      b.remove();
    }
  }

  const yeniListe = notlar.filter(n => n.id !== silinecek.id);
  notlariKaydet(yeniListe);

  const onay = new Alert();
  onay.title = "🗑️ Silindi";
  onay.message = `"${silinecek.baslik}" ve tüm bildirimleri silindi.`;
  onay.addAction("Tamam");
  await onay.presentAlert();

  await anaMenu();
}

// ── Başlat ────────────────────────────
await anaMenu();
