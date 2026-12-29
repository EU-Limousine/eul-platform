import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { ApiError } from '@eul/api-client';
import { restoreSession, setupHttp, useSession } from '@/auth/session';
import { LoginScreen } from '@/auth/login-screen';
import { HomeScreen } from '@/home/home-screen';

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
    const onMessage = (e: MessageEvent<{ type?: string }>) => {
      if (e.data?.type === 'push' || e.data?.type === 'open') void queryClient.invalidateQueries();
    };
    navigator.serviceWorker.addEventListener('message', onMessage);
    return () => navigator.serviceWorker.removeEventListener('message', onMessage);
  }, []);

  if (!restored) {
    return <div className="flex min-h-screen items-center justify-center" aria-busy="true" />;
  }
  return <QueryClientProvider client={queryClient}>{signedIn ? <HomeScreen /> : <LoginScreen />}</QueryClientProvider>;
}
