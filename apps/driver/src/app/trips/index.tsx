import { useQuery } from '@tanstack/react-query';
import { Link, Stack } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, FlatList, Pressable, RefreshControl, Text, View } from 'react-native';
import { api } from '../../lib/api';
import { useSession } from '../../lib/session';
import { ui } from '../../lib/ui';

function today() {
  // Local date on the device; the API stores trip dates per depot time zone.
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export default function Trips() {
  const { t } = useTranslation();
  const { tenant, signOut } = useSession();
  const trips = useQuery({ queryKey: ['trips', today()], queryFn: () => api.trips(today()) });

  return (
    <View style={ui.screen}>
      <Stack.Screen
        options={{
          title: t('trips.title'),
          headerRight: () => (
            <Pressable onPress={signOut}>
              <Text style={ui.label}>{t('common.signOut')}</Text>
            </Pressable>
          ),
        }}
      />
      <Text style={ui.label}>{tenant?.tenantName}</Text>
      {trips.isPending ? (
        <ActivityIndicator />
      ) : trips.isError ? (
        <Text style={ui.error}>{t('common.error', { message: trips.error.message })}</Text>
      ) : (
        <FlatList
          data={trips.data}
          keyExtractor={(trip) => trip.id}
          contentContainerStyle={{ gap: 10 }}
          refreshControl={<RefreshControl refreshing={trips.isFetching} onRefresh={() => void trips.refetch()} />}
          ListEmptyComponent={<Text style={ui.label}>{t('trips.empty')}</Text>}
          renderItem={({ item }) => (
            <Link href={{ pathname: '/trips/[id]', params: { id: item.id } }} asChild>
              <Pressable style={ui.card}>
                <Text style={ui.cardTitle}>{item.code}</Text>
                <Text style={ui.label}>
                  {t(`status.${item.status}`)} · {t('trips.stops', { count: item.stopCount })}
                </Text>
              </Pressable>
            </Link>
          )}
        />
      )}
    </View>
  );
}
