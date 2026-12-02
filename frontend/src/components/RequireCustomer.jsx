import { Navigate, useLocation } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import { PageLoader } from './ui';

export default function RequireCustomer({ children }) {
  const { user } = useApp();
  const loc = useLocation();
  if (user === undefined) return <PageLoader />;
  if (!user) return <Navigate to={`/masuk?next=${encodeURIComponent(loc.pathname)}`} replace />;
  if (user.role === 'admin') return <Navigate to="/pengelola" replace />;
  return children;
}
