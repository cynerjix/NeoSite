# NeoSite

A retro-styled web app with user accounts, two small games and a webcam gesture lab. It's listed on my resume as **SecureSession**.

![Dashboard with Minesweeper and a 3D town](docs/dashboard.png)

## What it does

- **Accounts:** register, log in and log out. Passwords are hashed with bcrypt, and logins use server-side sessions.
- **Gesture lab:** tracks your hand through the webcam with MediaPipe. Gestures trigger visual effects and can change the pitch of a song.
- **Games:** Minesweeper, plus a 3D town built with Three.js that you walk around with WASD.
- **Mod panel:** a separate login that lists registered users.

<img src="docs/login.png" alt="Login screen" width="420">

## Built with

Node.js, Express, PostgreSQL, bcrypt, MediaPipe Hands, Three.js, Tone.js and plain HTML, CSS and JavaScript.

## Run it

You need [Node.js](https://nodejs.org). Clone this repo, then in its folder:

```bash
npm install
npm start
```

Open http://localhost:3000 and register an account. With no database set, accounts are saved to a local `users.json` file.

### Settings

These are environment variables, and all are optional for running it locally.

| Name | What it's for |
| --- | --- |
| `DATABASE_URL` | PostgreSQL address. Without it, the app uses `users.json` |
| `SESSION_SECRET` | Signs session cookies. Set your own before putting the app online |
| `MOD_USERNAME`, `MOD_PASSWORD` | Mod panel login. It stays off until both are set |

## API

| Method | Route | Who |
| --- | --- | --- |
| POST | `/api/register` | anyone |
| POST | `/api/login` | anyone |
| POST | `/api/logout` | anyone |
| GET | `/api/me` | logged-in users |
| POST | `/api/mod-login` | anyone with the mod login |
| POST | `/api/mod-logout` | anyone |
| GET | `/api/mod/me` | mods |
| GET | `/api/mod/users` | mods |

## How accounts are protected

- Passwords are stored only as bcrypt hashes (cost 12).
- PostgreSQL queries use parameters, so typed text can't run as SQL.
- Usernames are checked without case, so `Neo` and `neo` can't both register.
- Mod routes check the session on the server, not just in the page.
