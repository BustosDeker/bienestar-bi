import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { lazy, Suspense } from 'react';
import { createRoot } from 'react-dom/client';
import { createBrowserRouter, Navigate, RouterProvider } from 'react-router-dom';
import Layout from './components/Layout';
import Root from './components/Root';
import { Loading } from './components/ui';
import './i18n';
import './index.css';
import Login from './pages/Login';

const page = (path: string, load: () => Promise<{ default: React.ComponentType }>) => {
  const C = lazy(load);
  return { path, element: <Suspense fallback={<Loading rows={4} />}><C /></Suspense> };
};

const router = createBrowserRouter([
  {
    element: <Root />,
    children: [
      { path: '/login', element: <Login /> },
      {
        element: <Layout />,
        children: [
          page('/', () => import('./pages/Overview')),
          page('/reportes', () => import('./pages/Reports')),
          page('/explorador', () => import('./pages/Explorer')),
          page('/seguimientos', () => import('./pages/FollowUps')),
          page('/recomendaciones', () => import('./pages/Recommendations')),
          page('/drivers', () => import('./pages/Drivers')),
          page('/etl', () => import('./pages/Etl')),
          page('/configuracion', () => import('./pages/Config')),
          page('/sql', () => import('./pages/SqlLab')),
          page('/evidencia', () => import('./pages/Evidence')),
          page('/ajustes', () => import('./pages/Settings')),
          page('/mi', () => import('./pages/student/Results')),
          page('/mi/encuesta', () => import('./pages/student/Survey')),
          page('/mi/registro', () => import('./pages/student/Logs')),
          page('/mi/recomendaciones', () => import('./pages/student/Recs')),
          page('/mi/seguimiento', () => import('./pages/student/FollowUp')),
          { path: '*', element: <Navigate to="/" replace /> },
        ],
      },
    ],
  },
]);

const qc = new QueryClient({ defaultOptions: { queries: { staleTime: 15_000, retry: 1, refetchOnWindowFocus: false } } });
createRoot(document.getElementById('root')!).render(
  <QueryClientProvider client={qc}><RouterProvider router={router} /></QueryClientProvider>,
);
