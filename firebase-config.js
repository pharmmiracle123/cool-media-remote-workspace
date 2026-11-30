/**
 * 1) Firebase Console -> create a NEW project for Cool Media Remote Workspace
 * 2) Authentication -> Sign-in method -> enable GOOGLE (only provider used)
 * 3) Authentication -> Settings -> Authorized domains -> add your live domain
 * 4) Firestore Database -> create database, then paste firestore.rules
 * 5) Project settings -> Your apps -> Web app -> copy the config below
 */
export const firebaseConfig = {
  apiKey: "PASTE_YOUR_API_KEY",
  authDomain: "PASTE_YOUR_PROJECT.firebaseapp.com",
  projectId: "PASTE_YOUR_PROJECT_ID",
  storageBucket: "PASTE_YOUR_PROJECT.firebasestorage.app",
  messagingSenderId: "PASTE_SENDER_ID",
  appId: "PASTE_APP_ID"
};

/** Primary admin Google account. Must ALSO be set inside firestore.rules (isPrimaryAdmin). */
export const ADMIN_EMAIL = "YOUR_ADMIN_GMAIL@gmail.com";
