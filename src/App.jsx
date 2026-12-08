import React, { lazy, Suspense } from 'react';
import { BrowserRouter, Routes, Route } from 'react-router-dom';
import Navbar from './components/Navbar';
import Home from './pages/Home';
import { ProductProvider } from './context/ProductContext';
import { SettingsProvider } from './context/SettingsContext';
import { CartProvider } from './context/CartContext';
import { useCart } from './context/CartContextCore';
const CartDrawer = lazy(() => import('./components/CartDrawer'));
const CheckoutModal = lazy(() => import('./components/CheckoutModal'));
const AdminDashboard = lazy(() => import('./pages/AdminDashboard'));
const Login = lazy(() => import('./pages/Login'));
import { AuthProvider } from './context/AuthContext';
import ProtectedRoute from './components/ProtectedRoute';


// Safety component to prevent white screen of death
class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error: error };
  }

  componentDidCatch(error, errorInfo) {
    console.error("App Crash caught by ErrorBoundary:", error, errorInfo);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div style={{ padding: '40px', textAlign: 'center', fontFamily: 'sans-serif' }}>
          <h2 style={{ color: '#e53e3e' }}>¡Oops! Algo salió mal 🍰</h2>
          <p>La aplicación encontró un error:</p>
          <code style={{
            display: 'block',
            padding: '10px',
            background: '#fff5f5',
            border: '1px solid #feb2b2',
            borderRadius: '4px',
            margin: '20px auto',
            maxWidth: '80%',
            overflowX: 'auto',
            textAlign: 'left'
          }}>
            {this.state.error ? this.state.error.toString() : 'Error desconocido'}
          </code>
          <button
            className="btn btn-primary"
            onClick={() => {
              localStorage.clear();
              window.location.href = '/';
            }}
            style={{ marginTop: '20px' }}
          >
            Reiniciar Tienda (Limpiar Datos)
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

function StoreOverlays() {
  const { isCartOpen, isCheckoutOpen } = useCart();
  return <Suspense fallback={null}>
    {isCartOpen && <CartDrawer />}
    {isCheckoutOpen && <CheckoutModal />}
  </Suspense>;
}

function App() {
  return (
    <ErrorBoundary>
      <BrowserRouter>
        <AuthProvider>
          <SettingsProvider>
            <ProductProvider>
              <CartProvider>
                <div className="app-wrapper" style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column' }}>
                  <Navbar />
                  <main style={{ flex: 1 }}>
                    <Suspense fallback={<p style={{ textAlign: 'center', padding: '40px' }}>Cargando...</p>}>
                    <Routes>
                      <Route path="/" element={<Home />} />
                      <Route path="/admin" element={<Login />} />
                      <Route
                        path="/admin-panel"
                        element={
                          <ProtectedRoute>
                            <AdminDashboard />
                          </ProtectedRoute>
                        }
                      />
                      <Route
                        path="*"
                        element={
                          <div style={{ padding: '80px 20px', textAlign: 'center', fontFamily: 'var(--font-body)' }}>
                            <h2 style={{ fontSize: '2rem', marginBottom: '10px' }}>Página no encontrada 🍰</h2>
                            <p style={{ color: '#666', marginBottom: '24px' }}>La página que buscas no existe o fue movida.</p>
                            <a href="/" className="btn btn-primary" style={{ textDecoration: 'none' }}>Volver al inicio</a>
                          </div>
                        }
                      />
                    </Routes>
                    </Suspense>
                  </main>

                  <footer style={{
                    textAlign: 'center',
                    padding: '20px',
                    color: '#999',
                    fontSize: '0.9rem',
                    borderTop: '1px solid #eee'
                  }}>
                    © {new Date().getFullYear()} Tu Punto Dulce
                  </footer>

                  {/* Global components */}
                  <StoreOverlays />
                </div>
              </CartProvider>
            </ProductProvider>
          </SettingsProvider>
        </AuthProvider>
      </BrowserRouter>
    </ErrorBoundary>
  );
}

export default App;
