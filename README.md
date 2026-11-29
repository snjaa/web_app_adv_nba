# Нэвтрэлттэй хувилбар — эхлээд унших

1. ZIP-ээ задлаад `web-adv-nba` хавтсыг VS Code дээр нээнэ.
2. Terminal дээр `node server.js` ажиллуулна. `npm install` хийхгүй.
3. `http://localhost:3000` хаягаар орж зүүн цэсний «Нэвтрэх / Бүртгүүлэх»-ийг дарна.
4. «Бүртгүүлэх» дээр нэр, имэйл, 10-аас доошгүй тэмдэгттэй нууц үгээ оруулна.
5. Нэвтэрсний дараа «Миний аккаунт» хэсгээс нэр, дэмждэг баг, имэйл, нууц үгээ өөрчилж болно.

**Зочин:** Нүүр + Тоглолт нөхөж үзэх. Бусад цэс, нүүрэн дээрх тоглогчийн дэлгэрэнгүй рүү ороход нэвтрэх цонх гарна. **Нэвтэрсэн хэрэглэгч:** бүх цэс + аккаунтын удирдлага.

**Live Server дангаараа жинхэнэ login ажиллуулахгүй.** Нэвтрэлт нь backend шаарддаг. Энэ backend мөн JavaScript бөгөөд framework, нэмэлт npm dependency ашиглахгүй. NBA API түлхүүргүй үед ч snapshot горим дээр бүртгэл, нэвтрэлт ажиллана.

## Аккаунт ба хадгалалт

- SQLite өгөгдлийн сан `private/accounts.sqlite` дээр автоматаар үүснэ. Серверээ унтраагаад асаахад аккаунт, хүчинтэй session хадгалагдана. Энэ ZIP дотор хэрэглэгчийн бүртгэл байхгүй.
- Нууц үг тус бүрийн санамсаргүй salt + scrypt hash хадгална. Нууц үгийг plaintext эсвэл browser localStorage-д хадгалахгүй.
- Session нь 7 хоногийн хугацаатай HttpOnly, SameSite=Strict cookie. Сервер дээр зөвхөн token-ийн hash хадгална.
- Нууц үг/имэйл солиход одоогийн нууц үгийг шалгаж, өмнөх бүх session-ийг хүчингүй болгоно. Одоогийн төхөөрөмжид шинэ session үүсгэнэ.
- Гарах үед тухайн session хүчингүй болно. Аккаунт устгахдаа нууц үг + `УСТГАХ` баталгаажуулалт шаардана; аккаунт болон бүх session устна.
- Хувийн API нь сервер талд session шалгана. Profile/roster API нь мөн нэвтрэлт шаарддаг. NBA-ийн нүүр/replay-д ашиглагддаг нийтийн статистик, snapshot файл нь нууц хэрэглэгчийн өгөгдөл биш бөгөөд нийтэд уншигдах боломжтой.
- Буруу нэвтрэх олон оролдлогод түр хязгаар тавина. POST хүсэлтэд JSON, custom header болон Origin шалгана.
- `private/` хавтсыг GitHub-д оруулахгүй. Өгөгдлөө нөөцлөхдөө серверээ зогсоогоод уг хавтсыг хуулна. Өмнөх локал хувилбараа шинэчлэхдээ өөрийн `private/` хавтсыг устгаж болохгүй.
- Имэйл эзэмшигчийг баталгаажуулах, мартсан нууц үгийг имэйлээр сэргээх үйлчилгээ ороогүй. Имэйлийг одоогоор нэвтрэх нэр болгон ашиглана.

## Серверийн тохиргоо ба тест

`PORT`: үндсэндээ 3000. `AUTH_DATA_DIR`: DB хадгалах тусгай зам (өгөхгүй бол private/). `APP_ORIGIN`: HTTPS hosting дээр яг origin-оо тохируулбал cookie-д Secure нэмэгдэнэ. Энэ локал сервер 127.0.0.1 дээр сонсдог. Нийтийн hosting-д шууд тохируулсан deployment биш; HTTPS болон тогтвортой writable диск хэрэгтэй. Accounts.sqlite файлыг public directory-д байрлуулахгүй.

Node-ийн SQLite experimental анхааруулга зарим хувилбарт гарч болно; серверийн алдаа гэсэн үг биш.

Бүртгэл, нэвтрэлт, session, нууц үг, имэйл солих, устгах, rate limit-ийн автомат шалгалт:

```bash
node tests/auth.test.js
```

Тест нь 3149 порт болон түр өгөгдлийн сан ашиглана; таны аккаунтыг өөрчлөхгүй.

---

# COURTSIDE IQ — VS Code / Vanilla JavaScript

React, Next.js, Vite, Tailwind, Bootstrap, Express ашиглахгүй. Build алхам болон `npm install` шаардлагагүй. UI нь HTML, CSS, JavaScript; JSON файл нь хадгалсан өгөгдөл.

## 1. Файлуудаа байрлуулах

`web-adv-nba` хавтас үүсгээд доорх бүтэцтэй байрлуулна. Файлын нэр, хавтасны замыг хэвээр хадгална.

```text
web-adv-nba/
  index.html
  components.html
  README.md
  server.js
  tests/auth.test.js
  private/              # анхны асаалтаар үүснэ; Git/ZIP-д бүү оруул
  css/
    main.css
    tokens.css
    base.css
    components.css
    pages.css
  js/
    auth.js
    data-source.js
    nba-identity.js
    studio.js
    nba-center.js
    nba-platform.js
    locale-mn.js
  data/
    snapshot.json
  server/
    nba-api.js
    auth.js
```

## 2. VS Code дээр нээх

1. File → Open Folder → `web-adv-nba` хавтсаа сонгоно.
2. Node.js 22.13 буюу түүнээс шинэ хувилбар ашиглана (`node -v` гэж шалгана).
3. VS Code → Terminal → New Terminal нээгээд `node server.js` ажиллуулна. Нэвтрэлт ашиглахдаа Live Server биш энэ серверээр нээнэ.
4. `http://localhost:3000` хаягийг нээнэ.
5. `components.html` хуудсаар дахин ашиглах UI component-уудын жишээг үзнэ.

Файлыг double-click хийж `file://` байдлаар бүү ажиллуул: браузер JSON өгөгдөл уншихыг хориглож болно. HTML/CSS/JS зассаны дараа хадгалаад refresh хийнэ. Серверийн код өөрчилсөн бол Ctrl+C → дахин `node server.js`.

## 3. Хоёр өгөгдлийн горим

**Хадгалсан жишээ — үндсэн горим:** API түлхүүр шаардлагагүй. 2025–26 улирлын 30 багийн хүснэгт, OKC-ийн 22 тоглогчийн улирлын статистик, нэг дэлгэрэнгүй тоглогчийн замнал, 2025-10-21 OKC–Houston тоглолтын үйл явдал багтсан. Бусад профайлыг байгаа roster/улирлын мэдээллээр хязгаарлагдмал харуулна. Гэмтлийн мэдээлэл нь хадгалсан үеийн бүртгэл, өнөөдрийн төлөв биш. Today’s Player сонголт нь энэ хязгаарлагдмал тоглогчдын сангаас гарна. Бусад багийн статистик, өөр улирал/өдөр байхгүй бол хоосон төлөв харуулна. Зураг, лого, Google font-д интернет хэрэгтэй; зураггүй үед нэрийн эхний үсэг харагдана.

Replay-г турших: «Тоглолт нөхөж үзэх» → `2025-10-21` → тоглолтоо сонгох → Тоглуулах. Талбайд баг тус бүр таван дүрс байна. Дүрсний хөдөлгөөн нь үйл явдалд тулгуурласан тайлбарлах анимац; бодит тасралтгүй tracking биш.

**API горим:** зөвхөн `node server.js` ажиллуулсан үед дээд талын «API горим» холбоосыг дарна (`/?data=live`). Live Server нь API сервергүй тул энэ горимыг дангаар ажиллуулахгүй.

API түлхүүрээ браузерийн JS файлд, GitHub repository-д, HTML-д оруулахгүй. Өөрийн terminal session-д environment variable болгож тохируулна. Доорх placeholder-ийг өөрийн түлхүүрээр солино; командын түүхэнд хадгалагдаж болохыг анхаар.

macOS / Linux:

```bash
export SPORTRADAR_API_KEY='YOUR_KEY'
node server.js
```

Windows PowerShell:

```powershell
$env:SPORTRADAR_API_KEY='YOUR_KEY'
node server.js
```

Node.js 22.13 буюу түүнээс шинэ хувилбар ашигла. Энэ нь JavaScript ажиллуулах орчин болохоос framework биш. Сервер нь Node-ийн `http`, `fs`, `path`, `crypto`, `sqlite` болон стандарт `fetch` ашиглана. `server/nba-api.js` нь өмнөх Sportradar NBA v8 trial endpoint-ийг ашиглана. Түлхүүрийн эрх, rate limit болон feed-ийн хүртээмжээс бодит мэдээлэл хамаарна. Энэ багцад түлхүүр оруулаагүй; шинэ API эрхийг энэ удаагийн хөрвүүлэлтээр баталгаажуулаагүй.

3000 порт завгүй бол macOS/Linux дээр `PORT=3001 node server.js`; PowerShell дээр `$env:PORT='3001'` дараа нь `node server.js`.

## 4. Token → Component → Page

`css/main.css` дараах дарааллаар импортлоно:

1. `tokens.css`: өнгө, font, spacing, radius, shadow, motion. Энд зөвхөн утга тодорхойлно.
2. `base.css`: reset, body, typography, focus зэрэг суурь дүрэм.
3. `components.css`: товч, карт, form control, хүснэгт, зураг, харьцуулалтын/талбайн үндсэн элементүүд.
4. `pages.css`: sidebar, dashboard hero, дэлгэцийн layout, тусгай дүрслэл, responsive байрлал.

Жишээ token:

```css
:root {
  --color-brand: #ec4934;
  --red: var(--color-brand);
  --space-4: 16px;
  --radius-sm: 8px;
}
```

Жишээ component:

```css
.btn {
  background: var(--red);
  padding: var(--space-2) var(--space-4);
  border-radius: var(--radius-sm);
}
```

HTML дээр хэрэглэх:

```html
<button class="btn">Харьцуулах</button>
<button class="btn btn--outline">Цуцлах</button>
```

`--color-brand`-ийг өөрчилж theme-ээ солино. `palette-*` нь одоогийн 3D талбай, gradients, туслах өнгөнүүдийн token. Шинэ нийтлэг өнгө нэмэхдээ утгатай нэр өг. Component бүрт шинээр HEX өнгө бичихгүй. Хуудасны байрлалыг pages.css-д, дахин ашиглах дүрмийг components.css-д бичнэ. Component-ууд нь CSS class + DOM үүсгэх энгийн функцүүд; framework component биш.

## 5. JavaScript-ийн үүрэг

| Файл | Үүрэг |
|---|---|
| data-source.js | Snapshot/API горимын нэг интерфэйс; UI нь NBAData.fetch ашиглана |
| nba-identity.js | Тоглогчийн зураг, багийн лого, нэрийн component |
| studio.js | Цэс, hero, тайлбар толь, график харьцуулалт, үйл явдал ангилах |
| nba-center.js | Live/replay, таймлайн, 10 дүрс, тоглуулах/түр зогсоох |
| nba-platform.js | Dashboard, тоглогч/баг, 1v1, 5v5, хүснэгт, таамаг |
| locale-mn.js | UI-ийн монгол орчуулга; баг/тоглогчийн нэр хэвээр |
| server/nba-api.js | Сервер талаас API хүсэлт, validation, cache |

Script-үүдийн дарааллыг index.html дээр хэвээр хадгал. Эхлээд auth, data-source болон identity, дараа нь component болон хуудасны логик, хамгийн сүүлд орчуулга ажиллана.

## 6. Математик таамгийн одоогийн арга

`nba-platform.js` → `renderPredict()` дотор:

```text
factor = clamp(opponent_points_allowed / league_mean_points_allowed, 0.85, 1.15)
projected_points = player_average_points × factor
```

Оновчтой 2PT/3PT/FT-д мөн энэ factor ашиглана. Бусад үзүүлэлт улирлын дундаж хэвээр. Гэмтэл/бүрэлдэхүүн тооцоогүй, сургаж баталгаажуулсан ML загвар биш. Өгөгдөл дутуу бол таамаг гаргахгүй. Snapshot горимд статистиктай OKC-г өрсөлдөгчөөр сонгож функцийг туршиж болно.

## 7. Багаараа ажиллах

- Нэг хүн token/base, нөгөө нь component, бусад нь тоглогч/баг эсвэл replay логикийг хариуцаж болно.
- Өөрчлөлт бүрээ тусдаа branch дээр хийж, components.html болон үндсэн хуудсыг шалгаад нэгтгэнэ.
- Энэ багцыг одоогийн GitHub repo дотор тусдаа хавтас болгон оруулж болно. Хуучин төслөө устгах шаардлагагүй.
- API түлхүүр болон хувийн `.env` файл commit хийхгүй.

## Шалгах зүйлс

Нүүр → тоглогч хайх → 1v1 → 5v5-д тав таван тоглогч нэмэх → 30 багийн хүснэгт → Replay 2025-10-21 → тоглуулах/зогсоох. Өөр өдөрт өгөгдөлгүй төлөв харагдах нь snapshot багцын хязгаарлалт.
