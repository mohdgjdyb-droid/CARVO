import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';
import {
  createAssistantHandler,
  createExplainReportHandler,
  createInspectExteriorHandler,
  createInspectPhotoHandler,
  createScanDocumentHandler,
  createVehicleSpecsHandler,
} from './server/aiHandlers.ts';
import {
  createRateLimiter,
  getSafeErrorMessage,
  sanitizeText,
} from './server/security.ts';
import {
  AuthorizedEnvVehicleProvider,
  lookupVehicleByRegistration,
} from './server/vehicleLookup.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function parsePort(rawPort: string | undefined): number {
  const parsed = Number.parseInt(rawPort || '', 10);
  return Number.isFinite(parsed) && parsed > 0 && parsed <= 65535 ? parsed : 3000;
}

const PORT = parsePort(process.env.PORT);

export function getAiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

export interface CreateAppOptions {
  serveStatic?: boolean;
  distDir?: string;
}

export function createApp(options: CreateAppOptions = {}) {
  const app = express();
  app.set('trust proxy', 1);

  const lookupLimiter = createRateLimiter({
    windowMs: 60_000,
    maxRequests: 30,
    name: 'vehicle lookup',
  });
  const aiLimiter = createRateLimiter({
    windowMs: 60_000,
    maxRequests: 20,
    name: 'AI analysis',
  });

  app.get('/api/health', async (req, res) => {
    const ai = getAiClient();
    const aiConfigured = Boolean(ai);
    const vehicleProviderConfigured =
      new AuthorizedEnvVehicleProvider().isConfigured();

    let aiLiveVerified: boolean | undefined;
    let aiStatusNote: string | undefined;

    if (req.query.verifyAi === 'true') {
      if (!ai) {
        aiLiveVerified = false;
        aiStatusNote = 'GEMINI_API_KEY is not configured.';
      } else {
        try {
          const ping = await ai.interactions.create({
            model: 'gemini-3.5-flash-lite',
            input: 'Reply with OK.',
            store: false,
          });
          aiLiveVerified = Boolean(ping.output_text?.trim());
          aiStatusNote = aiLiveVerified ? 'Connected' : 'Empty response';
        } catch (err: unknown) {
          aiLiveVerified = false;
          aiStatusNote = getSafeErrorMessage(err, 'AI connection check failed.');
        }
      }
    }

    res.json({
      ok: true,
      aiConfigured,
      aiPrimaryModel: 'gemini-4-hydrogen',
      aiFallbackModel: 'gemini-3.5-flash-lite',
      ...(aiLiveVerified !== undefined ? { aiLiveVerified, aiStatusNote } : {}),
      vehicleProviderConfigured,
    });
  });

  app.post(
    '/api/vehicle-lookup',
    lookupLimiter,
    express.json({ limit: '16kb' }),
    async (req, res) => {
      try {
        const body = (req.body || {}) as Record<string, unknown>;
        const rawRegistration = sanitizeText(body.registrationNumber, 32);
        const result = await lookupVehicleByRegistration(rawRegistration);

        if (result.status === 'invalid_format') {
          res.status(400).json(result);
          return;
        }

        res.json(result);
      } catch (err: unknown) {
        const safeMsg = getSafeErrorMessage(
          err,
          'Vehicle data provider could not be reached right now.'
        );
        console.error('Vehicle lookup failed:', safeMsg);
        res.status(502).json({ error: safeMsg });
      }
    }
  );

  // Document Scanner (RC, Insurance, e-Challan)
  app.post(
    '/api/scan-document',
    aiLimiter,
    express.json({ limit: '14mb' }),
    createScanDocumentHandler(getAiClient)
  );

  // Single Photo Inspection
  app.post(
    '/api/inspect-photo',
    aiLimiter,
    express.json({ limit: '12mb' }),
    createInspectPhotoHandler(getAiClient)
  );

  // Multi-angle Exterior Damage Inspection (Front, Back, Left, Right)
  app.post(
    '/api/inspect-exterior',
    aiLimiter,
    express.json({ limit: '24mb' }),
    createInspectExteriorHandler(getAiClient)
  );

  // Indian Vehicle Specs Lookup
  app.post(
    '/api/vehicle-specs',
    aiLimiter,
    express.json({ limit: '16kb' }),
    createVehicleSpecsHandler(getAiClient)
  );

  // Puri Report Samjhein (Hinglish / English AI Verdict)
  app.post(
    '/api/explain-report',
    aiLimiter,
    express.json({ limit: '64kb' }),
    createExplainReportHandler(getAiClient)
  );

  // CARVO AI Expert Assistant
  app.post(
    '/api/assistant',
    aiLimiter,
    express.json({ limit: '64kb' }),
    createAssistantHandler(getAiClient)
  );

  // Ensure unknown /api/* routes always return structured JSON 404 rather than SPA HTML
  app.all('/api/*', (_req, res) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  if (options.serveStatic) {
    const distPath = options.distDir || path.resolve(__dirname, 'dist');
    const indexHtmlPath = path.join(distPath, 'index.html');
    if (!fs.existsSync(indexHtmlPath)) {
      console.error(
        `CARVO production build missing at ${indexHtmlPath}. Run "npm run build" before starting production server.`
      );
    }

    app.use(express.static(distPath));

    // Express 4 SPA fallback for all non-API GET routes
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api/') || req.path === '/api') {
        next();
        return;
      }
      if (!fs.existsSync(indexHtmlPath)) {
        res.status(503).send('Application build not found. Run npm run build first.');
        return;
      }
      res.sendFile(indexHtmlPath);
    });
  }

  app.use(
    (
      err: Error & { status?: number; type?: string },
      _req: express.Request,
      res: express.Response,
      next: express.NextFunction
    ) => {
      if (err?.type === 'entity.too.large' || err?.status === 413) {
        res.status(413).json({
          error: 'Request payload is too large. Please upload smaller images.',
        });
        return;
      }
      if (err instanceof SyntaxError && err.status === 400) {
        res.status(400).json({ error: 'Malformed JSON request body.' });
        return;
      }
      if (res.headersSent) {
        next(err);
        return;
      }
      const safeMsg = getSafeErrorMessage(err, 'Internal server error.');
      console.error('Unhandled server error:', safeMsg);
      res.status(500).json({ error: safeMsg });
    }
  );

  return app;
}

async function startServer() {
  const isProd = process.env.NODE_ENV === 'production';
  const app = createApp({ serveStatic: isProd });

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(
      `CARVO ${isProd ? 'production' : 'development'} server listening on http://0.0.0.0:${PORT}`
    );
  });
}

const isDirectExecution =
  process.argv[1] &&
  path.resolve(process.argv[1]) === path.resolve(__filename);

if (isDirectExecution) {
  startServer();
}
