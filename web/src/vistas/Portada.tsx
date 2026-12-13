import { Icono } from '../ui';

// Refleja el horario por defecto de la API (BUSINESS_OPEN, BUSINESS_CLOSE y BUSINESS_DAYS).
function abiertoAhora() {
  const partes = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Europe/Madrid',
    weekday: 'short',
    hour: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(new Date());
  const valor = (t: string) => partes.find((p) => p.type === t)?.value ?? '';
  const horaActual = Number(valor('hour'));
  return valor('weekday') !== 'Sun' && horaActual >= 9 && horaActual < 20;
}

const DATOS = [
  ['reloj', 'Lunes a sábado', 'De 9:00 a 20:00'],
  ['lugar', 'Calle Ejemplo, 12', 'Murcia (dirección ficticia)'],
  ['calendario', 'Reserva online', 'A cualquier hora, sin llamar'],
] as const;

export default function Portada() {
  const abierto = abiertoAhora();
  return (
    <div className="space-y-4">
      <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-stone-950 via-stone-900 to-amber-900 px-6 py-10 text-white sm:px-10 sm:py-14">
        <Icono
          nombre="tijeras"
          className="absolute -right-8 -bottom-10 size-64 rotate-12 text-amber-500/15"
        />
        <p className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-sm font-semibold">
          <span className={`size-2 rounded-full ${abierto ? 'bg-emerald-400' : 'bg-rose-400'}`} />
          {abierto ? 'Abierto ahora' : 'Cerrado ahora, reserva igualmente'}
        </p>
        <h1 className="relative mt-4 font-display text-4xl font-bold sm:text-6xl">
          Tu corte, <span className="text-amber-400">sin esperas</span>
        </h1>
        <p className="relative mt-3 max-w-md text-stone-300">
          Elige el servicio, el día y la hora. Verás solo los huecos que están libres de verdad.
        </p>
        <a href="#paso-1" className="btn btn-oro relative mt-6">
          Reservar ahora
        </a>
      </section>
      <ul className="grid gap-3 sm:grid-cols-3">
        {DATOS.map(([icono, titulo, texto]) => (
          <li
            key={titulo}
            className="flex items-center gap-3 rounded-2xl border border-stone-200 bg-white p-4"
          >
            <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-amber-100 text-amber-800">
              <Icono nombre={icono} />
            </span>
            <span>
              <b className="block">{titulo}</b>
              <span className="text-sm text-stone-500">{texto}</span>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
