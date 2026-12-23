/* =====================================================================
   THE VANISHING HOUR — settings.
   Change the title here and it changes everywhere.
   BACKEND 'firebase' = live online database (every phone shares it).
   BACKEND 'local' = this computer only (tabs sync with each other), for testing.
   ===================================================================== */
const CONFIG = {
  GAME_ID: 'vh-dev-1',
  TITLE: 'The Vanishing Hour',
  EVENT: 'The Ashgrove Gala',
  SEASON: 'Spring 2027',
  /* 'firebase' = the real online database (Nov 18). 'local' = this computer only, for safe testing.
     Since Nov 23 the local test server (localhost) always uses 'local', so tests never touch the real data,
     and the uploaded site always uses 'firebase'. Nothing to switch before uploading. */
  BACKEND: /^(localhost|127\.0\.0\.1)$/.test(location.hostname) ? 'local' : 'firebase',
  /* The Firebase project (set up Nov 18): Realtime Database in us-central1, Anonymous sign-in on,
     rules published. These details are public by design (every Firebase site ships them); the
     rules are what protect the data. */
  FIREBASE: {
    apiKey: 'AIzaSyBdMdtlawXb2ypwtYggIi8QuRcu44C0JMY',
    authDomain: 'vanishing-hour.firebaseapp.com',
    databaseURL: 'https://vanishing-hour-default-rtdb.firebaseio.com',
    projectId: 'vanishing-hour',
    storageBucket: 'vanishing-hour.firebasestorage.app',
    messagingSenderId: '856115224715',
    appId: '1:856115224715:web:377d4f2bae9dbd834df48e'
  },
  /* The invitation and RSVP page (rsvp.html). Placeholders until January. */
  /* Casting by Claude (Dec 13): the RSVP form always offers it; this is when the hourly check-in starts casting.
     Before this date the form and the reply card say casting starts on it, instead of "within the hour". */
  AUTOCAST_FROM: '2027-02-01T00:00:00-05:00',
  /* Dec 23 (Jacob): 40 seats, plus-ones included. Replies after that join an unlimited waitlist, in order, and move
     up by themselves when a seat frees. Once it's full, nobody can add a plus-one (they'd go on the waitlist too). */
  CAP: 40,
  INVITE: {
    DATE: 'A spring evening, 2027 · date to come',
    TIME: 'Doors at 7:00 PM · about two and a half hours',
    PLACE: 'Malcolm Hall',
    DRESS: 'Gala attire, black tie optional',
    RSVP_BY: 'Please reply as soon as you can',
    HOST: 'Your RAs'
  }
};
