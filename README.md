# Courtside IQ

NBA статистик, таамаг, replay. Frontend нь HTML, CSS, JavaScript.

## Mac дээр ажиллуулах

Төслийн үндсэн хавтсыг VS Code-оор нээж, Node.js 22.16+ ашиглана.

```sh
npm install
npm run db:local
npm run images:local
npm run dev
```

Терминалд гарсан хаягаар сайтаа нээ. Анхны хаяг нь `http://localhost:8787`. D1, R2, KV-ийн локал өгөгдөл `.wrangler/` дотор хадгалагдана. Дээрх командууд Cloudflare дээрх өгөгдлийг өөрчлөхгүй.

| Binding | Хийх ажил |
|---|---|
| `DB` | D1-д хэрэглэгч, профайл, сесс, дуртай тоглогч, баг, theme болон NBA архив хадгална. |
| `IMAGES` | Төслийн `frontend/assets/` доторх зургуудыг R2 руу хуулна. Worker ижил `/assets/...` замаар дамжуулна. |
| `NBA_CACHE` | Дундын NBA хариултыг KV-д кэшлэнэ. Архив 24 цаг, багийн улирлын статистик 48 цаг, standings болон leaders 6 цаг хадгалагдана. Node сервер улирлын кэшээ data хавтсанд SQLite-д хадгална. |

Архив нь 2025–26 улирлын 30 баг, standings, Top 10, нэг дэлгэрэнгүй багийн статистик, эрэмбийн өгөгдлөөс гаргасан бусад багийн хэсэгчилсэн тоглогчдын статистик, нэг бүтэн replay агуулна. Тоглогчдын архив нь бүрэн бүрэлдэхүүний сан биш. Бодит цагийн хуваарь, live болон архивт байхгүй профайлуудад Sportradar API key хэрэгтэй. Локалд `.dev.vars.example`-ийг `.dev.vars` болгон хуулаад түлхүүрээ оруул. Хэрэв түлхүүр байхгүй бол сайт архивын улирлаар нээгдэнэ.

## Cloudflare дээр байрлуулах

Эхний удаа Cloudflare-д нэвтэрнэ. Хэрэв нэртэй ижил нөөц аль хэдийн байгаа бол тухайн нөөцийн ID эсвэл bucket нэрийг `wrangler.json`-д оруулж тухайн үүсгэх командыг алгас.

```sh
npx wrangler login
npx wrangler d1 create web-adv-nba-db
npx wrangler r2 bucket create web-adv-nba-images
npx wrangler kv namespace create web-adv-nba-cache
```

`wrangler.json` дотор D1-ийн ID-г `d1_databases[0].database_id` дээр, KV-ийн ID-г `kv_namespaces[0].id` дээр бич. R2-д өөрийн bucket-ийн нэрийг `r2_buckets[0].bucket_name` дээр тавина. R2 идэвхжүүлэх асуулт гарвал Cloudflare Dashboard-аас account-ийн R2 тохиргоог шалга. Эдгээр нөөц нэг Cloudflare account-д байх ёстой.

```sh
npm run db:remote
npm run images:remote
npm run deploy
```

Live өгөгдөл ашиглах бол Worker байрласны дараа түлхүүрээ secret болгон хадгал.

```sh
npx wrangler secret put SPORTRADAR_API_KEY
```

Cloudflare дээр гарсан URL-аар Home, Sign up, Account, Preferences болон Replay нээ. Replay архивын тоглолтыг `2025-10-21` өдрөөр сонго. Network tab-д `/assets/anthony-edwards.png` нь PNG буцаана. Архивын жишээ хүсэлт `/api/nba?type=leaders&season=2025&stage=REG` дээр `X-NBA-Cache` анх `D1`, кэш бэлэн болмогц `KV` болно. Хуучин локал JSON хэрэглэгчийн бүртгэлүүдийг Cloudflare руу автоматаар хуулдаггүй.

## Өгөгдөл ба хэрэглээг шалгах

- D1-ийн `nba_archive` хүснэгт нийлмэл түлхүүрээр зөвхөн сонгосон feed-ийн хэсгүүдийг олно. Архив шахсан хэлбэртэй. Шинээр байрлуулсны дараа D1 дээр **Metrics → Row Metrics**-ийг хар.
- Profile болон preferences зөвхөн утга өөрчлөгдсөн үед D1-д бичигдэнэ. Хугацаа дууссан сессүүдийг өдөр бүр цэвэрлэнэ. Хэрэглэгчийн мэдээлэл, сесс KV-д хадгалагдахгүй.
- R2-д төслийн дотор байсан Anthony Edwards-ийн оригинал PNG орно. NBA CDN-ээс шууд авдаг тоглогчдын headshot болон багийн лого одоогийн URL-аа ашиглана.
- Live polling богино хугацааны Worker memory кэш ашигладаг. Дууссан replay болон улирлын мэдээллийг KV кэшлэнэ.
- `npm run test:worker` нь SQLite дээр schema, архив, auth, preferences, зураг болон KV кэшийн замыг шалгана. `npm run deploy -- --dry-run` нь Wrangler build болон bindings-ийг шалгана. Free plan ашиглавал бодит deploy дээр Sign up/Login-ийн CPU хэрэглээг мөн шалга.

Хуучин Node.js горимыг `npm run start:node` командаар ажиллуулж болно. Энэ горим тусдаа локал JSON storage болон `.env` ашиглана.

## Project organization

- `frontend/js/core/`: rendering runtime, state, account policy, router.
- `frontend/js/components/`: reusable UI components.
- `frontend/js/services/`: generic HTTP client and NBA client.
- `frontend/pages/`: page engines; analytics helpers extracted into `data-explorer/statistics.js`.
- `frontend/shell/`: navigation and shared NBA identities.
- `backend/`: routes, service/storage modules, configuration, validators, middleware, tests.
- `frontend/components.html`: component examples.

The bootstrap now imports page engines as ES modules. Some imperative rendering and compatibility globals remain. The inactive legacy folder was removed from this distribution; it is still available in the original ZIP. Main navigation and hero are English; some existing labels remain Mongolian. The old automatic Mongolian DOM translator is not loaded.

## Formatting and checks

```sh
npm install --save-dev prettier
npm run format
npm run format:check
npm test
```

Prettier configuration is included; the formatter itself was not available in the editing environment, so whole-project formatting has not been applied. Tests use temporary local account storage. They do not require an NBA key.

## Replay and projections

Tactical, Cinematic and Analytics replay modes retain the original event-based reconstruction. Continuous player and ball coordinates are not supplied by the current feed. Recorded events and estimated motion must remain distinguished. Predictions are transparent statistical estimates, not trained or validated ML models. Actual tracking data, historical training data and validation are required to improve these features honestly.

See `CHANGELOG.md` for changes and verification limits.

### SMS and email code sign-in

Apply the signup identity migration with `npm run db:local` for local Wrangler or `npm run db:remote` for the deployed Worker. The standalone Node server stores new usernames and phone numbers in its existing users file.

Configure a dedicated [Twilio Verify service](https://www.twilio.com/docs/verify) for this application. Enable SMS for the destination countries and connect a [SendGrid email integration](https://www.twilio.com/docs/verify/email) to that service. Set `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN` and `TWILIO_VERIFY_SERVICE_SID` in the Node server’s `.env`, in `.dev.vars` for local Wrangler, or with `npx wrangler secret put <NAME>` for production. Existing accounts can use email recovery. SMS uses the mobile number saved during signup.
