import { StyleSheet } from 'react-native';

export const colors = {
  primary: '#208AEF',
  text: '#11181C',
  muted: '#687076',
  border: '#E3E7EA',
  danger: '#D93036',
  bg: '#FFFFFF',
};

export const ui = StyleSheet.create({
  screen: { flex: 1, padding: 16, gap: 12, backgroundColor: colors.bg },
  h1: { fontSize: 24, fontWeight: '700', color: colors.text },
  label: { fontSize: 14, color: colors.muted },
  input: { borderWidth: 1, borderColor: colors.border, borderRadius: 8, padding: 12, fontSize: 18 },
  button: { backgroundColor: colors.primary, borderRadius: 8, padding: 14, alignItems: 'center' },
  buttonText: { color: '#fff', fontSize: 16, fontWeight: '600' },
  card: { borderWidth: 1, borderColor: colors.border, borderRadius: 10, padding: 14, gap: 4 },
  cardTitle: { fontSize: 17, fontWeight: '600', color: colors.text },
  error: { color: colors.danger },
});
