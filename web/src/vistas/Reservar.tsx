import { useEffect, useRef, useState } from 'react';
import {
  api,
  diaLocal,
  euros,
  fechaLarga,
  hora,
  textoError,
  type Reserva,
  type Servicio,
  type Sesion,
} from '../api';
import { descargarIcs } from '../calendario';
import { avisar, Icono, iconoServicio } from '../ui';
import Acceso from './Acceso';
import Portada from './Portada';

/** Los próximos 14 días, empezando por hoy. */
const DIAS = Array.from({ length: 14 }, (_, i) => new Date(Date.now() + i * 86_400_000));
const corto = (d: Date, opciones: Intl.DateTimeFormatOptions) =>
  d.toLocaleDateString('es-ES', { timeZone: 'Europe/Madrid', ...opciones });
const TRAMOS = [
  ['Mañana', (h: string) => hora(h) < '14:00'],
  ['Tarde', (h: string) => hora(h) >= '14:00'],
] as const;

interface Props {
  sesion: Sesion | null;
  /** La vista sigue montada aunque no se vea: al volver hay que refrescar los datos. */
  visible: boolean;
  onAcceder: (s: Sesion) => void;
  onVerCitas: () => void;
}

export default function Reservar({ sesion, visible, onAcceder, onVerCitas }: Props) {
  const [servicios, setServicios] = useState<Servicio[]>([]);
  const [servicio, setServicio] = useState<Servicio>();
  const [dia, setDia] = useState(diaLocal(new Date()));
  const [huecos, setHuecos] = useState<string[]>();
  const [elegido, setElegido] = useState('');
  const [hecha, setHecha] = useState<Reserva>();
  const [error, setError] = useState('');
  const [version, setVersion] = useState(0);
  // Hasta que se pulse un día, se salta solo al primero con huecos (hoy puede estar cerrado).
  const buscarDia = useRef(true);

  // El aviso de cita reservada es de quien la hizo: se quita al cambiar de cuenta.
  useEffect(() => setHecha(undefined), [sesion]);

  // Se vuelve a pedir al volver a la vista: administración puede haber editado los servicios.
  useEffect(() => {
    api<{ data: Servicio[] }>('/services?active=true&pageSize=100')
      .then((r) => setServicios(r.data))
      .catch((e) => setError(textoError(e)));
  }, [visible]);

  useEffect(() => {
    setHuecos(undefined);
    setElegido('');
  }, [servicio, dia]);

  useEffect(() => {
    if (!servicio || !visible) return;
    let vigente = true;
    api<{ slots: string[] }>(`/availability?serviceId=${servicio.id}&date=${dia}`)
      .then((r) => {
        if (!vigente) return;
        const siguiente = DIAS[DIAS.findIndex((d) => diaLocal(d) === dia) + 1];
        if (r.slots.length === 0 && buscarDia.current && siguiente) {
          setDia(diaLocal(siguiente));
          return;
        }
        setHuecos(r.slots);
        // La hora elegida se conserva solo si sigue libre.
        setElegido((h) => (r.slots.includes(h) ? h : ''));
      })
      .catch((e) => vigente && setError(textoError(e)));
    return () => {
      vigente = false;
    };
  }, [servicio, dia, version, visible]);

  function limpiar() {
    setHecha(undefined);
    setError('');
  }

  async function reservar() {
    setError('');
    try {
      setHecha(
        await api<Reserva>('/bookings', 'POST', { serviceId: servicio!.id, startsAt: elegido }),
      );
      avisar('Cita reservada');
    } catch (e) {
      setError(textoError(e));
    }
    // Se haya reservado o alguien se haya adelantado, se vuelven a pedir los huecos.
    setVersion((v) => v + 1);
  }

  const paso = hecha ? 4 : elegido ? 3 : servicio ? 2 : 1;

  return (
    <div className="space-y-8">
      <Portada />

      <ol className="flex items-center gap-2 text-sm" aria-label="Pasos de la reserva">
        {['Servicio', 'Día y hora', 'Confirmar'].map((nombre, i) => (
          <li
            key={nombre}
            className="flex flex-1 items-center gap-2"
            aria-current={paso === i + 1 ? 'step' : undefined}
          >
            <span
              className={`grid size-8 shrink-0 place-items-center rounded-full font-bold ${
                paso > i + 1
                  ? 'bg-emerald-600 text-white'
                  : paso === i + 1
                    ? 'bg-amber-500 text-stone-950'
                    : 'bg-stone-200 text-stone-500'
              }`}
            >
              {paso > i + 1 ? <Icono nombre="visto" className="size-4" /> : i + 1}
            </span>
            <span className="font-semibold">{nombre}</span>
            {i < 2 && <span className="hidden h-px flex-1 bg-stone-300 sm:block" />}
          </li>
        ))}
      </ol>

      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_19rem]">
        <div className="min-w-0 space-y-8">
          <section aria-labelledby="paso-1">
            <h2 id="paso-1" className="titulo">
              1. Elige un servicio
            </h2>
            <div className="mt-4 grid grid-cols-2 gap-3 sm:gap-4">
              {servicios.map((s) => (
                <button
                  key={s.id}
                  onClick={() => {
                    setServicio(s);
                    limpiar();
                  }}
                  aria-pressed={servicio?.id === s.id}
                  className={`card cursor-pointer text-left transition hover:-translate-y-1 hover:border-amber-500 ${
                    servicio?.id === s.id ? 'border-amber-500 ring-4 ring-amber-500/25' : ''
                  }`}
                >
                  <span className="grid size-11 place-items-center rounded-xl bg-stone-900 text-amber-400">
                    <Icono nombre={iconoServicio(s.name)} />
                  </span>
                  <p className="mt-3 font-display text-lg font-bold">{s.name}</p>
                  <p className="text-sm text-stone-500">{s.durationMinutes} minutos</p>
                  <p className="mt-2 text-2xl font-bold text-amber-700">{euros(s.price)}</p>
                </button>
              ))}
            </div>
          </section>

          {servicio && (
            <section aria-labelledby="paso-2">
              <h2 id="paso-2" className="titulo">
                2. Elige día y hora
              </h2>
              <div className="mt-4 flex gap-2 overflow-x-auto pb-2">
                {DIAS.map((d) => {
                  const valor = diaLocal(d);
                  return (
                    <button
                      key={valor}
                      onClick={() => {
                        buscarDia.current = false;
                        setDia(valor);
                        limpiar();
                      }}
                      aria-pressed={dia === valor}
                      className={`w-16 shrink-0 cursor-pointer rounded-2xl border py-2 text-center transition ${
                        dia === valor
                          ? 'border-stone-900 bg-stone-900 text-white'
                          : 'border-stone-200 bg-white hover:border-amber-500'
                      }`}
                    >
                      <span className="block text-xs uppercase opacity-70">
                        {corto(d, { weekday: 'short' })}
                      </span>
                      <span className="block text-xl font-bold">
                        {corto(d, { day: 'numeric' })}
                      </span>
                      <span className="block text-xs opacity-70">
                        {corto(d, { month: 'short' })}
                      </span>
                    </button>
                  );
                })}
              </div>
              <div className="mt-3 space-y-4" aria-live="polite">
                {!huecos ? (
                  <div className="grid grid-cols-3 gap-2 sm:grid-cols-6" title="Buscando huecos">
                    {Array.from({ length: 12 }, (_, i) => (
                      <span key={i} className="h-10 animate-pulse rounded-xl bg-stone-200" />
                    ))}
                  </div>
                ) : huecos.length === 0 ? (
                  <p className="card text-stone-500">No quedan huecos ese día. Prueba con otro.</p>
                ) : (
                  TRAMOS.map(([tramo, delTramo]) => {
                    const lista = huecos.filter(delTramo);
                    if (lista.length === 0) return null;
                    return (
                      <div key={tramo}>
                        <p className="mb-2 text-sm font-semibold text-stone-500">{tramo}</p>
                        <div className="grid grid-cols-3 gap-2 sm:grid-cols-6 lg:grid-cols-5">
                          {lista.map((h) => (
                            <button
                              key={h}
                              onClick={() => {
                                setElegido(h);
                                limpiar();
                              }}
                              aria-pressed={elegido === h}
                              className={`cursor-pointer rounded-xl border py-2 font-semibold tabular-nums transition ${
                                elegido === h
                                  ? 'border-amber-500 bg-amber-500 text-stone-950'
                                  : 'border-stone-200 bg-white hover:border-amber-500'
                              }`}
                            >
                              {hora(h)}
                            </button>
                          ))}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </section>
          )}
        </div>

        {/* Resumen: acompaña al bajar en pantallas grandes. */}
        <aside className="space-y-4 lg:sticky lg:top-4 lg:self-start">
          {error && (
            <p role="alert" className="rounded-2xl bg-rose-50 px-4 py-3 text-rose-700">
              {error}
            </p>
          )}
          {hecha && servicio ? (
            <div role="status" className="card border-emerald-300 bg-emerald-50">
              <p className="font-display text-xl font-bold text-emerald-900">¡Cita reservada!</p>
              <p className="first-letter:uppercase">
                {fechaLarga(hecha.startsAt)} a las {hora(hecha.startsAt)}
              </p>
              <p className="text-sm text-stone-600">
                Queda pendiente hasta que la barbería la confirme.
              </p>
              <div className="mt-3 grid gap-2">
                <button className="btn btn-oscuro" onClick={onVerCitas}>
                  Ver mis citas
                </button>
                <button
                  className="btn btn-borde"
                  onClick={() => descargarIcs(hecha, servicio.name)}
                >
                  <Icono nombre="calendario" className="size-4" /> Añadir al calendario
                </button>
              </div>
            </div>
          ) : (
            <div className="card">
              <h2 className="font-display text-xl font-bold">Tu reserva</h2>
              <dl className="mt-3 grid gap-3 text-sm">
                {[
                  ['Servicio', servicio?.name ?? 'Sin elegir'],
                  ['Duración', servicio ? `${servicio.durationMinutes} minutos` : '—'],
                  ['Cuándo', elegido ? `${fechaLarga(elegido)}, ${hora(elegido)}` : 'Sin elegir'],
                ].map(([nombre, valor]) => (
                  <div key={nombre} className="flex justify-between gap-3">
                    <dt className="text-stone-400">{nombre}</dt>
                    <dd className="text-right font-semibold first-letter:uppercase">{valor}</dd>
                  </div>
                ))}
              </dl>
              <p className="mt-4 flex items-baseline justify-between border-t border-stone-200 pt-3">
                <span className="text-stone-500">Total</span>
                <span className="font-display text-3xl font-bold">
                  {servicio ? euros(servicio.price) : '—'}
                </span>
              </p>
              {sesion ? (
                <button
                  className="btn btn-oro mt-3 w-full disabled:cursor-not-allowed"
                  disabled={!elegido}
                  onClick={() => void reservar()}
                >
                  Reservar cita
                </button>
              ) : (
                <p className="mt-3 text-sm text-stone-500">
                  {elegido ? 'Identifícate para terminar.' : 'El pago es en la barbería.'}
                </p>
              )}
            </div>
          )}
          {!sesion && elegido && <Acceso onAcceder={onAcceder} />}
        </aside>
      </div>
    </div>
  );
}
