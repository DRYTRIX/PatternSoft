import { initI18n } from './i18n'

// The language loads first: some of the app's text is worked out when its modules load.
void initI18n().finally(() => import('./bootstrap'))
