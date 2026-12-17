import type { HandicapEntry, PlayerProfile, User } from "../../types/player";
import type { Course, Round, Shot } from "../../types/rounds";
import type {
  DrillAttempt,
  PracticeItem,
  PracticeSession,
  SwingFinding,
  SwingMeasurement,
  SwingSession,
} from "../../types/practice";
import type { PoseModel } from "../golf/pose";
import type { Feedback } from "../feedback";
import type { PersonalDrill } from "../practice/personal-drill";
import { demoData, DEMO_USER_ID } from "../seed/demo-player";

/**
 * Mutable in-memory copy of the demo dataset.
 *
 * ponytail: process-local and non-durable, which is exactly what demo mode
 * needs - a restart gives everyone a clean, identical demo. Configure Supabase
 * and none of this module is reachable.
 */
export type DemoStore = {
  user: User;
  profile: PlayerProfile;
  handicapHistory: HandicapEntry[];
  courses: Course[];
  rounds: Round[];
  shots: Shot[];
  practiceSessions: PracticeSession[];
  practiceItems: PracticeItem[];
  drillAttempts: DrillAttempt[];
  swingSessions: SwingSession[];
  swingFindings: SwingFinding[];
  swingMeasurements: SwingMeasurement[];
  /** 3D swing models by swing id. */
  swingModels: Record<string, PoseModel>;
  practiceDrillPriorities: string[];
  /** The demo player's answer to AI coaching; null until asked, like a new account. */
  aiConsent: boolean | null;
  /** The demo player's simple-view choice; null follows their experience level. */
  simpleView?: boolean | null;
  feedback: Feedback[];
  personalDrills: PersonalDrill[];
  /** When each personal drill was written or changed, for the month's count. */
  personalDrillUses: string[];
};

declare global {
  // eslint-disable-next-line no-var
  var __golfDemoStore: DemoStore | undefined;
}

function create(): DemoStore {
  const data = demoData();
  return {
    user: data.user,
    profile: data.profile,
    handicapHistory: [...data.handicapHistory],
    courses: [...data.courses],
    rounds: [...data.rounds],
    shots: [...data.shots],
    practiceSessions: [...data.practiceSessions],
    practiceItems: [...data.practiceItems],
    drillAttempts: [...data.drillAttempts],
    swingSessions: [...data.swingSessions],
    swingFindings: [...data.swingFindings],
    swingMeasurements: [...data.swingMeasurements],
    swingModels: {},
    practiceDrillPriorities: [],
    aiConsent: null,
    feedback: [],
    personalDrills: [],
    personalDrillUses: [],
  };
}

/** Survives dev-server hot reloads so edits made in the demo do not vanish. */
export function store(): DemoStore {
  if (!globalThis.__golfDemoStore) globalThis.__golfDemoStore = create();
  return globalThis.__golfDemoStore;
}

export function resetDemoStore(): void {
  globalThis.__golfDemoStore = create();
}

export { DEMO_USER_ID };

export function newId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
}
