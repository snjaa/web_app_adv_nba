const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const path=require('node:path');
const root=path.resolve(__dirname,'..');
const snapshot=JSON.parse(fs.readFileSync(path.join(root,'data/snapshot.json'),'utf8'));
const context={window:{COURTSIDE_SNAPSHOT:snapshot,addEventListener(){}},document:{addEventListener(){},getElementById(){return {append(){}}},createTextNode(x){return x},createElement(){return {}}},localStorage:{getItem(){return null}},location:{search:''},URLSearchParams,URL,Response,Math,Map,Number,JSON,Date,console};
vm.createContext(context);
vm.runInContext(fs.readFileSync(path.join(root,'js/extensions.js'),'utf8'),context);
const extra=context.window.IQExtra;
assert.equal(extra.teams.length,30);assert.equal(extra.players.length,186);
const ts=snapshot.standings.conferences.flatMap(c=>c.divisions.flatMap(d=>d.teams));
for(const a of ts)for(const b of ts){const p=extra.predict(a,b);assert(p>=8&&p<=92);assert.equal(p+extra.predict(b,a),100);}
const roles=['PG','SG','SF','PF','C'];
const ids=roles.map(r=>extra.players.find(p=>p.primary_position===r).id);
for(let i=0;i<100;i++){const run=extra.simulate(ids);assert.equal(run.results.length,82);assert.equal(run.wins,run.results.filter(Boolean).length);assert(Number.isFinite(run.score));}
for(const p of extra.players)assert(fs.existsSync(path.join(root,`assets/players/${p.reference}.png`)),p.full_name);
for(const t of extra.teams)assert(fs.existsSync(path.join(root,`assets/teams/${t.reference}.svg`)),t.name);
vm.runInContext(fs.readFileSync(path.join(root,'js/player-careers.js'),'utf8'),context);
vm.runInContext(fs.readFileSync(path.join(root,'js/data-source.js'),'utf8'),context);
(async()=>{
  for (const player of extra.players) {
    const response = await context.window.NBAData.fetch('/api/nba?type=profile&player=' + player.id);
    assert.equal(response.status, 200);
    const {data} = await response.json();
    assert.equal(data.id, player.id);
    assert.ok(data.seasons[0].teams[0].average);
    const seasons = data.id === snapshot.profile.id
      ? data.seasons.filter(s => s.type === 'REG') : data.careerSeasons;
    assert.ok(Array.isArray(seasons), player.full_name);
    if (player.reference === '1642850') {
      assert.equal(seasons.length, 0);
      continue;
    }
    assert.ok(seasons.length > 0, player.full_name);
    assert.equal(new Set(seasons.map(s => s.year)).size, seasons.length);
    for (const season of seasons) {
      assert.ok(season.year <= 2025);
      for (const {alias, total} of season.teams) {
        assert.ok(alias && !/^(TOT|[0-9]TM)$/.test(alias));
        assert.ok(total.games_played > 0);
        for (const k of ['points', 'rebounds', 'assists']) assert.ok(Number.isInteger(total[k]));
      }
    }
    if (player.reference === '1629029') {
      assert.equal(Math.min(...seasons.map(s => s.year)), 2018);
      const trade = seasons.find(s => s.year === 2024);
      assert.deepEqual(trade.teams.map(t => [t.alias, t.total.games_played]), [['DAL', 22], ['LAL', 28]]);
    }
  }
for(const t of extra.teams){const r=await context.window.NBAData.fetch('/api/nba?type=roster&team='+t.id);assert.equal(r.status,200);}
console.log('PASS 900 team pairs, 100 seasons, 186 profiles/photos, 30 team rosters/logos');})().catch(e=>{console.error(e);process.exitCode=1;});
