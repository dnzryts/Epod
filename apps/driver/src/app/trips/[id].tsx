import { useQuery } from '@tanstack/react-query';
import { Stack, useLocalSearchParams } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, FlatList, Text, View } from 'react-native';
import { api } from '../../lib/api';
import { ui } from '../../lib/ui';

function time(iso: string | null) {
  return iso ? new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '';
}

/**
 * Stops of one trip. Next: navigate hand-off, arrive / deliver / fail actions,
 * and POD capture with the offline outbox (phase 1).
 */
export default function TripDetail() {
  const { t } = useTranslation();
  const { id } = useLocalSearchParams<{ id: string }>();
  const trip = useQuery({ queryKey: ['trip', id], queryFn: () => api.trip(id) });

  if (trip.isPending) return <ActivityIndicator style={{ marginTop: 32 }} />;
  if (trip.isError) return <Text style={[ui.screen, ui.error]}>{t('common.error', { message: trip.error.message })}</Text>;

  return (
    <View style={ui.screen}>
      <Stack.Screen options={{ title: t('trip.title', { code: trip.data.code }) }} />
      <FlatList
        data={trip.data.stops}
        keyExtractor={(s) => s.id}
        contentContainerStyle={{ gap: 10 }}
        renderItem={({ item }) => (
          <View style={ui.card}>
            <Text style={ui.cardTitle}>
              {item.sequence}. {item.customerName ?? item.address}
            </Text>
            <Text style={ui.label}>{item.address}</Text>
            <Text style={ui.label}>
              {t(`status.${item.status}`)}
              {item.windowStart ? ` · ${time(item.windowStart)}–${time(item.windowEnd)}` : ''}
            </Text>
          </View>
        )}
      />
    </View>
  );
}
