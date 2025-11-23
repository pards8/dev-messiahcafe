# Messiah Cafe — MERN Capstone

Full-stack MERN application for a real-life client "Messiah Cafe" with customer and admin portals, real-time order updates, email verification, and analytics.

## Tech Stack
- Backend: Node.js, Express, MongoDB (Mongoose), Socket.IO, JWT, Nodemailer
- Frontend: React (Vite), React Router, Socket.IO Client, react-chartjs-2

## Features
- Customer registration with email verification; JWT auth
- Dynamic menu with categories (Chaopan, Snack, Platter, Sandwiches, Bilao)
- Bilao builder with price auto-calculation
- Cart, Checkout (address + order type), GCash placeholder
- Real-time order tracking and admin updates via Socket.IO
- Admin dashboard with analytics, orders, menu management, feedbacks, settings
- Opening hours enforcement; disable ordering when closed
- Feedback: star-only after delivery

## Monorepo Structure
- `server/` Express API + Socket.IO + MongoDB
- `client/` React SPA (customer + admin)

## Environment
Copy `.env.example` to `server/.env` and fill values:

```
JWT_SECRET=replace_me
MONGO_URI=mongodb+srv://user:pass@cluster/dbname
EMAIL_HOST=smtp.example.com
EMAIL_PORT=587
EMAIL_USER=your_smtp_user
EMAIL_PASS=your_smtp_pass
CLIENT_URL=http://localhost:5173

# Optional: Facebook Login
# Needed only if you enable Facebook login on the customer app
FACEBOOK_APP_SECRET=your_meta_app_secret
FACEBOOK_APP_ID=your_meta_app_id
FACEBOOK_CALLBACK_URL=http://localhost:5000/auth/facebook/callback
SESSION_SECRET=replace_me_session_secret

Also set in `client/.env` (or via Vite env) the app id:

VITE_FB_APP_ID=your_meta_app_id

Facebook (Passport) Routes
- Start: GET /auth/facebook
- Callback: GET /auth/facebook/callback
	- successRedirect: /dashboard
	- failureRedirect: /login
```

## Install & Run (Windows PowerShell)
```
# From project root
npm install --prefix server
npm install --prefix client

# Seed database (creates default Settings + sample menu)
npm run seed --prefix server

# Start dev servers (API on 5000, client on 5173)
npm run dev
```

If `npm run dev` is not found at root, use:
```
npm install
npm run dev
```

## Notes
- Recommended DB: MongoDB Atlas
- Socket.IO is initialized in `server/src/socket.js` and attached in `server/src/server.js`
- Payment is a placeholder: shows GCash QR and number from Settings

## Scripts
- `server`: `dev` (nodemon), `seed`
- `client`: `dev` (Vite)
- `root`: `dev` runs both via concurrently

---

This is a starter; extend UI and validations as needed.