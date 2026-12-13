import { useEffect, useState } from 'react';
import {
  api,
  ESTADOS,
  fechaLarga,
  hora,
  textoError,
  type Reserva,
  type Servicio,
  type Sesion,
} from '../api';
import { descargarIcs } from '../calendario';
import { avisar, confirmar, Icono, iconoServicio } from '../ui';

export default function MisCitas({ sesion }: { sesion: Sesion }) {
  const [citas, setCitas] = useState<Reserva[]>();
  const [servicios, setServicios] = useState<Servicio[]>([]);
  const [error, setError] = useState('');

  // La administración recibe todas las reservas: aquí se filtran las propias.
  const cargar = () =>
    api<{ data: Reserva[] }>(`/bookings?pageSize=100&userId=${sesion.user.id}`)
      .then((r) => setCitas(r.data))
      .catch((e) => setError(textoError(e)));

  useEffect(() => {
    void cargar();
    void api<{ data: Servicio[] }>('/services?pageSize=100').then((r) => setServicios(r.data));
  }, []);

  async function cancelar(id: string) {
    if (!(await confirmar('¿Cancelar esta cita?'))) return;
    try {
      await api(`/bookings/${id}/cancel`, 'POST');
      avisar('Cita cancelada');
      await cargar();
    } catch (e) {
      setError(textoError(e));
    }
  }

  const ahora = new Date().toISOString();
  const esProxima = (c: Reserva) => c.status !== 'cancelled' && c.startsAt > ahora;
  const todas = citas ?? [];
  const grupos = [
    ['Próximas', todas.filter(esProxima).sort((a, b) => a.startsAt.localeCompare(b.startsAt))],
    ['Anteriores y canceladas', todas.filter((c) => !esProxima(c))],
  ] as const;

  return (
    <section>
      <h1 className="titulo">Mis citas</h1>
      {error && <p className="mt-3 text-rose-600">{error}</p>}
      {citas?.length === 0 && <p className="card mt-4 text-stone-500">Todavía no tienes citas.</p>}
      {grupos.map(([titulo, lista]) =>
        lista.length === 0 ? null : (
          <div key={titulo} className="mt-6">
            <h2 className="text-sm font-semibold tracking-wider text-stone-400 uppercase">
              {titulo}
            </h2>
            <ul className="mt-2 grid gap-3">
              {lista.map((c) => {
                const [texto, color] = ESTADOS[c.status];
                const servicio = servicios.find((s) => s.id === c.serviceId)?.name ?? 'Servicio';
                return (
                  <li key={c.id} className="card flex flex-wrap items-center gap-4">
                    <span className="grid size-12 place-items-center rounded-xl bg-stone-900 text-amber-400">
                      <Icono nombre={iconoServicio(servicio)} />
                    </span>
                    <div className="min-w-44 flex-1">
                      <p className="font-display text-lg font-bold">{servicio}</p>
                      <p className="first-letter:uppercase">
                        {fechaLarga(c.startsAt)} · {hora(c.startsAt)}
                      </p>
                    </div>
                    <span className={`rounded-full px-3 py-1 text-xs font-semibold ${color}`}>
                      {texto}
                    </span>
                    {esProxima(c) && (
                      <div className="flex gap-2">
                        <button className="btn btn-borde" onClick={() => descargarIcs(c, servicio)}>
                          <Icono nombre="calendario" className="size-4" /> Calendario
                        </button>
                        <button className="btn btn-borde" onClick={() => void cancelar(c.id)}>
                          Cancelar
                        </button>
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          </div>
        ),
      )}
    </section>
  );
}
