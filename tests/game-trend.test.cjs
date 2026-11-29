const assert=require('node:assert/strict'),{point}=require('../js/game-trend.js');
assert.equal(point({periodSequence:1,clock:'12:00',home_points:0,away_points:0}).probability,50);
assert.equal(point({periodSequence:2,clock:'12:00'}).elapsed,720);
const early=point({periodSequence:1,clock:'12:00',home_points:10,away_points:0});
const late=point({periodSequence:4,clock:'00:30',home_points:10,away_points:0});assert(late.probability>early.probability);
assert.equal(point({periodSequence:5,clock:'5:00'}).elapsed,2880);
assert.equal(point({periodSequence:6,clock:'5:00'}).elapsed,3180);
console.log('PASS trend neutral score, clock progression, late lead, overtime');
