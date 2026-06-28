# Amruth Bar Restaurant

## Deployment notes

- This site works as a static GitHub Pages deployment.
- Main pages: index.html, dashboard.html, admin.html, qr-generator.html.
- The app loads menu data from menu.json as a fallback, so the menu appears even when the Node backend is unavailable.
- A 404.html redirect has been added for direct page links.

## Run locally

Install dependencies and start the backend server:

```bash
npm install
npm start
```

Then open `http://localhost:8002` in your browser.

## Backend deployment

The backend server is included in this repo as `server.js`. It provides the following routes:

- `GET /api/menu`
- `POST /api/menu`
- `POST /api/menu/update`
- `POST /api/menu/delete`
- `POST /api/menu/toggle`
- `GET /api/orders`
- `POST /api/orders`
- `POST /api/orders/update`
- `POST /api/orders/clear`
- `GET /api/public-url`
- `GET /api/local-ip`

### Deploy backend separately

1. Deploy the repo root to a Node hosting service such as Render, Railway, Fly, or Heroku.
2. Use `npm install` and `npm start` as the build/start commands.
3. Set the backend base URL in `js/config.js`:

```js
window.API_BASE_URL = 'https://your-backend-host.onrender.com';
```

### Frontend on GitHub Pages

- The frontend can still be served as a static site from GitHub Pages.
- Configure `window.API_BASE_URL` in `js/config.js` to point to the deployed backend.
- If `API_BASE_URL` is empty, the app will use relative `/api/...` paths for local development.

