import i18n from 'i18next'
import { initReactI18next } from 'react-i18next'

const resources = {
  en: {
    translation: {
      app: {
        name: 'PatternSoft',
      },
      settings: {
        title: 'Settings',
        language: 'Language',
      },
      common: {
        close: 'Close',
        cancel: 'Cancel',
        save: 'Save',
      },
    },
  },
} as const

void i18n
  .use(initReactI18next)
  .init({
    resources,
    lng: 'en',
    fallbackLng: 'en',
    interpolation: { escapeValue: false },
  })

export { i18n }

