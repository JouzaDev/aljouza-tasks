import fs from 'fs';
import path from 'path';
import { Task, Goal, Project, Partner, ActivityLog, Profile } from './types/database';
import { INITIAL_PROFILES } from './supabase/mock-data';

export interface DataStore {
  tasks: Task[];
  goals: Goal[];
  projects: Project[];
  partners: Partner[];
  logs: ActivityLog[];
  profiles: (Profile & { password?: string })[];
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
      profiles: Array.isArray(parsed.profiles) && parsed.profiles.length > 0 ? parsed.profiles : [...INITIAL_PROFILES],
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
