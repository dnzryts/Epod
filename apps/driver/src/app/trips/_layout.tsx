import { Redirect, Stack } from 'expo-router';
import { useSession } from '../../lib/session';

export default function TripsLayout() {
  const token = useSession((s) => s.token);
  if (!token) return <Redirect href="/login" />;
  return <Stack />;
}
