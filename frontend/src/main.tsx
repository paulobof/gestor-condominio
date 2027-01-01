import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { AuthProvider } from '@/features/auth/AuthProvider';
import { ThemeProvider } from '@/components/theme/ThemeProvider';
import { AppRouter, onRouteChange } from './router';
import { keepAppUpdated } from './pwa/updates';
import { Toaster } from '@/components/ui/sonner';
import { hasPendingRequests } from '@/lib/api';
import { toast } from 'sonner';
import './design-system/tokens.css';

keepAppUpdated({
  onRouteChange,
  isBusy: hasPendingRequests,
  notify: (apply) =>
    toast('Nova versão disponível', {
      id: 'app-update',
      duration: Infinity,
      action: { label: 'Atualizar', onClick: apply },
    }),
});

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ThemeProvider>
      <AuthProvider>
        <AppRouter />
        <Toaster />
      </AuthProvider>
    </ThemeProvider>
  </StrictMode>
);
