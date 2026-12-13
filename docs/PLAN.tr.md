# LastGreen · Ürün ihtiyaçları ve uygulama planı

## 1. İhtiyaçlar

Bir geliştirici uzun süren bir ajan oturumuna ara verdiğinde şu üç soruyu
yanıtlayabilmeli.

1. Hangi kayıt açılıyor ve kritik işlemleri gerçekten yapabiliyor?
2. En son değişiklik neyi bozdu, nasıl görebilirim?
3. Çalışan ürünü açıp kalan işi bir insana veya başka bir ajana nasıl aktarırım?

İlk kullanıcı npm ile kilitlenmiş, statik Vite uygulamasını yerel makinede
geliştiren kişi. Ajanın hangi marka olduğu önemli değil. Girdi, ajanın
oluşturduğu Git commit'leri. Henüz commit edilmemiş çalışma korunur ama ölçülmez.

## 2. Kabul ölçütleri

- Kurulum bir örnek yapılandırma üretir ve var olan dosyayı ezmez.
- Kullanıcının seçtiği zorunlu ve isteğe bağlı Playwright akışları sürümler
  arasında sabit kalır. Her akış yeni tarayıcı bağlamında sınanır.
- İzleyici ilk HEAD'i ve ileri yönlü değişikliklerde ara kayıtları sırayla
  işler. Tek seferlik doğrulama da mümkündür.
- Kurulum veya derleme hatası, zaman aşımı ve kırmızı test önceki başarılı
  çıktıyı etkilemez. Sıfır zorunlu kontrolle yeşil sonuç verilemez.
- Öneri yalnızca aynı proje ve ayar kapsamındaki, tüm zorunlu testleri
  geçen, doğrulanmış çıktılardan seçilir. En çok isteğe bağlı başarının
  ardından en yeni doğrulama tercih edilir. Eşleşme yoksa açıkça belirtilir.
- Panelde sürümler, test sonuçları, hata kanıtları, ekran görüntüleri ve
  kayıtlar bulunur. Çalışan çıktı Git dalı değiştirmeden açılır.
- Kullanıcı doğrulanmış sürümü dışa aktarabilir ve Markdown devir notu alır.
- Sonuçlar yerelde kalır. Çalışma ağacına checkout, reset veya otomatik
  commit uygulanmaz. Kesilen doğrulama geçerli teslim olarak gösterilmez.

## 3. Uygulama sırası

1. Ayrı bir Git deposu kur. Node CLI, yapılandırma doğrulaması ve yerel
   kayıt biçimiyle başla.
2. Her commit'i geçici bir klonda npm ci ve npm run build ile derle.
   Süre sınırı, işlem günlüğü ve hata kaydı ekle.
3. Statik çıktıyı yalnızca loopback üzerinde sun. Playwright ile davranış
   testlerini, ekran görüntülerini ve video kanıtlarını topla.
4. Sonucu bütünlük özetiyle kaydet. Öneri motorunu, izleyiciyi ve
   dışa aktarma komutlarını bağla.
5. Türkçe yerel panel, canlı güncelleme, ayrıntılar ve devir belgesi ekle.
6. Üç sürümlü Vite mağazasında önce başarılı, sonra daha iyi, son olarak
   hatalı sürüm üret. Aradaki başarılı sürümün kaldığını ve bozuk çıktı
   seçilmediğini sınayarak doğrula. Hatalı derleme ve boş durumları dene.
7. Kurulum, sınırlar, güven modeli ve GitHub hazırlığını belgele.
   Yerel commit oluştur. Uzak depo ve görünürlük kararıyla yayına geç.

## 4. Sınırlar

İlk sürümde sunucu gerektiren SSR, veritabanı yedeği, otomatik kaynak
birleştirme, çalışmakta olan ajanın belleğini kurtarma ve bulut hizmeti yok.
Klon Git dosyalarını ayırır, güvenlik sanal alanı sağlamaz. Sadece güvenilen
kod ve sahte test verileri kullanılmalı. Ürün güvencesi tanımlı akışlarla sınırlı.
