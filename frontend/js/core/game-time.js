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
