# COURTSIDE IQ — Анхны хөх загварт нэгтгэсэн хувилбар

## Нээх
1. ZIP → Extract All.
2. COURTSIDE-IQ-REBUILT хавтсыг VS Code → File → Open Folder сонгож нээнэ.
3. index.html дээр давхар дарах эсвэл Chrome → Ctrl+O → index.html сонгоно.

Архивын өгөгдөл, зураг, лого багц дотор бий. Framework болон npm install шаардлагагүй.

## Нууц үгтэй бүртгэл ажиллуулах
Node.js 22.13+ суусан үед START_WINDOWS.bat дээр давхар дарна. Эсвэл VS Code terminal дээр:

```sh
node server.js
```

Chrome дээр http://localhost:3000 нээнэ. Бүртгүүлэх → нэр, имэйл, нууц үгээ оруулна. Нууц үг hash хэлбэрээр SQLite-д хадгалагдана. Порт эзэлсэн бол PowerShell дээр:

```powershell
$env:PORT=3001
node server.js
```

http://localhost:3001 нээнэ. Зогсоох: Ctrl+C.

## Өгөгдөл
Хэрэглэгчийн оруулсан хоёр ZIP-ийн ижил snapshot-ийг хадгалсан. 30 багийн standings, leaders болон OKC statistics feed-ээс давхардлыг арилгасан 186 тоглогчийн статистик, гэмтлийн архив, OKC–HOU тоглолтын 605 үйл явдал байна. Зураг 189, багийн лого 30.

Энэ нь одоогийн NBA feed биш. Эх файлын тоо, багийн харьяалал, улирлын метадатаг бие даан баталгаажуулаагүй. 29 багийн бүрэн team-stat feed байхгүй; тэдгээрийн бүрэлдэхүүн нь өгөгдөлд байгаа тоглогчдын хэсэгчилсэн жагсаалт. Байхгүй bio болон статистикийг зохиохгүй.

## Гол боломж
- Анхны 3D ZIP-ийн blue/cyan/violet өнгө, sidebar, card, button, нүүрний court layout.
- Монгол navigation ба тайлбар; English player/team нэр, PTS/REB/AST зэрэг товчлол.
- Багийн ялалтын туршилтын тооцоо, тайлбар, хадгалсан түүх, CSV.
- Тоглолтын явц: replay, 3D/дээрээс харах, бөмбөг/тоглогчийн дүрслэл, хурд, seek, үйл явдлын шүүлтүүр, тоглогч дагах.
- Үйл явдлаас тооцсон Box score, эхний бүртгэгдсэн гарааны тав.
- Тоглогч хайх, баг/байрлалын шүүлтүүр, профайл, standings, 1v1, 5v5.
- Fantasy, 3D Matchup Lab, архивын өдрийн таамаг, хувийн scoreboard.
- 82–0: PG/SG/SF/PF/C сонголт, 3 reroll, 82 тоглолтын симуляц, дээд амжилт, SVG үр дүнгийн зураг.
- Гэмтлийн мэдээний хайлт, сагсны сорил, локал видео плеер.
- Pro төлбөргүй туршилт: тоглогчийн нарийн projection нээх.

## Live API
Өмнөх ZIP-ийн server/nba-api.js холболтыг хадгалсан. SPORTRADAR_API_KEY серверийн орчны хувьсагчид өгч, /?data=live нээнэ. Түлхүүрийг HTML/JS болон ZIP дотор бүү хадгал. API эрх, квот байхгүй үед тодорхой алдаа гарна. Бодит API түлхүүргүй тул live өгөгдлөөр шалгаагүй. Нэмсэн 82–0 болон багийн match модуль архивын snapshot-ийг ашигладаг.

## Хязгаар
- Pro бодит төлбөр/subscription, premium API хамгаалалт холбогдоогүй. Туршилтын toggle нь browser UI юм.
- Нийт хэрэглэгчийн онлайн leaderboard, мөнгөн шагнал, өдөр тутмын бодит fantasy оноо серверт тооцохгүй.
- 82–0 нь байгаа улирлын тоглогчдоор ажиллана; түүхэн бүх арван жилийн сан ороогүй.
- Live видео дамжуулах эрх/үйлчилгээ холбогдоогүй. NBA-ийн албан ёсны холбоос болон өөрийн видео файл үзэх боломжтой.
- 3D байрлал, зам нь тайлбарлах дүрслэл; tracking хэмжилт биш.
- Prediction, projection, fantasy нь ил тод томьёотой туршилт; калибровк хийсэн прогноз биш.
- Бүрэлдэхүүн, таамаг, рекорд browser localStorage-д хэрэглэгчээр ялгаж хадгалагдана, төхөөрөмж хооронд синк хийхгүй.
- Node сервер локал ашиглалтад зориулагдсан; нийтэд гаргахад HTTPS болон production тохиргоо шаардлагатай.

## Кодын бүтэц
- css/design-tokens.css: анхны дизайны үндсэн token.
- css/original.css: анхны component ба layout дүрэм.
- css/app-bundle.css: оруулсан хоёр ZIP-ийн component дүрэм.
- css/integration.css: импортолсон component-уудыг анхны дизайнтай нийцүүлэх.
- js/extensions.js: нүүр, match prediction, 82–0, injuries, медиа, Pro.
- js/nba-platform.js: профайл, хүснэгт, харьцуулалт, projection.
- js/nba-center.js: replay, 3D, box score.
- js/iq-playground.js: Fantasy, Matchup Lab, challenge, scoreboard.
- js/data-source.js: snapshot/API горим.
- js/snapshot.js: index.html-ийг шууд нээхэд ашиглах өгөгдөл.
- data/snapshot.json: сервер болон эх архивын өгөгдөл.
- server/: framework-гүй Node.js данс болон API proxy.

## Шалгах
```sh
node tests/integration.test.cjs
node tests/auth.test.js
```

Browser дээр нүүрний дизайн, replay, 82–0 сонголт→симуляц→рекорд урсгалыг шалгасан. Сүүлийн Box score нэмэлт болон эцсийн жижиг засварын дараах browser дахин шалгалт орчны хязгаарлалтаар дуусаагүй; syntax, өгөгдөл, тооцоолол болон auth тестүүдийг ажиллуулсан.
