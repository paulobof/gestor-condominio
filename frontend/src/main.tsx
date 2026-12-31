import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { AuthProvider } from '@/features/auth/AuthProvider';
import { ThemeProvider } from '@/components/theme/ThemeProvider';
import { AppRouter, onRouteChange } from './router';
import { keepAppUpdated } from './pwa/updates';
import { Toaster } from '@/components/ui/sonner';
import './design-system/tokens.css';

keepAppUpdated(onRouteChange);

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
