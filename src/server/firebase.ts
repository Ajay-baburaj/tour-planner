import { applicationDefault, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';

export function firebaseServer() {
  const projectId = process.env.TOUR_FIREBASE_PROJECT_ID;
  if (!projectId) throw new Error('TOUR_FIREBASE_PROJECT_ID is required.');
  const app = getApps().find(app => app.name === 'tour-planner') ?? initializeApp({
    projectId,
    ...(process.env.FIREBASE_AUTH_EMULATOR_HOST ? {} : { credential: applicationDefault() }),
  }, 'tour-planner');
  return { auth: getAuth(app), db: getFirestore(app) };
}
