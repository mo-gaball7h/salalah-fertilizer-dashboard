import type { FirebaseOptions } from 'firebase/app';

// Fill these values from Firebase Console → Project settings → Your apps.
// The Firebase Web config identifies the project; Firestore rules protect its data.
export const environment = {
  production: false,
  firebase: {
    apiKey: 'AIzaSyDE9ImZ7zU_uGIGdfS9lH59yIl5-kLBbPw',
    authDomain: 'salalah-fertilizer-dashb-4c0a8.firebaseapp.com',
    projectId: 'salalah-fertilizer-dashb-4c0a8',
    storageBucket: 'salalah-fertilizer-dashb-4c0a8.firebasestorage.app',
    messagingSenderId: '85448176982',
    appId: '1:85448176982:web:bae2997abbb408cbc292f7',
  } satisfies FirebaseOptions,
};

export const firebaseConfigured = Boolean(environment.firebase.apiKey && environment.firebase.projectId && environment.firebase.appId);
