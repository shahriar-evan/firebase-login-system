# AuthFlow

Email and Google sign-in with Firebase, plus an account page people can actually manage.

**Live:** https://shahriar-evan.github.io/firebase-login-system/ (choose **Try the demo** to look around without an account)

- Email sign-up with verification, Google sign-in, password reset
- Password strength meter, generator and leak check (only 5 characters of the hash are sent)
- 30-second pause after five wrong passwords, Caps Lock notice
- Security check, 14-day sign-in chart, history with a device filter
- Profile editing, password change, automatic sign-out, data download, account deletion
- A line pattern drawn from each account, light and dark mode, keyboard support

Plain HTML, CSS and JavaScript modules with Firebase Auth and Firestore. No build step.

## Setup for your own Firebase project

1. Replace the config in `backend.js`.
2. In Authentication, turn on Email/Password and Google.
3. In Authentication > Settings > Authorized domains, add the domain you host on. Google sign-in fails without it.
4. In Firestore rules, let signed-in users read, write and delete only `users/{uid}` and `users/{uid}/loginHistory`.
