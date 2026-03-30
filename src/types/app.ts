// AUTOMATICALLY GENERATED TYPES - DO NOT EDIT

export type LookupValue = { key: string; label: string };
export type GeoLocation = { lat: number; long: number; info?: string };

export interface RegulatorienVerwaltung {
  record_id: string;
  createdat: string;
  updatedat: string | null;
  fields: {
    titel?: string;
    kategorie?: LookupValue;
    geltungsbereich?: string;
    beschreibung?: string;
    rechtsgrundlage?: string;
    gueltig_ab?: string; // Format: YYYY-MM-DD oder ISO String
    gueltig_bis?: string; // Format: YYYY-MM-DD oder ISO String
    berichtspflicht_turnus?: LookupValue;
    status_regulierung?: LookupValue;
    anmerkungen?: string;
  };
}

export const APP_IDS = {
  REGULATORIEN_VERWALTUNG: '69cab709c4cb6fc9007afe38',
} as const;


export const LOOKUP_OPTIONS: Record<string, Record<string, {key: string, label: string}[]>> = {
  'regulatorien_verwaltung': {
    kategorie: [{ key: "environmental", label: "Environmental (Umwelt)" }, { key: "social", label: "Social (Soziales)" }, { key: "governance", label: "Governance (Unternehmensführung)" }, { key: "uebergreifend", label: "Übergreifend" }],
    berichtspflicht_turnus: [{ key: "jaehrlich", label: "Jährlich" }, { key: "halbjaehrlich", label: "Halbjährlich" }, { key: "quartalsweise", label: "Quartalsweise" }, { key: "monatlich", label: "Monatlich" }, { key: "einmalig", label: "Einmalig" }],
    status_regulierung: [{ key: "aktiv", label: "Aktiv" }, { key: "in_vorbereitung", label: "In Vorbereitung" }, { key: "veraltet", label: "Veraltet" }],
  },
};

export const FIELD_TYPES: Record<string, Record<string, string>> = {
  'regulatorien_verwaltung': {
    'titel': 'string/text',
    'kategorie': 'lookup/radio',
    'geltungsbereich': 'string/text',
    'beschreibung': 'string/textarea',
    'rechtsgrundlage': 'string/text',
    'gueltig_ab': 'date/date',
    'gueltig_bis': 'date/date',
    'berichtspflicht_turnus': 'lookup/select',
    'status_regulierung': 'lookup/radio',
    'anmerkungen': 'string/textarea',
  },
};

type StripLookup<T> = {
  [K in keyof T]: T[K] extends LookupValue | undefined ? string | LookupValue | undefined
    : T[K] extends LookupValue[] | undefined ? string[] | LookupValue[] | undefined
    : T[K];
};

// Helper Types for creating new records (lookup fields as plain strings for API)
export type CreateRegulatorienVerwaltung = StripLookup<RegulatorienVerwaltung['fields']>;