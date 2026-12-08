import { router } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { LoginResponse, TenantChoice } from '@epod/shared';
import { api } from '../lib/api';
import { useSession } from '../lib/session';
import { ui } from '../lib/ui';

/**
 * Phone + OTP login. A driver who belongs to several companies (contract
 * drivers) picks one after the code is verified.
 */
export default function Login() {
  const { t } = useTranslation();
  const signIn = useSession((s) => s.signIn);
  const [phone, setPhone] = useState('+84');
  const [code, setCode] = useState('');
  const [step, setStep] = useState<'phone' | 'code' | 'tenant'>('phone');
  const [tenants, setTenants] = useState<TenantChoice[]>([]);
  const [selectionToken, setSelectionToken] = useState<string>();
  const [devCode, setDevCode] = useState<string>();
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);

  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    setError(undefined);
    try {
      await fn();
    } catch (e) {
      setError(t('common.error', { message: (e as Error).message }));
    } finally {
      setBusy(false);
    }
  };

  const sendCode = () =>
    run(async () => {
      const res = await api.requestOtp(phone.trim());
      setDevCode(res.devCode);
      setStep('code');
    });

  const finish = async (res: LoginResponse) => {
    if (res.status === 'choose_tenant') {
      setTenants(res.tenants);
      setSelectionToken(res.selectionToken);
      setStep('tenant');
      return;
    }
    await signIn(res.accessToken, res.tenant);
    router.replace('/trips');
  };

  const verify = () => run(async () => finish(await api.verifyOtp(phone.trim(), code)));
  const pickTenant = (tenantId: string) =>
    run(async () => finish(await api.selectTenant(selectionToken!, tenantId)));

  return (
    <SafeAreaView style={ui.screen}>
      <Text style={ui.h1}>Epod · {t('login.title')}</Text>

      {step === 'phone' && (
        <View style={{ gap: 12 }}>
          <Text style={ui.label}>{t('login.phone')}</Text>
          <TextInput style={ui.input} value={phone} onChangeText={setPhone} keyboardType="phone-pad" autoFocus />
          <Pressable style={ui.button} onPress={sendCode} disabled={busy}>
            <Text style={ui.buttonText}>{t('login.sendCode')}</Text>
          </Pressable>
        </View>
      )}

      {step === 'code' && (
        <View style={{ gap: 12 }}>
          <Text style={ui.label}>{t('login.code')}</Text>
          <TextInput style={ui.input} value={code} onChangeText={setCode} keyboardType="number-pad" maxLength={6} autoFocus />
          {devCode && <Text style={ui.label}>{t('login.devCode', { code: devCode })}</Text>}
          <Pressable style={ui.button} onPress={() => verify()} disabled={busy || code.length !== 6}>
            <Text style={ui.buttonText}>{t('login.verify')}</Text>
          </Pressable>
        </View>
      )}

      {step === 'tenant' && (
        <View style={{ gap: 12 }}>
          <Text style={ui.label}>{t('login.chooseTenant')}</Text>
          {tenants.map((tn) => (
            <Pressable key={tn.tenantId} style={ui.card} onPress={() => pickTenant(tn.tenantId)} disabled={busy}>
              <Text style={ui.cardTitle}>{tn.tenantName}</Text>
              <Text style={ui.label}>{tn.role}</Text>
            </Pressable>
          ))}
        </View>
      )}

      {error && <Text style={ui.error}>{error}</Text>}
    </SafeAreaView>
  );
}
