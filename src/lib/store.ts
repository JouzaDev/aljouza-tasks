import fs from 'fs';
import path from 'path';
import {
  Task,
  Goal,
  Project,
  Partner,
  ActivityLog,
  Profile,
  ClientService,
  ClientInquiry,
  Invoice,
  TrainingEvent,
  TaxSellerProfile,
  TaxInvoice,
} from './types/database';
import {
  INITIAL_PROFILES,
  INITIAL_CLIENT_SERVICES,
  INITIAL_CLIENT_INQUIRIES,
  INITIAL_INVOICES,
  INITIAL_TRAINING_EVENTS,
  INITIAL_TAX_SELLER_PROFILES,
  INITIAL_TAX_INVOICES,
} from './supabase/mock-data';

export interface DataStore {
  tasks: Task[];
  goals: Goal[];
  projects: Project[];
  partners: Partner[];
  logs: ActivityLog[];
  profiles: (Profile & { password?: string })[];
  client_services: ClientService[];
  client_inquiries: ClientInquiry[];
  invoices: Invoice[];
  training_events: TrainingEvent[];
  tax_seller_profiles: TaxSellerProfile[];
  tax_invoices: TaxInvoice[];
}

const DATA_DIR = path.join(process.cwd(), 'data');
const STORE_FILE = path.join(DATA_DIR, 'store.json');

function getDefaultStore(): DataStore {
  return {
    tasks: [],
    goals: [],
    projects: [],
    partners: [],
    logs: [],
    profiles: [...INITIAL_PROFILES],
    client_services: [...INITIAL_CLIENT_SERVICES],
    client_inquiries: [...INITIAL_CLIENT_INQUIRIES],
    invoices: [...INITIAL_INVOICES],
    training_events: [...INITIAL_TRAINING_EVENTS],
    tax_seller_profiles: [...INITIAL_TAX_SELLER_PROFILES],
    tax_invoices: [...INITIAL_TAX_INVOICES],
  };
}

export function readStore(): DataStore {
  try {
    if (!fs.existsSync(STORE_FILE)) {
      const defaultStore = getDefaultStore();
      writeStore(defaultStore);
      return defaultStore;
    }
    const raw = fs.readFileSync(STORE_FILE, 'utf-8');
    const parsed = JSON.parse(raw);
    return {
      tasks: Array.isArray(parsed.tasks) ? parsed.tasks : [],
      goals: Array.isArray(parsed.goals) ? parsed.goals : [],
      projects: Array.isArray(parsed.projects) ? parsed.projects : [],
      partners: Array.isArray(parsed.partners) ? parsed.partners : [],
      logs: Array.isArray(parsed.logs) ? parsed.logs : [],
      profiles:
        Array.isArray(parsed.profiles) && parsed.profiles.length > 0
          ? parsed.profiles
          : [...INITIAL_PROFILES],
      client_services:
        Array.isArray(parsed.client_services) && parsed.client_services.length > 0
          ? parsed.client_services
          : [...INITIAL_CLIENT_SERVICES],
      client_inquiries:
        Array.isArray(parsed.client_inquiries) && parsed.client_inquiries.length > 0
          ? parsed.client_inquiries
          : [...INITIAL_CLIENT_INQUIRIES],
      invoices:
        Array.isArray(parsed.invoices)
          ? parsed.invoices
          : [...INITIAL_INVOICES],
      training_events:
        Array.isArray(parsed.training_events)
          ? parsed.training_events
          : [...INITIAL_TRAINING_EVENTS],
      tax_seller_profiles:
        Array.isArray(parsed.tax_seller_profiles)
          ? parsed.tax_seller_profiles
          : [...INITIAL_TAX_SELLER_PROFILES],
      tax_invoices:
        Array.isArray(parsed.tax_invoices)
          ? parsed.tax_invoices
          : [...INITIAL_TAX_INVOICES],
    };
  } catch (err) {
    console.error('Error reading store file, falling back to default store:', err);
    return getDefaultStore();
  }
}

export function writeStore(store: DataStore): void {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    fs.writeFileSync(STORE_FILE, JSON.stringify(store, null, 2), 'utf-8');
  } catch (err) {
    console.error('Error writing store file:', err);
  }
}
