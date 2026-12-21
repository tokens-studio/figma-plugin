const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'} ago`;

export function timeAgo(at: number, now = Date.now()) {
  const minutes = Math.round((now - at) / 60000);
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return plural(hours, 'hour');
  const days = Math.round(hours / 24);
  if (days === 1) return 'yesterday';
  return days < 14 ? plural(days, 'day') : plural(Math.round(days / 7), 'week');
}
