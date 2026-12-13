import { useEffect, useRef, useState } from 'react';

const TRAZOS = {
  tijeras:
    'M6 9a3 3 0 1 0 0-6 3 3 0 0 0 0 6Zm0 12a3 3 0 1 0 0-6 3 3 0 0 0 0 6ZM8.1 8.1 20 20M8.1 15.9 20 4',
  barba: 'M4 6c0 9 3.5 15 8 15s8-6 8-15M8 11c1.5-1 2.5-1 4 0 1.5-1 2.5-1 4 0M10 15h4',
  combo: 'm12 3 2.4 5.2 5.6.6-4.2 3.8 1.2 5.6L12 15.4 7 18.2l1.2-5.6L4 8.8l5.6-.6L12 3Z',
  navaja: 'M4 17 15 6l5 5-4 1-7 7H5l-1-2Zm9-9 5 5',
  reloj: 'M12 7v5l3 2m-3 7a9 9 0 1 0 0-18 9 9 0 0 0 0 18Z',
  lugar: 'M12 21s-7-6-7-11a7 7 0 1 1 14 0c0 5-7 11-7 11Zm0-8a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z',
  calendario: 'M5 5h14v15H5zM5 10h14M9 3v4m6-4v4',
  visto: 'm5 12 4.5 4.5L19 7',
};

export function Icono({
  nombre,
  className = 'size-5',
}: {
  nombre: keyof typeof TRAZOS;
  className?: string;
}) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={TRAZOS[nombre]} />
    </svg>
  );
}

export const iconoServicio = (nombre: string): keyof typeof TRAZOS => {
  const n = nombre.toLowerCase();
  if (n.includes('+')) return 'combo';
  if (n.includes('barba')) return 'barba';
  if (n.includes('afeit')) return 'navaja';
  return 'tijeras';
};

/** Aviso breve que aparece abajo y se quita solo. */
export const avisar = (texto: string) =>
  window.dispatchEvent(new CustomEvent('aviso', { detail: texto }));

/** Pregunta antes de una acción que no se puede deshacer. */
export const confirmar = (texto: string) =>
  new Promise<boolean>((responder) =>
    window.dispatchEvent(new CustomEvent('confirmar', { detail: { texto, responder } })),
  );

interface Pregunta {
  texto: string;
  responder: (si: boolean) => void;
}

export function Avisos() {
  const [aviso, setAviso] = useState('');
  const [pregunta, setPregunta] = useState<Pregunta>();
  const dialogo = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    let quitar = 0;
    const alAvisar = (e: Event) => {
      setAviso((e as CustomEvent<string>).detail);
      window.clearTimeout(quitar);
      quitar = window.setTimeout(() => setAviso(''), 3500);
    };
    const alPreguntar = (e: Event) => setPregunta((e as CustomEvent<Pregunta>).detail);
    window.addEventListener('aviso', alAvisar);
    window.addEventListener('confirmar', alPreguntar);
    return () => {
      window.removeEventListener('aviso', alAvisar);
      window.removeEventListener('confirmar', alPreguntar);
      window.clearTimeout(quitar);
    };
  }, []);

  useEffect(() => {
    if (pregunta) dialogo.current?.showModal();
  }, [pregunta]);

  const responder = (si: boolean) => {
    dialogo.current?.close();
    pregunta?.responder(si);
    setPregunta(undefined);
  };

  return (
    <>
      <div
        aria-live="polite"
        className="pointer-events-none fixed inset-x-0 bottom-4 z-20 flex justify-center px-4"
      >
        {aviso && (
          <p className="flex items-center gap-2 rounded-full bg-stone-900 px-5 py-3 text-sm font-semibold text-white shadow-xl">
            <Icono nombre="visto" className="size-4 text-amber-400" />
            {aviso}
          </p>
        )}
      </div>
      <dialog
        ref={dialogo}
        onCancel={() => responder(false)}
        className="m-auto w-[min(22rem,calc(100%-2rem))] rounded-2xl p-6 shadow-2xl backdrop:bg-stone-950/60"
      >
        <p className="font-display text-xl font-bold">{pregunta?.texto}</p>
        <div className="mt-5 flex justify-end gap-2">
          <button className="btn btn-borde" onClick={() => responder(false)}>
            No, volver
          </button>
          <button className="btn btn-oscuro" onClick={() => responder(true)}>
            Sí, continuar
          </button>
        </div>
      </dialog>
    </>
  );
}
