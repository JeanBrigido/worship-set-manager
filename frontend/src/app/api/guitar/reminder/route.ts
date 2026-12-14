import { reminderIcs } from '@/lib/guitar/practice/week';

/**
 * A calendar file for a repeating guitar practice reminder. Opening it on a
 * phone offers to add the event to the calendar, which then reminds you at
 * the chosen time, with no app running and nothing stored on the server.
 */
export const dynamic = 'force-dynamic';

export function GET(request: Request) {
  const url = new URL(request.url);
  const time = url.searchParams.get('time') ?? '19:30';
  const days = (url.searchParams.get('days') ?? '').split(',').filter(Boolean);
  const body = reminderIcs(time, days, `${url.origin}/guitar`);
  return new Response(body, {
    headers: {
      'Content-Type': 'text/calendar; charset=utf-8',
      'Content-Disposition': 'inline; filename="guitar-practice.ics"',
      'Cache-Control': 'no-store',
    },
  });
}
