import { useEffect, useState } from 'react';
import { guardarSesion, leerSesion, type Sesion } from './api';
import { Avisos } from './ui';
import Acceso from './vistas/Acceso';
import Admin from './vistas/Admin';
import MisCitas from './vistas/MisCitas';
import Reservar from './vistas/Reservar';

type Vista = 'reservar' | 'citas' | 'admin' | 'acceso';

export default function App() {
  const [sesion, setSesion] = useState<Sesion | null>(leerSesion);
  const [vista, setVista] = useState<Vista>('reservar');

  const cambiarSesion = (s: Sesion | null) => {
    guardarSesion(s);
    setSesion(s);
  };

  useEffect(() => {
    const caducada = () => {
      guardarSesion(null);
      setSesion(null);
      setVista('acceso');
    };
    window.addEventListener('sesion-caducada', caducada);
    return () => window.removeEventListener('sesion-caducada', caducada);
  }, []);

  const esAdmin = sesion?.user.role === 'admin';
  const enlaces: [Vista, string][] = [
    ['reservar', 'Reservar'],
    ...(sesion ? [['citas', 'Mis citas'] as [Vista, string]] : []),
    ...(esAdmin ? [['admin', 'Administración'] as [Vista, string]] : []),
  ];

  return (
    <div className="flex min-h-screen flex-col">
      <header className="bg-stone-950 text-white">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center gap-x-6 gap-y-3 px-4 py-4">
          <button
            onClick={() => setVista('reservar')}
            className="flex cursor-pointer items-center gap-3 font-display text-xl font-bold"
          >
            <img src="/favicon.svg" alt="" width="38" height="38" /> Barbería Demo
          </button>
          <nav
            className="order-last flex w-full gap-1 sm:order-none sm:w-auto"
            aria-label="Secciones"
          >
            {enlaces.map(([id, texto]) => (
              <button
                key={id}
                onClick={() => setVista(id)}
                aria-current={vista === id ? 'page' : undefined}
                className={`cursor-pointer rounded-full px-4 py-1.5 text-sm font-medium transition ${
                  vista === id ? 'bg-amber-500 text-stone-950' : 'text-stone-300 hover:bg-white/10'
                }`}
              >
                {texto}
              </button>
            ))}
          </nav>
          <div className="ml-auto flex items-center gap-3 text-sm">
            {sesion ? (
              <>
                <span className="text-stone-300">{sesion.user.name}</span>
                <button
                  className="cursor-pointer underline"
                  onClick={() => {
                    cambiarSesion(null);
                    setVista('reservar');
                  }}
                >
                  Cerrar sesión
                </button>
              </>
            ) : (
              <button className="btn btn-oro py-1.5" onClick={() => setVista('acceso')}>
                Iniciar sesión
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-8">
        {/* Reservar sigue montada al identificarse, para no perder lo que se había elegido. */}
        <div hidden={vista !== 'reservar'}>
          <Reservar
            sesion={sesion}
            visible={vista === 'reservar'}
            onAcceder={cambiarSesion}
            onVerCitas={() => setVista('citas')}
          />
        </div>
        {vista === 'acceso' && (
          <div className="mx-auto max-w-sm">
            <Acceso
              onAcceder={(s) => {
                cambiarSesion(s);
                setVista('reservar');
              }}
            />
          </div>
        )}
        {vista === 'citas' && sesion && <MisCitas sesion={sesion} />}
        {vista === 'admin' && esAdmin && <Admin />}
      </main>

      <Avisos />

      <footer className="border-t border-stone-200 px-4 py-6 text-center text-sm text-stone-500">
        Negocio ficticio, proyecto de prácticas de Ilyas Benbraitit Karim ·{' '}
        <a className="underline" href="/docs">
          Documentación de la API
        </a>
      </footer>
    </div>
  );
}
