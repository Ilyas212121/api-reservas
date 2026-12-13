export interface Servicio {
  id: string;
  name: string;
  durationMinutes: number;
  price: number;
  active: boolean;
}
export interface Usuario {
  id: string;
  email: string;
  name: string;
  role: 'user' | 'admin';
}
export interface Reserva {
  id: string;
  userId: string;
  serviceId: string;
  startsAt: string;
  endsAt: string;
  status: 'pending' | 'confirmed' | 'cancelled';
  userName?: string;
}
export interface Sesion {
  token: string;
  user: Usuario;
}

const CLAVE = 'reservas.sesion';
// sessionStorage: la sesión aguanta una recarga y se borra al cerrar la pestaña.
export const leerSesion = (): Sesion | null => {
  try {
    return JSON.parse(sessionStorage.getItem(CLAVE) ?? 'null') as Sesion | null;
  } catch {
    return null;
  }
};
export const guardarSesion = (s: Sesion | null) =>
  s ? sessionStorage.setItem(CLAVE, JSON.stringify(s)) : sessionStorage.removeItem(CLAVE);

export async function api<T>(ruta: string, method = 'GET', body?: unknown): Promise<T> {
  const token = leerSesion()?.token;
  const res = await fetch(ruta, {
    method,
    headers: {
      ...(body ? { 'Content-Type': 'application/json' } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  // El token caducó: se avisa a la aplicación para que cierre la sesión.
  if (res.status === 401 && token) window.dispatchEvent(new Event('sesion-caducada'));
  if (res.status === 204) return undefined as T;
  const datos = (await res.json().catch(() => null)) as { error?: { message?: string } } | null;
  if (!res.ok) throw new Error(datos?.error?.message ?? 'Algo ha fallado');
  return datos as T;
}

export const textoError = (e: unknown) =>
  e instanceof Error ? e.message : 'No se pudo conectar con el servidor';

// La barbería está en España: las horas se muestran siempre en su zona.
const zona = 'Europe/Madrid';
export const hora = (iso: string) =>
  new Date(iso).toLocaleTimeString('es-ES', { timeZone: zona, hour: '2-digit', minute: '2-digit' });
export const fechaLarga = (iso: string) =>
  new Date(iso).toLocaleDateString('es-ES', {
    timeZone: zona,
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  });
export const euros = (n: number) =>
  new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR' }).format(n);
export const diaLocal = (d: Date) => new Intl.DateTimeFormat('en-CA', { timeZone: zona }).format(d);

export const ESTADOS = {
  pending: ['Pendiente', 'bg-amber-100 text-amber-800'],
  confirmed: ['Confirmada', 'bg-emerald-100 text-emerald-800'],
  cancelled: ['Cancelada', 'bg-stone-100 text-stone-500'],
} as const;
