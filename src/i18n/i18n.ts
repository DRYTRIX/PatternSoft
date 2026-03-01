import i18n from 'i18next'
import { initReactI18next } from 'react-i18next'

const resources = {
  en: {
    translation: {
      app: { name: 'PatternSoft' },
      settings: { title: 'Settings', language: 'Language' },
      common: { close: 'Close', cancel: 'Cancel', save: 'Save', next: 'Next', back: 'Back', done: 'Done', export: 'Export', print: 'Print', dismiss: 'Dismiss' },
      welcome: {
        title: 'Welcome to PatternSoft',
        subtitle: 'Design and adapt sewing patterns: parametric drafts from your measurements, visual drawing with grading, or quick shapes from generators.',
        createFirst: 'Create your first pattern',
        openProjects: 'Open from Projects',
        trySample: 'Try a sample project',
      },
      help: {
        firstPatternTutorial: 'Start first-pattern tutorial',
      },
    },
  },
  nl: {
    translation: {
      app: { name: 'PatternSoft' },
      settings: { title: 'Instellingen', language: 'Taal' },
      common: { close: 'Sluiten', cancel: 'Annuleren', save: 'Opslaan', next: 'Volgende', back: 'Terug', done: 'Klaar', export: 'Exporteren', print: 'Afdrukken', dismiss: 'Sluiten' },
      welcome: {
        title: 'Welkom bij PatternSoft',
        subtitle: 'Ontwerp en pas naaipatronen aan: parametrische ontwerpen op basis van je maten, visueel tekenen met graderen, of snelle vormen uit generators.',
        createFirst: 'Maak je eerste patroon',
        openProjects: 'Openen uit Projecten',
        trySample: 'Probeer een voorbeeldproject',
      },
      help: { firstPatternTutorial: 'Start eerste-patroon tutorial' },
    },
  },
  de: {
    translation: {
      app: { name: 'PatternSoft' },
      settings: { title: 'Einstellungen', language: 'Sprache' },
      common: { close: 'Schließen', cancel: 'Abbrechen', save: 'Speichern', next: 'Weiter', back: 'Zurück', done: 'Fertig', export: 'Exportieren', print: 'Drucken', dismiss: 'Schließen' },
      welcome: {
        title: 'Willkommen bei PatternSoft',
        subtitle: 'Nähschnitte entwerfen und anpassen: parametrische Entwürfe aus deinen Maßen, visuelles Zeichnen mit Gradierung oder schnelle Formen aus Generatoren.',
        createFirst: 'Dein erstes Schnittmuster erstellen',
        openProjects: 'Aus Projekten öffnen',
        trySample: 'Beispielprojekt ausprobieren',
      },
      help: { firstPatternTutorial: 'Erstes-Schnittmuster-Tutorial starten' },
    },
  },
  fr: {
    translation: {
      app: { name: 'PatternSoft' },
      settings: { title: 'Paramètres', language: 'Langue' },
      common: { close: 'Fermer', cancel: 'Annuler', save: 'Enregistrer', next: 'Suivant', back: 'Retour', done: 'Terminé', export: 'Exporter', print: 'Imprimer', dismiss: 'Fermer' },
      welcome: {
        title: 'Bienvenue dans PatternSoft',
        subtitle: 'Concevez et adaptez des patrons de couture : patrons paramétriques à partir de vos mesures, dessin visuel avec gradation, ou formes rapides depuis les générateurs.',
        createFirst: 'Créer votre premier patron',
        openProjects: 'Ouvrir depuis les projets',
        trySample: 'Essayer un projet exemple',
      },
      help: { firstPatternTutorial: 'Démarrer le tutoriel premier patron' },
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

