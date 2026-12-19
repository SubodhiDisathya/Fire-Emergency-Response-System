# GeoResQ Kaduwela Fire Incident Reporting System

## Run (VS Code)
1. Install Node.js (v16+): https://nodejs.org
2. VS Code: File > Open Folder > `fire-system`
3. Terminal (Ctrl + `): `node server.js` (starts on port 3104 by default)
4. Open in browser:
   - User home  -> http://localhost:3104/
   - Report fire -> http://localhost:3104/report.html
   - Public map -> http://localhost:3104/live-map.html
   - Separate admin/driver dashboard -> http://localhost:3104/admin (demo password: admin123)

## Quick launch (Windows)
- Run `start.bat` from the `fire-system` folder to start the server on port 3104 and open Chrome (or the default browser if Chrome is not installed in a standard location).
- In PowerShell: `cd D:\Fire\fire-system`, then `.\start.bat`. Keep the minimized server window open while using the app.

## Change the admin password
Windows PowerShell: `$env:ADMIN_PASSWORD="yourpassword"; node server.js`
Windows cmd: `set ADMIN_PASSWORD=yourpassword && node server.js`
Linux/Mac: `ADMIN_PASSWORD=yourpassword node server.js`

## Files
- server.js - backend (reports saved in data.json; Kaduwela area is enforced server-side)
- public/index.html - user home page
- public/report.html - user incident reporting form with GPS/map location selection
- public/live-map.html - public map with incident locations (no reporter contact details)
- public/admin.html - separate admin/driver dashboard, reports, route map, and stations
- public/js/common.js - approximate Kaduwela service-area boundary and fire-station locations
- public/images/home-fire-response.png - illustrative user-provided fire-response image

## Notes
- GPS works on HTTPS or localhost. Users can select the location directly on the map if GPS is unavailable.
- Leaflet maps require an internet connection to load the map library and OpenStreetMap tiles.
- The Kaduwela map box is an approximate placeholder, not an official municipal boundary. Fire-station locations come from the supplied spreadsheet and must be confirmed with local responders before use.
- The dashboard route is illustrative only; it is not a real road route or dispatch service.
- The fire-engine animation is a visual demo only; it does not send a vehicle or notify emergency services.
- The default admin password is for local demonstration only. Set `ADMIN_PASSWORD` before exposing this app to a network.
- Hero image is user-provided and illustrative; it does not depict a Kaduwela incident.
- Map tiles and data: © OpenStreetMap contributors.
