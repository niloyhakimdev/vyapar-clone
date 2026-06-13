import AsyncStorage from '@react-native-async-storage/async-storage';

export type StoredSession = {
  token: string | null;
  userId: string;
  companyId: string;
  roleId: string;
  businessName: string;
  phoneNumber: string;
};

const SESSION_KEY = '@hisabghor/session';

export async function saveSession(session: StoredSession) {
  await AsyncStorage.setItem(SESSION_KEY, JSON.stringify(session));
}

export async function getStoredSession() {
  const raw = await AsyncStorage.getItem(SESSION_KEY);
  return raw ? (JSON.parse(raw) as StoredSession) : null;
}

export async function clearStoredSession() {
  await AsyncStorage.removeItem(SESSION_KEY);
}

export async function getStoredToken() {
  return (await getStoredSession())?.token ?? null;
}
