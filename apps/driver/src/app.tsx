import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { ApiError } from '@eul/api-client';
import { restoreSession, setupHttp, useSession } from '@/auth/session';
import { LoginScreen } from '@/auth/login-screen';
import { HomeScreen } from '@/home/home-screen';
import { OfferScreen } from '@/offers/offer-screen';
import { HistoryScreen } from '@/rides/history-screen';
import { RideScreen } from '@/rides/ride-screen';
import { navigate, useRoute } from '@/shared/router';

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 15_000,
      // 401/403/404 never get better by retrying.
      retry: (count, error) => !(error instanceof ApiError && error.status < 500) && count < 2,
      refetchOnWindowFocus: true,
    },
  },
});

setupHttp(() => queryClient.clear());

export function App() {
  const signedIn = useSession((s) => s.accessToken !== null);
  const [restored, setRestored] = useState(false);

  useEffect(() => {
    void restoreSession().finally(() => setRestored(true));
  }, []);

  // A push arrived (or was tapped): reload all data. Push only signals; the API has the facts.
  useEffect(() => {
    if (!('serviceWorker' in navigator)) return;
    const onMessage = (e: MessageEvent<{ type?: string; url?: string }>) => {
      if (e.data?.type === 'push' || e.data?.type === 'open') void queryClient.invalidateQueries();
      if (e.data?.type === 'open' && e.data.url?.startsWith('/')) navigate(e.data.url);
    };
    navigator.serviceWorker.addEventListener('message', onMessage);
    return () => navigator.serviceWorker.removeEventListener('message', onMessage);
  }, []);

  if (!restored) {
    return <div className="flex min-h-screen items-center justify-center" aria-busy="true" />;
  }
  return <QueryClientProvider client={queryClient}>{signedIn ? <Screens /> : <LoginScreen />}</QueryClientProvider>;
}

function Screens() {
  const route = useRoute();
  switch (route.name) {
    case 'offer':
      return <OfferScreen id={route.id} />;
    case 'ride':
      return <RideScreen id={route.id} />;
    case 'history':
      return <HistoryScreen />;
    default:
      return <HomeScreen />;
  }
}
