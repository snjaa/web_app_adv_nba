(() => {
  'use strict';
  const dict = {
    'COURTSIDE IQ · NBA DATA': 'COURTSIDE IQ · NBA МЭДЭЭЛЭЛ',
    'Official game and season feeds · reconstructed court animation':
      'Бодит статистик · үйл явдалд тулгуурласан дүрслэл',
    'NBA DATA EXPLORER': 'УЛИРЛАА СОНГОХ',
    'Statistics season': 'Статистикийн улирал',
    'Season type': 'Тэмцээний шат',
    'Regular season': 'Улирлын тоглолт',
    Preseason: 'Улирлын өмнөх',
    Playoffs: 'Плей-офф',
    'Connecting…': 'Холбогдож байна…',
    'Reload data': 'Шинэчлэх',
    '© COURTSIDE IQ · Not affiliated with the NBA': '© COURTSIDE IQ · NBA-ийн албан ёсны сайт биш',
    'Source: Sportradar NBA · Predictions and movement are estimates':
      'Эх сурвалж: Sportradar NBA · Таамаг ба хөдөлгөөн нь тооцоолол',
    'Search NBA players…': 'NBA тоглогч хайх…',
    'Data refresh information': 'Мэдээллийн шинэчлэл',
    Unconfirmed: 'Баталгаажаагүй',
    'Unknown team': 'Баг тодорхойгүй',
    'All teams': 'Бүх баг',
    'All positions': 'Бүх байрлал',
    'Season team': 'Улирлын баг',
    Position: 'Байрлал',
    Guard: 'Хамгаалагч',
    Forward: 'Довтлогч',
    Center: 'Төв',
    Player: 'Тоглогч',
    'Player profile': 'Тоглогчийн мэдээлэл',
    'Player Explorer': 'Тоглогчдын ертөнц',
    'Season statistics for players who appeared in the selected season. Profiles include current biographical data.':
      'Тоглогчоо нээ. Сонгосон улирлын дундаж болон одоогийн хувийн мэдээллийг хамтад нь хар.',
    'Search player name': 'Тоглогчийн нэрээр хайх',
    'Players will appear as team feeds load.': 'Багуудын мэдээлэл ирэх бүрд тоглогчид нэмэгдэнэ.',
    'No matching player data.': 'Хайлтад тохирох тоглогч олдсонгүй.',
    'Loading player profile…': 'Тоглогчийн мэдээллийг нээж байна…',
    'Close details': 'Мэдээллийг хаах',
    'Current injury report': 'Одоогийн гэмтлийн мэдээлэл',
    'No injury entry returned. This is not a guarantee of availability.':
      'Гэмтлийн бүртгэл ирээгүй. Энэ нь тоглох боломжтойг батлахгүй.',
    'Injury feed unavailable.': 'Гэмтлийн мэдээлэл одоогоор ирээгүй.',
    'Career by season': 'Замнал · улирал бүрээр',
    'Contracts, achievements & media': 'Гэрээ, шагнал ба медиа',
    'Salary not supplied by this profile.': 'Цалингийн мэдээлэл ирээгүй.',
    'Historical contract terms, awards, shot-zone tracking and highlight videos are not supplied by these connected feeds.':
      'Энэ өгөгдөлд өмнөх гэрээний нөхцөл, шагналын бүрэн жагсаалт, шидэлтийн бүс болон онцлох бичлэг агуулагдахгүй.',
    Season: 'Улирал',
    Teams: 'Багууд',
    Games: 'Тоглолт',
    'League Standings': 'Лигийн өрсөлдөөн',
    'All 30 teams · selected season and phase · official conference ranks when supplied.':
      'Бүх 30 баг. Хожил, хожигдол болон бүсийн байрлалаар улирлын явцыг хар.',
    'Standings unavailable or loading for this season.':
      'Энэ улирлын хүснэгтийг ачаалж байна, эсвэл мэдээлэл алга.',
    Rank: 'Байр',
    Team: 'Баг',
    W: 'Хожил',
    L: 'Хожигдол',
    PCT: 'Хожлын хувь',
    Streak: 'Дараалал',
    'WESTERN CONFERENCE': 'БАРУУН БҮС',
    'EASTERN CONFERENCE': 'ЗҮҮН БҮС',
    'Team Analytics': 'Баг бүр өөр түүхтэй.',
    'Team season averages, current rosters and recorded recent results.':
      'Довтолгоо, хамгаалалт, улирлын амжилт. Дуртай багаа нээгээд давуу талыг нь тань.',
    'View team →': 'Багийг нээх →',
    'Compare teams': 'Багуудыг харьцуулах',
    'Team A': 'А баг',
    'Team B': 'Б баг',
    'Loading current team profile…': 'Багийн мэдээллийг нээж байна…',
    Date: 'Огноо',
    Match: 'Тоглолт',
    Score: 'Оноо',
    Status: 'Төлөв',
    'No completed games returned for the selected season.':
      'Сонгосон улиралд дууссан тоглолтын бүртгэл ирээгүй.',
    'Know the game. Follow the numbers.': 'Тоглолтыг ойлго.',
    'Official NBA feeds · choose the season above · current schedules and injuries shown separately.':
      'Улирлаа сонгон үзүүлэлтээ харьцуул.',
    'League top 10': 'Лигийг тэргүүлэгчид',
    'Per-game category': 'Нэг тоглолтын дундаж',
    Points: 'Оноо',
    Rebounds: 'Самбараас авалт',
    Assists: 'Оновчтой дамжуулалт',
    Steals: 'Бөмбөг таслалт',
    Blocks: 'Хаалт',
    '3-pointers made': '3 онооны оновчтой шидэлт',
    Average: 'Дундаж',
    'No qualified leaders returned for this season/category.':
      'Энэ улирал / үзүүлэлтэд шаардлага хангасан тэргүүлэгчийн мэдээлэл ирээгүй.',
    "Today's Player": 'Өнөөдрийн нээлт',
    'No eligible players in this season.': 'Энэ улиралд шалгуур хангасан тоглогч олдсонгүй.',
    'Selecting after the league player pool finishes loading…':
      'Тоглогчдын мэдээлэл бүрэн ирсний дараа өнөөдрийн сонголт гарна…',
    'Upcoming games': 'Удахгүй талбайд',
    'Upcoming games · next 7 days': 'Ирэх 7 хоногийн тоглолтууд',
    'Latest injury report': 'Талбайн гаднах мэдээ · гэмтэл',
    Injury: 'Гэмтэл',
    'Report date': 'Мэдээлсэн огноо',
    'No active injury entries returned.': 'Идэвхтэй гэмтлийн бүртгэл ирээгүй.',
    'Loading upcoming games…': 'Тоглолтын хуваарь ачаалж байна…',
    'Tip-off · local time': 'Эхлэх цаг · Улаанбаатар',
    Away: 'Зочин',
    Home: 'Талбайн эзэн',
    'No upcoming regular-season games returned for the next seven days.':
      'Ирэх долоо хоногийн улирлын тоглолт бүртгэгдээгүй.',
    '1v1 comparison estimate': 'Хоёр тоглогч · нэг хэмжүүр',
    '5v5 comparison estimate': 'Хоёр бүрэлдэхүүний ялгаа',
    'Side A': 'А тал',
    'Side B': 'Б тал',
    '1v1 Player Comparison': 'Хэн, юугаараа давуу вэ?',
    'Compare real season statistics with a transparent, experimental matchup index.':
      'Нэг тоглолтын дундаж үзүүлэлтүүдийг шууд харьцуул. Тоо бүрийн утга, ялгааг тайлбарлана.',
    'Waiting for at least two players with season data.':
      'Харьцуулахын тулд хоёр тоглогчийн мэдээлэл хэрэгтэй. Ачаалж байна…',
    'Select two players': 'Хоёр тоглогчоо сонго',
    'Choose two different players.': 'Өөр өөр хоёр тоглогч сонгоно уу.',
    'Build your 5v5 matchup.': 'Өөрийн тавыг бүрдүүл.',
    'Choose five distinct players per side from the selected-season player pool.':
      'Тал бүрд давхцахгүй таван тоглогч сонгоод довтолгоо, хамгаалалтын ялгааг хараарай.',
    'Add a player': 'Бүрэлдэхүүнд тоглогч нэмэх',
    'Add to A': 'А талд нэмэх',
    'Add to B': 'Б талд нэмэх',
    Remove: 'Хасах',
    'Select five players on each side to compare.':
      'Харьцуулалтыг харахын тулд тал бүрд таван тоглогч сонгоно уу.',
    'Player Projections': 'Дараагийн тоглолтыг төсөөл.',
    'A transparent baseline from actual season averages, adjusted for opponent points allowed.':
      'Улирлын дундажийг өрсөлдөгчийн алддаг оноотой холбосон энгийн тооцоо. Баталгаатай үр дүн биш.',
    'Player season data is loading.': 'Тоглогчийн улирлын мэдээлэл ачаалж байна.',
    'Choose a matchup': 'Тоглогч ба өрсөлдөгч',
    Opponent: 'Өрсөлдөгч',
    'Estimated per-game output': 'Нэг тоглолтын тооцоолсон үзүүлэлт',
    'Opponent or league data is unavailable. Projection cannot be calculated.':
      'Өрсөлдөгч эсвэл лигийн мэдээлэл дутуу тул тооцоолох боломжгүй.',
    Statistic: 'Үзүүлэлт',
    'Season average': 'Улирлын дундаж',
    Estimate: 'Тооцоолол',
    'Loading NBA data…': 'NBA мэдээлэл ачаалж байна…',
    'LIVE EVENTS': 'ШУУД ТОГЛОЛТ',
    'REPLAY ROOM': 'ДАХИН ҮЗЭХ',
    'Live Game Center': 'Талбайн голд.',
    'Replay the game.': 'Тэр мөчийг дахин мэдэр.',
    'Real scores, recorded lineups and event locations. Tap a player to explore their game.':
      'Бодит оноо, бүртгэгдсэн бүрэлдэхүүн, тайлбартай үйл явдал. Тоглогч дээр дарж тухайн мөч хүртэлх үзүүлэлтийг нь хар.',
    'NBA API CONNECTED': 'NBA ӨГӨГДӨЛ',
    'Schedule date · US Eastern': 'Тоглолтын өдөр · АНУ-ын зүүн бүс',
    'Find games': 'Тоглолт хайх',
    Matchup: 'Тоглолт',
    'Choose a date': 'Өдөр сонгох',
    Refresh: 'Шинэчлэх',
    'Previous day': 'Өмнөх өдөр',
    'Choose a date to load NBA games.': 'Тоглолтын өдрөө сонгоно уу.',
    'Choose a date to load game information.': 'Тоглолтын мэдээлэл харахын тулд өдөр сонгоно уу.',
    '▶ Play': '▶ Тоглуулах',
    'Ⅱ Pause': 'Ⅱ Түр зогсоох',
    '‹ Previous': '‹ Өмнөх',
    'Next ›': 'Дараах ›',
    Speed: 'Хурд',
    'Follow latest': 'Сүүлийн үйл явдал руу',
    'Seek to game event': 'Үйл явдлыг сонгох',
    'Play-by-play': 'Мөч бүрийн бүртгэл',
    'Follow a player': 'Тоглогчийг дагаж үзэх',
    'STATS THROUGH SELECTED EVENT': 'СОНГОСОН МӨЧ ХҮРТЭЛХ ҮЗҮҮЛЭЛТ',
    'NBA Game Center': 'Тоглолтын төв',
    WAITING: 'ХҮЛЭЭЖ БАЙНА',
    '5 home · 5 away · ? = lineup not yet supplied. No player positions or actions are invented.':
      'Баг тус бүр 5 байрлалтай. ? — бүрэлдэхүүний мэдээлэл ирээгүй.',
    'Awaiting events': 'Үйл явдал хүлээж байна',
    'No recorded lineup yet': 'Бүрэлдэхүүн хараахан ирээгүй',
    'Player statistics appear when recorded events are available.':
      'Үйл явдал ирмэгц тоглогчдын үзүүлэлт харагдана.',
    'Loading NBA schedule…': 'NBA хуваарь ачаалж байна…',
    'No NBA games on this date. Choose Previous day or select another date.':
      'Энэ өдөр тоглолт алга. Өмнөх өдөр эсвэл өөр огноо сонгоно уу.',
    'No NBA games returned for this date. Choose another date.':
      'Энэ өдөр тоглолт олдсонгүй. Өөр өдөр сонгоно уу.',
    'Loading official play-by-play…': 'Тоглолтын үйл явдлуудыг ачаалж байна…',
    'No live play-by-play yet. Choose a completed game to view its replay.':
      'Шууд үйл явдал хараахан эхлээгүй. Дууссан тоглолт сонгож нөхөж үзэж болно.',
    'Waiting for recorded game events.': 'Бүртгэгдсэн үйл явдал хүлээж байна.',
    'Possession not supplied': 'Бөмбөг эзэмшлийн мэдээлэл алга',
    'Following latest': 'Сүүлийн үйл явдал',
    'Reviewing earlier event': 'Өмнөх мөчийг үзэж байна',
    'Recorded events': 'Бүртгэгдсэн үйл явдал',
    'Recorded event location': 'Бүртгэгдсэн үйл явдлын байрлал',
    'On court in displayed lineup': 'Энэ мөчийн бүрэлдэхүүнд байна',
    'Not in displayed lineup': 'Энэ мөчийн бүрэлдэхүүнд алга',
    'No player information': 'Тоглогчийн мэдээлэл алга',
    'No statistical actions recorded for this player up to this event.':
      'Энэ мөч хүртэл уг тоглогчийн статистикт орох үйлдэл бүртгэгдээгүй.',
    'Updates every 30 seconds while this page is visible. Polling is subject to feed availability and API limits.':
      'Энэ хэсэг нээлттэй үед 30 секунд тутам шинэчилнэ. API-ийн хүртээмж, хязгаараас хамаарна.',
    'Choose a historical date to retrieve a full game directly from the NBA API.':
      'Өнгөрсөн тоглолтын өдрийг сонгож NBA API-ийн бүртгэлийг үзээрэй.',
    'Source: Sportradar NBA v8.': 'Эх сурвалж: Sportradar NBA v8.',
    'The NBA connection is unavailable. Retry in a moment.':
      'NBA холболт түр боломжгүй. Түр хүлээгээд дахин оролдоно уу.',
    'NBA feed unavailable': 'NBA мэдээлэл түр боломжгүй',
    'NBA feed unavailable.': 'NBA мэдээлэл түр боломжгүй.',
    'NBA API access has not been configured.': 'NBA API холболт тохируулагдаагүй байна.',
    'NBA request limit reached. Wait a minute and retry.':
      'NBA хүсэлтийн хязгаарт хүрлээ. Нэг минут хүлээгээд дахин оролдоно уу.',
    'The key does not currently authorize this NBA feed.':
      'Энэ NBA өгөгдөлд хандах эрх одоогоор боломжгүй байна.',
    'No NBA data is available for this selection.': 'Энэ сонголтод NBA өгөгдөл алга.',
    'NBA feed is temporarily unavailable.': 'NBA өгөгдөл түр боломжгүй байна.',
    'Unable to reach the NBA feed. Please retry.':
      'NBA мэдээлэлтэй холбогдож чадсангүй. Дахин оролдоно уу.',
    scheduled: 'Товлогдсон',
    inprogress: 'Тоглож байна',
    halftime: 'Их завсарлага',
    closed: 'Дууссан',
    complete: 'Дууссан',
    postponed: 'Хойшлогдсон',
    cancelled: 'Цуцлагдсан',
    SCHEDULED: 'ТОВЛОГДСОН',
    INPROGRESS: 'ТОГЛОЖ БАЙНА',
    CLOSED: 'ДУУССАН',
    COMPLETE: 'ДУУССАН',
    HALFTIME: 'ИХ ЗАВСАРЛАГА',
    Out: 'Тоглохгүй',
    Questionable: 'Оролцох эсэх тодорхойгүй',
    Doubtful: 'Тоглох магадлал бага',
    'Day To Day': 'Өдөр бүр үнэлнэ',
    ACT: 'Идэвхтэй',
    INA: 'Идэвхгүй',
    Unavailable: 'Мэдээлэл алга',
    GP: 'Тоглолт',
    PTS: 'Оноо',
    REB: 'Самбар',
    AST: 'Дамжуулалт',
    'FG%': 'Нийт шидэлт %',
    '2PT%': '2 оноо %',
    '3PT%': '3 оноо %',
    'FT%': 'Торгууль %',
  };
  const phrases = [
    ['On court in displayed lineup', 'Энэ мөчийн бүрэлдэхүүнд байна'],
    ['Not in displayed lineup', 'Энэ мөчийн бүрэлдэхүүнд алга'],
    [
      'Choose a historical date to retrieve a full game directly from the NBA API.',
      'Өнгөрсөн тоглолтын өдрийг сонгож NBA API-ийн бүртгэлийг үзээрэй.',
    ],
    [
      'Updates every 30 seconds while this page is visible. Polling is subject to feed availability and API limits.',
      'Энэ хэсэг нээлттэй үед 30 секунд тутам шинэчилнэ. API-ийн хүртээмж, хязгаараас хамаарна.',
    ],
    ['Source: Sportradar NBA v8.', 'Эх сурвалж: Sportradar NBA v8.'],
    [
      ' · Daily selection in Ulaanbaatar time. Discovery pool: 3–15 PPG and at least 20 games; this is a statistical proxy for less prominent players.',
      ' · Улаанбаатарын өдрөөр сонгоно. 20-иос дээш тоглолт, 3–15 онооны дундажтай тоглогчдын дундаас өдөр бүр өөр сонголт.',
    ],
    ['Season averages · ', 'Улирлын дундаж · '],
    ['Last five completed games · ', 'Сүүлийн 5 тоглолт · '],
    [' matching players · ', ' тоглогч · '],
    [' team feeds loaded', ' багийн мэдээлэл ирсэн'],
    [' team feeds · ', ' баг · '],
    [' players', ' тоглогч'],
    [' unavailable', ' мэдээлэл алга'],
    [' teams returned · ', ' баг · '],
    ['Side A · ', 'А тал · '],
    ['Side B · ', 'Б тал · '],
    ['Side A', 'А тал'],
    ['Side B', 'Б тал'],
    ['Side ', 'Тал '],
    [' · Age ', ' · Нас '],
    ['Height unavailable', 'Өндөр тодорхойгүй'],
    ['Weight unavailable', 'Жин тодорхойгүй'],
    ['Draft: ', 'Драфт: '],
    ['Not supplied', 'Ирээгүй'],
    [' · Round ', ' · Тойрог '],
    [', pick ', ', сонголт '],
    [' · Rookie year ', ' · Анхны улирал '],
    ['Current roster status: ', 'Одоогийн төлөв: '],
    [' · Profile updated ', ' · Шинэчилсэн '],
    ['not supplied', 'ирээгүй'],
    ['Current roster · Venue: ', 'Одоогийн бүрэлдэхүүн · Ордон: '],
    [' · Coaches: ', ' · Дасгалжуулагч: '],
    [' · Updated ', ' · Шинэчилсэн '],
    [
      'Highest / lowest scoring seasons (at least 20 games): ',
      'Онооны хамгийн өндөр / бага улирал (20-иос дээш тоглолт): ',
    ],
    [' PPG. This measures scoring only.', ' оноо / тоглолт. Зөвхөн онооны үзүүлэлт.'],
    [' PPG', ' оноо / тоглолт'],
    ['Salary field reported by API: ', 'API-д бүртгэгдсэн цалин: '],
    [
      '. The feed does not specify its contract term here.',
      '. Гэрээний хугацаа энэ мэдээлэлд байхгүй.',
    ],
    [
      ' · Daily selection in Ulaanbaatar time. Discovery pool: 3–15 PPG and at least 20 games; this is a statistical proxy for less prominent players.',
      ' · Улаанбаатарын өдрөөр сонгоно. 20-иос дээш тоглолт, 3–15 онооны дундажтай тоглогчдын дундаас өдөр бүр өөр сонголт.',
    ],
    ['Tip-off · ', 'Эхлэх цаг · '],
    [' Ulaanbaatar', ' Улаанбаатар'],
    ['Possession after play: ', 'Үйл явдлын дараах бөмбөг эзэмшил: '],
    ['Event ', 'Үйл явдал '],
    [' recorded events · Retrieved ', ' бүртгэгдсэн үйл явдал · Шинэчилсэн '],
    [' · Auto-refresh every 30s', ' · 30 секунд тутам шинэчилнэ'],
    ['5 home · 5 away', 'Эзэн баг 5 · Зочин баг 5'],
    [' · Unconfirmed slots shown as ?; lineup not supplied', ' · ? — бүрэлдэхүүн тодорхойгүй'],
    [' · Last complete recorded lineups', ' · Сүүлд бүртгэгдсэн бүтэн бүрэлдэхүүн'],
    [' · Recorded event lineups', ' · Тухайн мөчийн бүрэлдэхүүн'],
    ['. Marker positions are estimated.', '. Дүрсүүдийн байрлал нь ойролцоо.'],
    [
      'Outlined dot = recorded event location. Player paths and ball flight are reconstructed, not measured tracking. ',
      'Тасархай хүрээтэй цэг — бүртгэгдсэн үйл явдлын байрлал. Тоглогчдын зам, бөмбөгний нисэлт нь хэмжилт биш, тайлбарлах дүрслэл. ',
    ],
    ['SPORTRADAR NBA / LIVE EVENTS', 'SPORTRADAR NBA / ШУУД ТОГЛОЛТ'],
    ['SPORTRADAR NBA / REPLAY ROOM', 'SPORTRADAR NBA / НӨХӨЖ ҮЗЭХ'],
    [' Use Find games to retry.', ' «Тоглолт хайх» товчоор дахин оролдоно уу.'],
    [' Retry with Refresh or choose another date.', ' Шинэчлэх эсвэл өөр өдөр сонгоно уу.'],
    [' Showing last successful data.', ' Хамгийн сүүлд ирсэн өгөгдлийг харуулж байна.'],
    ['. Recorded plays will appear when available.', '. Үйл явдал бүртгэгдмэгц харагдана.'],
    ['Game status: ', 'Тоглолтын төлөв: '],
    ['. Play-by-play is not available yet.', '. Үйл явдал хараахан ирээгүй.'],
    [
      'This is an exploratory estimate, not an official prediction.',
      'Энэ бол туршилтын тооцоо, албан ёсны таамаг биш.',
    ],
  ];
  function translate(text) {
    if (!text) return text;
    const trimmed = text.trim();
    if (dict[trimmed]) return text.replace(trimmed, dict[trimmed]);
    let out = text;
    for (const [a, b] of phrases) out = out.replaceAll(a, b);
    out = out
      .replace(/^Game /, 'Тоглолт: ')
      .replace(
        /\b(scheduled|inprogress|halftime|closed|complete|postponed|cancelled|CLOSED|COMPLETE|INPROGRESS|HALFTIME)\b/g,
        (x) => dict[x] || x
      );
    if (out.startsWith('Scoring multiplier:'))
      out =
        'Тооцоолол: өрсөлдөгчийн алддаг дундаж оноог лигийн дундажтай харьцуулж, 0.85–1.15-ын үржүүлэгч хэрэглэсэн. Оноо болон оновчтой шидэлтэд л тохируулга хийнэ. Бусад үзүүлэлт нь улирлын дундаж хэвээр. Гэмтэл, бүрэлдэхүүн тооцоогүй; баталгаажуулсан загвар биш.';
    out = out.replace(/^Sample: (.*?) games · /, 'Түүвэр: $1 тоглолт · ');
    return out;
  }
  function walk(root) {
    if (root.nodeType === 3) {
      if (root.parentElement?.closest('script,style,[data-source-text]')) return;
      const t = translate(root.nodeValue);
      if (t !== root.nodeValue) root.nodeValue = t;
      return;
    }
    if (root.nodeType !== 1) return;
    if (['SCRIPT', 'STYLE', 'SVG', 'PATH'].includes(root.tagName)) return;
    for (const attr of ['placeholder', 'title', 'aria-label'])
      if (root.hasAttribute(attr)) {
        const v = root.getAttribute(attr),
          t = translate(v);
        if (v !== t) root.setAttribute(attr, t);
      }
    for (const child of [...root.childNodes]) walk(child);
  }
  walk(document.body);
  new MutationObserver((ms) => {
    for (const m of ms)
      if (m.type === 'characterData') walk(m.target);
      else for (const n of m.addedNodes) walk(n);
  }).observe(document.body, { subtree: true, childList: true, characterData: true });
  window.MN = translate;
})();
