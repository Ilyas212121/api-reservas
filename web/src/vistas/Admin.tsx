import { useEffect, useState, type FormEvent } from 'react';
import {
  api,
  diaLocal,
  ESTADOS,
  euros,
  hora,
  textoError,
  type Reserva,
  type Servicio,
} from '../api';
import { avisar, confirmar } from '../ui';

const VACIO = { name: '', durationMinutes: '30', price: '' };

/** Hoy, o el lunes si hoy es domingo (la barbería cierra). */
const primerDia = () => {
  const hoy = new Date();
  return diaLocal(hoy.getDay() === 0 ? new Date(hoy.getTime() + 86_400_000) : hoy);
};
const SEMANA = Array.from({ length: 7 }, (_, i) => new Date(Date.now() + i * 86_400_000));

export default function Admin() {
  const [dia, setDia] = useState(primerDia);
  const [todas, setTodas] = useState<Reserva[]>([]);
  const [citas, setCitas] = useState<Reserva[]>([]);
  const [servicios, setServicios] = useState<Servicio[]>([]);
  const [nuevo, setNuevo] = useState(VACIO);
  const [error, setError] = useState('');

  const cargarCitas = () =>
    api<{ data: Reserva[] }>(`/bookings?date=${dia}&pageSize=100`)
      .then((r) => setCitas([...r.data].sort((a, b) => a.startsAt.localeCompare(b.startsAt))))
      .catch((e) => setError(textoError(e)));
  // Las últimas reservas, para dibujar la carga de los próximos siete días.
  const cargarSemana = () =>
    api<{ data: Reserva[] }>('/bookings?pageSize=100')
      .then((r) => setTodas(r.data))
      .catch((e) => setError(textoError(e)));
  const cargarServicios = () =>
    api<{ data: Servicio[] }>('/services?pageSize=100')
      .then((r) => setServicios(r.data))
      .catch((e) => setError(textoError(e)));

  useEffect(() => {
    void cargarCitas();
  }, [dia]);
  useEffect(() => {
    void cargarServicios();
    void cargarSemana();
  }, []);

  async function intentar(accion: () => Promise<unknown>, hecho: string) {
    setError('');
    try {
      await accion();
      avisar(hecho);
    } catch (e) {
      setError(textoError(e));
    }
    await Promise.all([cargarCitas(), cargarServicios(), cargarSemana()]);
  }

  async function preguntar(texto: string, accion: () => Promise<unknown>, hecho: string) {
    if (await confirmar(texto)) await intentar(accion, hecho);
  }

  function crear(e: FormEvent) {
    e.preventDefault();
    void intentar(async () => {
      await api('/services', 'POST', {
        name: nuevo.name,
        durationMinutes: Number(nuevo.durationMinutes),
        price: Number(nuevo.price),
      });
      setNuevo(VACIO);
    }, 'Servicio añadido');
  }

  const porDia = SEMANA.map((d) => ({
    fecha: diaLocal(d),
    nombre: d.toLocaleDateString('es-ES', { timeZone: 'Europe/Madrid', weekday: 'short' }),
    citas: todas.filter(
      (c) => c.status !== 'cancelled' && diaLocal(new Date(c.startsAt)) === diaLocal(d),
    ).length,
  }));
  const maximo = Math.max(1, ...porDia.map((d) => d.citas));

  const servicio = (id: string) => servicios.find((s) => s.id === id);
  const activas = citas.filter((c) => c.status !== 'cancelled');
  const previsto = activas.reduce((t, c) => t + (servicio(c.serviceId)?.price ?? 0), 0);

  return (
    <div className="space-y-8">
      {error && (
        <p role="alert" className="rounded-2xl bg-rose-50 px-4 py-3 text-rose-700">
          {error}
        </p>
      )}
      <section>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="titulo">Agenda</h1>
          <input
            type="date"
            aria-label="Día"
            className="campo"
            value={dia}
            onChange={(e) => e.target.value && setDia(e.target.value)}
          />
        </div>
        <div className="mt-4 grid gap-3 sm:grid-cols-3">
          {[
            ['Citas del día', String(activas.length)],
            ['Sin confirmar', String(activas.filter((c) => c.status === 'pending').length)],
            ['Ingresos previstos', euros(previsto)],
          ].map(([nombre, valor]) => (
            <div key={nombre} className="card">
              <p className="text-xs font-semibold tracking-wider text-stone-400 uppercase">
                {nombre}
              </p>
              <p className="font-display text-3xl font-bold">{valor}</p>
            </div>
          ))}
        </div>
        {citas.length === 0 && <p className="card mt-3 text-stone-500">No hay citas ese día.</p>}
        <div className="card mt-3">
          <p className="font-semibold">Próximos 7 días</p>
          <div className="mt-3 grid h-32 grid-cols-7 items-end gap-2">
            {porDia.map((d) => (
              <button
                key={d.fecha}
                onClick={() => setDia(d.fecha)}
                aria-label={`${d.nombre}: ${d.citas} citas`}
                aria-pressed={dia === d.fecha}
                className="flex h-full cursor-pointer flex-col justify-end gap-1 text-center text-xs"
              >
                <b>{d.citas || ''}</b>
                <span
                  className={`w-full rounded-t-lg ${dia === d.fecha ? 'bg-amber-500' : 'bg-stone-300'}`}
                  style={{ height: `${(d.citas / maximo) * 70 + 3}%` }}
                />
                <span className="text-stone-500 uppercase">{d.nombre}</span>
              </button>
            ))}
          </div>
        </div>
        <ul className="mt-3 grid gap-2">
          {citas.map((c) => {
            const [texto, color] = ESTADOS[c.status];
            return (
              <li key={c.id} className="card flex flex-wrap items-center gap-4 py-3">
                <b className="font-display text-xl tabular-nums">{hora(c.startsAt)}</b>
                <div className="min-w-40 flex-1">
                  <p className="font-semibold">{c.userName}</p>
                  <p className="text-sm text-stone-500">{servicio(c.serviceId)?.name}</p>
                </div>
                <span className={`rounded-full px-3 py-1 text-xs font-semibold ${color}`}>
                  {texto}
                </span>
                {c.status === 'pending' && (
                  <button
                    className="btn btn-oro"
                    onClick={() =>
                      void intentar(
                        () => api(`/bookings/${c.id}/confirm`, 'POST'),
                        'Cita confirmada',
                      )
                    }
                  >
                    Confirmar
                  </button>
                )}
                {c.status !== 'cancelled' && (
                  <button
                    className="btn btn-borde"
                    onClick={() =>
                      void preguntar(
                        '¿Cancelar esta cita?',
                        () => api(`/bookings/${c.id}/cancel`, 'POST'),
                        'Cita cancelada',
                      )
                    }
                  >
                    Cancelar
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      </section>

      <section>
        <h2 className="titulo">Servicios</h2>
        <ul className="mt-4 grid gap-2">
          {servicios.map((s) => (
            <li key={s.id} className="card flex flex-wrap items-center gap-3 py-3">
              <div className="min-w-40 flex-1">
                <p className="font-semibold">{s.name}</p>
                <p className="text-sm text-stone-500">
                  {s.durationMinutes} min{s.active ? '' : ' · oculto'}
                </p>
              </div>
              <label className="flex items-center gap-2 text-sm">
                Precio
                <input
                  key={s.price}
                  type="number"
                  min="0"
                  step="0.5"
                  defaultValue={s.price}
                  className="campo w-24"
                  onBlur={(e) => {
                    const price = Number(e.target.value);
                    if (price !== s.price) {
                      void intentar(
                        () => api(`/services/${s.id}`, 'PATCH', { price }),
                        'Precio guardado',
                      );
                    }
                  }}
                />
              </label>
              <button
                className="btn btn-borde"
                onClick={() =>
                  void intentar(
                    () => api(`/services/${s.id}`, 'PATCH', { active: !s.active }),
                    'Servicio actualizado',
                  )
                }
              >
                {s.active ? 'Ocultar' : 'Mostrar'}
              </button>
              <button
                className="btn btn-borde text-rose-700"
                onClick={() =>
                  void preguntar(
                    `¿Borrar «${s.name}»?`,
                    () => api(`/services/${s.id}`, 'DELETE'),
                    'Servicio borrado',
                  )
                }
              >
                Borrar
              </button>
            </li>
          ))}
        </ul>
        <form onSubmit={crear} className="card mt-3 flex flex-wrap gap-3">
          <input
            className="campo min-w-48 flex-1"
            required
            placeholder="Nuevo servicio"
            aria-label="Nombre del servicio"
            value={nuevo.name}
            onChange={(e) => setNuevo({ ...nuevo, name: e.target.value })}
          />
          <input
            className="campo w-28"
            type="number"
            min="5"
            max="480"
            step="5"
            required
            aria-label="Duración en minutos"
            value={nuevo.durationMinutes}
            onChange={(e) => setNuevo({ ...nuevo, durationMinutes: e.target.value })}
          />
          <input
            className="campo w-28"
            type="number"
            min="0"
            step="0.5"
            required
            placeholder="Precio €"
            aria-label="Precio"
            value={nuevo.price}
            onChange={(e) => setNuevo({ ...nuevo, price: e.target.value })}
          />
          <button className="btn btn-oscuro">Añadir</button>
        </form>
      </section>
    </div>
  );
}
