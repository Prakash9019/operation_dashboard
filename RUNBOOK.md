# ServicePulse local runbook

Use these commands from the repository root (`operation_dashboard`).

## Start the dashboard for local development

```powershell
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). Keep the terminal open while using the dashboard. Press `Ctrl+C` in that terminal to stop the development server.

## Verify changes

```powershell
npm test
npm run build
```

## Run the production build locally

```powershell
npm run build
npm start
```

Then open [http://localhost:3000](http://localhost:3000). Press `Ctrl+C` to stop the server.

## Troubleshooting

- If `npm` is not recognized, install Node.js with npm, open a new terminal, and retry.
- If port 3000 is already in use, stop the other local server or use the alternate URL Next.js prints in the terminal.
- If dependencies changed or the install is incomplete, run `npm install` again from the repository root.

The dashboard reads the supplied `service-usage.json`; no database, credentials, or environment variables are needed for local startup.
