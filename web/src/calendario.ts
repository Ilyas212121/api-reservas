const fechaIcs = (iso: string) => new Date(iso).toISOString().replace(/[-:]|\.\d{3}/g, '');

/** Descarga la cita como archivo .ics, que abren los calendarios del móvil y del ordenador. */
export function descargarIcs(
  cita: { id: string; startsAt: string; endsAt: string },
  servicio: string,
) {
  const texto = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Barberia Demo//Reservas//ES',
    'BEGIN:VEVENT',
    `UID:${cita.id}`,
    `DTSTAMP:${fechaIcs(new Date().toISOString())}`,
    `DTSTART:${fechaIcs(cita.startsAt)}`,
    `DTEND:${fechaIcs(cita.endsAt)}`,
    `SUMMARY:${servicio} en Barbería Demo`,
    'END:VEVENT',
    'END:VCALENDAR',
  ].join('\r\n');
  const url = URL.createObjectURL(new Blob([texto], { type: 'text/calendar' }));
  Object.assign(document.createElement('a'), { href: url, download: 'cita-barberia.ics' }).click();
  URL.revokeObjectURL(url);
}

export const finDe = (inicio: string, minutos: number) =>
  new Date(new Date(inicio).getTime() + minutos * 60_000).toISOString();
