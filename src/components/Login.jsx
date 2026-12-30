import React, { useState } from 'react';
import { GoogleAuthProvider, signInWithPopup, signInWithEmailAndPassword } from 'firebase/auth';
import { useFirebase } from '../contexts/FirebaseContext';
import { mailDeIngreso } from '../utils/usuarioEquipo';

const Login = () => {
  const { auth, firebaseInitialized, loading: firebaseLoading, sesionCerrada } = useFirebase();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [usuario, setUsuario] = useState('');
  const [clave, setClave] = useState('');

  // Mostrar loading si Firebase aún no está inicializado
  if (firebaseLoading || !firebaseInitialized) {
    return (
      <div className="d-flex justify-content-center align-items-center" style={{ minHeight: '100vh', backgroundColor: '#FAFBFF' }}>
        <div className="text-center">
          <div className="spinner-border text-primary" role="status">
            <span className="visually-hidden">Cargando...</span>
          </div>
          <p className="mt-3 text-muted">Inicializando Firebase...</p>
        </div>
      </div>
    );
  }

  const handleGoogleLogin = async () => {
    setLoading(true);
    setError('');

    try {
      const provider = new GoogleAuthProvider();
      const result = await signInWithPopup(auth, provider);
      console.log('✅ Login exitoso con Google:', result.user.displayName);
    } catch (error) {
      console.error('❌ Error en login con Google:', error);
      setError('Error al iniciar sesión con Google: ' + error.message);
    } finally {
      setLoading(false);
    }
  };

  // Usuario sin @ -> mail del equipo (el mismo que arma el servidor al crear la persona).
  const handleClave = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    try {
      await signInWithEmailAndPassword(auth, mailDeIngreso(usuario), clave);
    } catch (err) {
      setError(['auth/invalid-credential', 'auth/wrong-password', 'auth/user-not-found', 'auth/invalid-email'].includes(err.code)
        ? 'Usuario o clave incorrectos.'
        : err.code === 'auth/user-disabled' ? 'Esta cuenta está bloqueada. Hablá con un gerente.' : 'No se pudo ingresar. Probá de nuevo.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="d-flex justify-content-center align-items-center" style={{ minHeight: '100vh', backgroundColor: '#FAFBFF' }}>
      <div className="card p-5" style={{ maxWidth: '400px', width: '100%' }}>
        <div className="text-center mb-4">
          <h2 className="mb-3" style={{ color: '#333' }}>Mi Reparto</h2>
          <p className="text-muted">Ingresá con tu cuenta de Google</p>
        </div>
        
        {sesionCerrada && !error && <div className="alert alert-warning" role="status">Un gerente cerró tu sesión en este aparato. Podés volver a entrar con tu cuenta.</div>}
        {error && (
          <div className="alert alert-danger" role="alert">
            {error}
          </div>
        )}
        
        <div className="d-grid gap-3">
          {/* Botón de Google */}
          <button 
            onClick={handleGoogleLogin}
            disabled={loading}
            className="btn btn-primary d-flex align-items-center justify-content-center gap-3"
            style={{ 
              backgroundColor: '#4285f4', 
              borderColor: '#4285f4',
              padding: '12px',
              fontSize: '16px',
              fontWeight: '500'
            }}
          >
            {loading ? (
              <>
                <span className="spinner-border spinner-border-sm" role="status" aria-hidden="true"></span>
                Conectando...
              </>
            ) : (
              <>
                <svg width="20" height="20" viewBox="0 0 24 24">
                  <path fill="white" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/>
                  <path fill="white" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/>
                  <path fill="white" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"/>
                  <path fill="white" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"/>
                </svg>
                Continuar con Google
              </>
            )}
          </button>
        </div>
        
        <form onSubmit={handleClave} className="d-grid gap-2 mt-4">
          <div className="text-muted text-center" style={{ fontSize: 13 }}>o con tu usuario del equipo</div>
          <input className="form-control" placeholder="Usuario" autoComplete="username" value={usuario} onChange={(e) => setUsuario(e.target.value)} />
          <input className="form-control" type="password" placeholder="Clave" autoComplete="current-password" value={clave} onChange={(e) => setClave(e.target.value)} />
          <button type="submit" className="btn btn-outline-primary" disabled={loading || !usuario.trim() || !clave}>Ingresar</button>
        </form>

        <div className="text-center mt-4">
          <small className="text-muted">
            Solo para el equipo de La Trinidad.
          </small>
        </div>
      </div>
    </div>
  );
};

export default Login;
