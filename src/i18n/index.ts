import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import AsyncStorage from '@react-native-async-storage/async-storage';
import en from './en.json';
import bn from './bn.json';

const LANGUAGE_KEY = '@app_language';
const hi = {
  drawer: {
    sections: {
      dashboard: 'डैशबोर्ड',
      parties: 'पार्टी',
      inventory: 'इन्वेंटरी',
      sales: 'सेल्स',
      purchase: 'परचेज',
      expense: 'खर्च',
      cash_bank: 'कैश और बैंक',
      reports: 'रिपोर्ट्स',
      business_dashboard: 'बिजनेस डैशबोर्ड',
      utilities: 'यूटिलिटीज',
      settings: 'सेटिंग्स',
      help_support: 'हेल्प सपोर्ट',
    },
    items: {
      company_settings: 'कंपनी सेटिंग्स',
      invoice_settings: 'इनवॉइस सेटिंग्स',
      tax_settings: 'टैक्स सेटिंग्स',
      user_roles: 'यूजर रोल्स',
      printer_setup: 'प्रिंटर सेटअप',
      theme_settings: 'थीम सेटिंग्स',
      language: 'भाषा',
    },
  },
};
const ar = {
  drawer: {
    sections: {
      dashboard: 'لوحة التحكم',
      parties: 'الأطراف',
      inventory: 'المخزون',
      sales: 'المبيعات',
      purchase: 'المشتريات',
      expense: 'المصروفات',
      cash_bank: 'النقد والبنك',
      reports: 'التقارير',
      business_dashboard: 'لوحة الأعمال',
      utilities: 'الأدوات',
      settings: 'الإعدادات',
      help_support: 'الدعم',
    },
    items: {
      company_settings: 'إعدادات الشركة',
      invoice_settings: 'إعدادات الفاتورة',
      tax_settings: 'إعدادات الضريبة',
      user_roles: 'أدوار المستخدمين',
      printer_setup: 'إعداد الطابعة',
      theme_settings: 'إعدادات المظهر',
      language: 'اللغة',
    },
  },
};

const languageDetector: any = {
  type: 'languageDetector',
  async: true,
  detect: async (callback: (lang: string) => void) => {
    const savedDataJSON = await AsyncStorage.getItem(LANGUAGE_KEY);
    const lng = savedDataJSON ? savedDataJSON : 'en';
    callback(lng);
  },
  init: () => {},
  cacheUserLanguage: async (lng: string) => {
    await AsyncStorage.setItem(LANGUAGE_KEY, lng);
  },
};

i18n
  .use(languageDetector)
  .use(initReactI18next)
  .init({
    fallbackLng: 'en',
    resources: {
      en: { translation: en },
      bn: { translation: bn },
      hi: { translation: hi },
      ar: { translation: ar },
    },
    interpolation: {
      escapeValue: false,
    },
  });

export default i18n;
