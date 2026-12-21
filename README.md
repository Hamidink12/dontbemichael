# Digiens AI Ofis

İşletmeniz için kendi bilgisayarınızda çalışan yapay zekâ ofisi.

Departmanlar tek ekranda durur. Her masada bir çalışan oturur, her çalışanın bir işi, kendi klasörü ve kendi hafızası vardır. Siz Ofis Müdürü'ne ne istediğinizi yazarsınız, o işi doğru çalışana verir ve yalnızca sizin kararınızı gerektiren konuları önünüze getirir.

> Digiens AI Ofis, Vivek Kumar'ın MIT lisanslı [Don't Be Michael](https://github.com/agentvivekkumar/dontbemichael) projesinin Türkçe çatalıdır. Uygulamanın kendisi o projedir. Bu çatal arayüzü Türkçeleştirir, rolleri Türkiye'deki küçük işletmelere göre yeniden yazar ve aşağıdaki farkları ekler. Özgün belge: [README.upstream.md](./README.upstream.md).

## Bu çatalda ne farklı

- **Türkçe.** Arayüz, kurulum ve çalışanların size yazdığı her şey Türkçedir.
- **Sekiz hazır rol.** Pazarlama (Metin Yazarı, Reklam Analisti, Sosyal Medyacı), Satış Sorumlusu, Müşteri Temsilcisi, Finans Sorumlusu, Yönetici Asistanı, KPI Analisti. İstediğinizi seçersiniz.
- **Kendi rolünüz.** "İşe al" düğmesinden kendi çalışanınızı yazabilirsiniz. Bir departmanda birden çok çalışan olabilir.
- **İşletme türü adımı yok.** Kurulum doğrudan rollerden başlar.
- **Siz istemeden iş başlamaz.** Saatlik toplantı, haftalık kontrol ve hazır zamanlanmış işler kapalı gelir. İsterseniz Zamanlamalar bölümünden açarsınız.
- **Geliştiriciye veri gitmez.** Kullanım sayımı ve otomatik hata raporu kapalıdır. Uygulama kendini özgün sürüme güncellemez.

## Gerekenler

- macOS ya da Windows 11
- Bilgisayarda kurulu ve giriş yapılmış [Claude Code](https://claude.com/claude-code) (Claude aboneliği gerekir)

Her çalışan ayrı bir Claude Code oturumudur ve sizin Claude hesabınızın kullanım limitinden harcar. Ne kadar çok çalışana iş verirseniz limit o kadar hızlı dolar.

## Kurulum

Kurulum dosyaları bu deponun [Releases](https://github.com/MECoban/dontbemichael/releases) sayfasındadır.

**Mac:** `.dmg` dosyasını açın, Digiens AI Ofis'i Uygulamalar klasörüne sürükleyin. Uygulama Apple'a kayıtlı bir geliştirici imzası taşımaz. İlk açılışta macOS engellerse Sistem Ayarları, Gizlilik ve Güvenlik bölümünde "Yine de Aç" düğmesine basın.

**Windows:** `setup.exe` dosyasını çalıştırın. Dosya imzasız olduğu için SmartScreen uyarı verebilir. "Ek bilgi", sonra "Yine de çalıştır" deyin.

## İlk kullanım

1. İşletmenizin adını, sektörünü ve şehrini yazın.
2. Ekibinizi seçin. Sonradan ekleyip çıkarabilirsiniz.
3. Ofis Müdürü'nün kullanacağı modeli seçin. Günlük işler için Sonnet yeterlidir.
4. Ofis açılınca alttaki kutuya işi yazın. Örnek: "Ocak kampanyası için kısa bir duyuru metni lazım."
5. Sorular ve onay bekleyen işler sağdaki "Sizi bekleyenler" bölümüne düşer.

Çalışanın rolünü, erişimlerini, mesajlarını ve hafızasını görmek için masasına tıklayın.

## Verileriniz

Ofisin dosyaları seçtiğiniz klasörde, ayarları bu bilgisayarda durur. Dışarı gidenler şunlardır:

- Çalışanlar iş yaparken yazdıklarınız, Claude Code'un her kullanımında olduğu gibi Anthropic'e gider.
- Kurulumda adres yazarken öneri çıkması için yazdığınız metin OpenStreetMap tabanlı bir arama servisine (photon.komoot.io) gider.
- Uygulama model listesini bu depodan okur.
- Bağladığınız hizmetler (e-posta, takvim gibi) kendi sunucularıyla konuşur.

Kullanım sayımı ve otomatik hata raporu bu çatalda kapalıdır.

## Geliştirme

```
npm ci
npm run dev
```

Ayrıntılar özgün belgede: [README.upstream.md](./README.upstream.md).

## Lisans ve atıf

MIT. Telif hakkı Vivek Kumar ve Chaitanya Giri'ye aittir, bkz. [LICENSE](./LICENSE). Bu çatalın eklemeleri aynı lisansla yayınlanır.
