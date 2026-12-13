import { useState, type FormEvent } from 'react';
import { api, textoError, type Sesion } from '../api';

// Cuentas de ejemplo que crea el seed (ver README). Solo para la demo.
const DEMOS = [
  ['Probar como cliente', 'user@example.com', 'User1234!'],
  ['Probar como administrador', 'admin@example.com', 'Admin1234!'],
] as const;

export default function Acceso({ onAcceder }: { onAcceder: (s: Sesion) => void }) {
  const [registro, setRegistro] = useState(false);
  const [datos, setDatos] = useState({ name: '', email: '', password: '' });
  const [error, setError] = useState('');
  const [enviando, setEnviando] = useState(false);
  const cambiar = (k: keyof typeof datos) => (e: { target: { value: string } }) =>
    setDatos({ ...datos, [k]: e.target.value });

  async function entrar(ruta: string, cuerpo: object) {
    setError('');
    setEnviando(true);
    try {
      onAcceder(await api<Sesion>(ruta, 'POST', cuerpo));
    } catch (e) {
      setError(textoError(e));
    }
    setEnviando(false);
  }

  function enviar(e: FormEvent) {
    e.preventDefault();
    const { name, email, password } = datos;
    void entrar(
      registro ? '/auth/register' : '/auth/login',
      registro ? { name, email, password } : { email, password },
    );
  }

  return (
    <div className="card">
      <h2 className="titulo">{registro ? 'Crear cuenta' : 'Iniciar sesión'}</h2>
      <form className="mt-4 grid gap-3" onSubmit={enviar}>
        {registro && (
          <input
            className="campo"
            required
            placeholder="Tu nombre"
            aria-label="Nombre"
            value={datos.name}
            onChange={cambiar('name')}
          />
        )}
        <input
          className="campo"
          type="email"
          required
          placeholder="Correo"
          aria-label="Correo"
          autoComplete="email"
          value={datos.email}
          onChange={cambiar('email')}
        />
        <input
          className="campo"
          type="password"
          required
          minLength={registro ? 8 : undefined}
          placeholder={registro ? 'Contraseña (mín. 8)' : 'Contraseña'}
          aria-label="Contraseña"
          autoComplete={registro ? 'new-password' : 'current-password'}
          value={datos.password}
          onChange={cambiar('password')}
        />
        {error && (
          <p role="alert" className="text-sm text-rose-600">
            {error}
          </p>
        )}
        <button className="btn btn-oscuro" disabled={enviando}>
          {registro ? 'Crear cuenta' : 'Entrar'}
        </button>
      </form>
      <button
        className="mt-3 w-full cursor-pointer text-sm underline"
        onClick={() => setRegistro(!registro)}
      >
        {registro ? '¿Ya tienes cuenta? Inicia sesión' : '¿No tienes cuenta? Regístrate'}
      </button>
      <div className="mt-4 grid gap-2 border-t border-stone-200 pt-4">
        {DEMOS.map(([texto, email, password]) => (
          <button
            key={email}
            type="button"
            className="btn btn-borde"
            disabled={enviando}
            onClick={() => void entrar('/auth/login', { email, password })}
          >
            {texto}
          </button>
        ))}
      </div>
    </div>
  );
}
