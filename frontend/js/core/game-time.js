// Omitting timeZone uses the visitor's device settings, including daylight saving.
const localTipOff = new Intl.DateTimeFormat('en-US', {
  year: 'numeric',
  month: 'short',
  day: 'numeric',
  hour: 'numeric',
  minute: '2-digit',
  timeZoneName: 'short',
});

export function formatTipOff(timestamp) {
  const date = new Date(timestamp);
  return timestamp && Number.isFinite(date.getTime()) ? localTipOff.format(date) : 'Time TBD';
}

// Local calendar boundaries also cover 23- and 25-hour days during DST changes.
export function tomorrowStart(now = new Date()) {
  return new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
}

export function tomorrowGames(games, now = new Date()) {
  const start = tomorrowStart(now);
  const end = tomorrowStart(start);
  return games.filter(({ scheduled }) => {
    const time = Date.parse(scheduled);
    return time >= start && time < end;
  });
}
