export const weekDays = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
export interface ServiceSchedule {
  morning: { enabled: boolean; start: string; end: string };
  evening: { enabled: boolean; start: string; end: string };
  closedDays: string[];
  holidays: string[];
}
export function readServiceSchedule(content: Record<string, string>): ServiceSchedule {
  const empty: ServiceSchedule = { morning: { enabled: false, start: '', end: '' }, evening: { enabled: false, start: '', end: '' }, closedDays: [], holidays: [] };
  try {
    const value = JSON.parse(content.service_schedule || 'null');
    if (!value) return empty;
    for (const key of ['morning', 'evening'] as const) {
      if (value[key]) empty[key] = { enabled: value[key].enabled === true, start: String(value[key].start || ''), end: String(value[key].end || '') };
    }
    empty.closedDays = Array.isArray(value.closedDays) ? value.closedDays.filter((day: string) => weekDays.includes(day)) : [];
    empty.holidays = Array.isArray(value.holidays) ? value.holidays.filter((date: unknown) => typeof date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(date)) : [];
    return empty;
  } catch { return empty; }
}
export function formatServiceSchedule(schedule: ServiceSchedule): string {
  const time = (value: string) => {
    const [hours, minutes] = value.split(':').map(Number);
    return `${hours % 12 || 12}:${String(minutes).padStart(2, '0')} ${hours >= 12 ? 'PM' : 'AM'}`;
  };
  const rows: string[] = [];
  if (!schedule.closedDays.length) rows.push('Open every day');
  for (const key of ['morning', 'evening'] as const) {
    const session = schedule[key];
    if (session.enabled) {
      if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(session.start) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(session.end) || session.end <= session.start) throw new Error(`Choose valid ${key} hours, with closing time after opening time.`);
      rows.push(`${key === 'morning' ? 'Morning' : 'Evening'}: ${time(session.start)} – ${time(session.end)}`);
    }
  }
  if (!schedule.morning.enabled && !schedule.evening.enabled) throw new Error('Enable morning or evening service and enter its hours.');
  if (schedule.closedDays.length === 7) throw new Error('Keep at least one service day open.');
  if (schedule.closedDays.length) rows.push(`Weekly holidays: ${weekDays.filter(day => schedule.closedDays.includes(day)).join(', ')}`);
  if (schedule.holidays.length) rows.push(`Holiday closures: ${[...schedule.holidays].sort().join(', ')}`);
  return rows.join('\n');
}

// Also arrange previously saved timing summaries without requiring a settings save.
export function orderServiceTimingLines(value: string = ''): string {
  const lines = value.split('\n');
  const isHoliday = (line: string) => /^(weekly holidays|holiday closures):/i.test(line.trim());
  return [...lines.filter(line => !isHoliday(line)), ...lines.filter(isHoliday)].join('\n');
}
