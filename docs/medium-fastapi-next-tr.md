# Fast Api Next: Modern Node.js API’leri için hızlı ve esnek bir çatı

API geliştirirken tekrar eden altyapı işleri (oturum, JWT, doğrulama, belgeleme, gerçek zamanlı iletişim, ölçeklenebilirlik) çoğu projede aynı kalıpları taşır ve zaman alır. Fast Api Next; Express + TypeScript üzerinde bu kalıpları bir arada, tutarlı ve pratik şekilde sunan bir çatı olarak konumlanır. Oturum yönetimi, kimlik doğrulama (JWT), OpenAPI/Swagger, WebSocket, eklenti/middleware ve workflow bileşenleri, üretime hazır bir API için bir araya gelir.

> Not: Bu yazıda bahsi geçen “Fast Api Next”, Python ekosistemindeki “FastAPI” ile ilişkili değildir; Node.js/TypeScript dünyasına ait bağımsız bir kütüphanedir.

---

## Neden Fast Api Next?

- Hızlı kurulum: Dosya tabanlı yönlendirme taraması ve otomatik OpenAPI/Swagger ile dakikalar içinde çalışır bir iskelet.
- Güvenlik ve oturum: InMemory/Redis/dosya tabanlı oturum, access + refresh token akışı, anonim rota desteği.
- Doğrulama ve tür güvenliği: Yup tabanlı doğrulama; aynı şemadan OpenAPI ve istemci tipleri üretimi.
- Gerçek zamanlı iletişim: WebSocket ve Redis adapter ile oda tabanlı mesajlaşma ve yatay ölçekleme.
- Eklenti ve middleware: Knex eklentisi, DB middleware auto‑load ve sağlık (health) kontrolleri.
- Workflow ve Entity: Deklaratif iş akışları ve OData‑benzeri sorgu yeteneklerine sahip Entity katmanı (beta).

---

## Mimari Genel Bakış

- `NextApplication`: Express örneği, yönlendirme, profiler/health, JWT, WebSocket, OpenAPI/Swagger ve kayıt (registry) yönetimini bir arada tutar.
- `NextOptions`: CORS, body parser, güvenlik (JWT), OpenAPI/Swagger, router dizinleri, gerçek zamanlı konfigürasyon gibi davranışları tanımlar.
- Registry & Plugins: Örneğin Knex DB eklentisi, context’e enjekte edilerek middleware ve health kancaları ile merkezi yönetim sağlar.
- Route Builder: Dosya tabanlı tarama + manuel kayıt; before/after validation/execution sırasıyla okunabilir bir akış sağlar.
- OpenAPI/Swagger: Belge JSON’ı ve Swagger UI otomatik sunulur; tema ve gelişmiş seçeneklerle özelleştirilebilir.

---

## Diğerlerinden farkları

- Express’e kıyasla: Oturum, JWT, doğrulama, OpenAPI, WebSocket gibi temel ihtiyaçlar paket halinde gelir; tekrar eden kurulumları azaltır.
- NestJS’e kıyasla: Daha hafif ve pratik bir yaklaşım sunar. İstenirse plugin ve workflow katmanlarıyla kurumsal gereksinimler karşılanabilir.
- Klasik REST iskeletlerine kıyasla: Dosya tabanlı yönlendirme, otomatik tip/şema üretimi, DB middleware auto‑load ve oda tabanlı WebSocket desteği birlikte gelir.

---

## Hızlı başlangıç (örnek)

```ts
import {
  NextApplication, NextOptions,
  NextKnexPlugin,
  NextJwtOptions,
  NextBasicAuthenticationMethod,
} from 'fastapi-next';

// 1) Uygulama seçenekleri
const opts = new NextOptions();
opts.port = 5000;
opts.routerDirs = ['./src/routes'];
opts.debug = true;
opts.openApi.enabled = true;
opts.swagger.enabled = true;

// 2) Uygulama
const app = new NextApplication(opts);

// 3) DB eklentisi (Knex)
const knexConfig = { client: 'pg', connection: process.env.DATABASE_URL };
app.registry.register(new NextKnexPlugin(knexConfig, 'db'));

// 4) Oturum ve JWT
await app.registerInMemorySession();
app.registerJWT(new NextJwtOptions());

// 5) Basit kimlik doğrulama
app.options.addAuthMethod(new NextBasicAuthenticationMethod(async (ctx, u, p) => {
  // Kullanıcıyı doğrulayın ve kullanıcı nesnesini döndürün
  if (u === 'admin' && p === '123') return { Id: 1, name: 'Admin', roles: [{ Id: 1, Name: 'admin', permissions: ['/*'] }] } as any;
  return null as any;
}));

// 6) Başlat
await app.init();
await app.start();
```

Ek olarak: `/openapi.json` ve `/swagger` hazır gelir. `/fastapi/client` ile minimal istemci JS’i, `/fastapi/types` ile tip tanımlarına erişebilirsiniz.

---

## Güvenlik: Oturum + JWT + Yetkilendirme

- Oturum: InMemory, Redis veya dosya tabanlı; `sessionid` header/cookie ile takip; TTL ve touch desteği.
- JWT: Access + refresh token, `anonymousPaths` ile istisnalar, payload doğrulama kancası; yenileme akışı dâhil.
- Yetkilendirme: Yol tabanlı izin eşleşmesi (wildcard, dinamik parametreler, regex); rol/ekip modeli ve kayıt bazlı kontroller.

---

## Doğrulama ve tip üretimi

- Yup şemaları ile doğrulama: Route’ların `validate` alanıyla tutarlı hata yönetimi.
- Tek şemadan çoklu çıktı: OpenAPI şemaları ve istemci tarafı TypeScript tipleri aynı kaynaktan üretilir.
- Minimal istemci: `/fastapi/client` fetch tabanlı bir istemci sağlar; localStorage ile `sessionid` gibi başlıklar otomatik taşınır.

---

## Gerçek zamanlı iletişim

- WebSocket: Oda (room) katıl/ayrıl/list işlemleri ve JSON tabanlı mesajlaşma.
- Redis adapter: Çok sunuculu dağıtımlarda oda üyeliği ve yayınların tutarlı yönetimi; yatay ölçek için uygundur.

---

## Veritabanı ve middleware

- Knex plugin: Veritabanı istemcisini context’e enjekte eder, health check sağlar.
- DB middleware auto‑load: Belirlediğiniz dizindeki dosyaları otomatik yükler; `before/after` kancalarıyla select/insert/update/delete akışlarını zenginleştirir.

```ts
// örnek ayar
const app = new NextApplication({
  nextOptions: opts,
  middleware: { db: { enabled: true, pluginName: 'db', dirs: ['src/db-middlewares'] } }
});
```

---

## Workflow ve Entity (beta)

- Workflow: “validate → authorize → retrieve → …” gibi adımları deklaratif tanımlayın ve rotalara bağlayın.
- Dinamik yükleme: Akışları veritabanından dinamik olarak okuyup çalıştırma olanağı.
- Entity: Kodla tanımlanan varlık ve view katmanı; `$select, $filter, $orderby, $top, $skip, $search` gibi OData‑benzeri parametreleri destekler.

---

## Öne çıkan kullanım senaryoları

- Mikroservis ve API Gateway: JWT, health, OpenAPI/Swagger ve kancalı middleware yapısıyla bakım kolaylığı.
- BFF (Backend for Frontend): `/fastapi/client` + tip üretimi ile SPA’ler hızlı ve uyumlu şekilde bağlanır.
- İş akışı yoğun projeler: Workflow/Entity ile tekrar eden CRUD ve orkestrasyon süreçleri sadeleşir.

---

## Uygun olmayabilecek durumlar

- Aşırı törenel/dekoratör ağırlıklı bir mimari ve derin DI altyapısı arıyorsanız NestJS gibi çerçeveler daha uygun olabilir.
- Tüm bileşenleri tek tek el ile seçmek ve kurmak istiyorsanız doğrudan Express + seçmece kütüphanelerle ilerlemek daha esnek olabilir.

---

## Sonuç

Fast Api Next, gerçek dünyadaki API ihtiyaçlarını pratik ve düzenli bir paketle bir araya getirir: oturum + JWT, doğrulama, OpenAPI/Swagger, WebSocket ve ölçeklenebilirlik katmanları uyumlu şekilde çalışır. Hızlıca değer üretmek isteyen ekipler için, gereksiz karmaşıklık eklemeden sağlam bir başlangıç noktası sunar.

- Kaynak kod: https://github.com/kocyigitkim/fastapi-next
- Başlangıç şablonu: https://github.com/kocyigitkim/fastapi-next-start

---

## İpuçları

- Üretimde JWT `secret` değerini mutlaka değiştirin; refresh token ve anonim yolları titizlikle yönetin.
- Redis session + Redis socket adapter ile hem oturum hem gerçek zaman katmanını yatayda ölçekleyin.
- DB middleware ile çoklu kiracı (multi‑tenant) ve soft‑delete gibi kuralları merkezileştirerek tekrarları azaltın.
- Yup şemalarını tek kaynak (`validate`) olarak kullanarak OpenAPI ve istemci tip üretimini otomatiğe bağlayın.

