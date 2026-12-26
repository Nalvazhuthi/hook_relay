import express from "express";
import pool from "./config/db.ts";
import authRouter from "./router/authRouter.ts";
import adminRouter from "./router/adminRouter.ts";
import projectRouter from "./router/projectRouter.ts";
import endpointRouter from "./router/endpointRouter.ts";
import eventRouter from "./router/eventRouter.ts";
import deliveryRouter from "./router/deliveryRouter.ts";
import { receiveInboxWebhook } from "./controller/inboxController.ts";
import { useBodyParsers } from "./middleware/bodyParsers.ts";
import { errorHandler, requestContext, routeNotFound } from "./middleware/errors.ts";
import cors from "cors";

const app = express();

// The number of proxies in front of the API, so rate limits see the real client address.
app.set("trust proxy", Number(process.env.TRUST_PROXY_HOPS || 0));
app.disable("x-powered-by");

const envOrigins = (process.env.CORS_ORIGIN || "")
  .split(",")
  .map((o) => o.trim())
  .filter(Boolean);

const devOrigins =
  process.env.NODE_ENV === "production"
    ? []
    : ["http://localhost:3000", "http://10.212.168.6:3000"];

const allowedOrigins = Array.from(
  new Set(["https://hookrelayv1.vercel.app", ...envOrigins, ...devOrigins]),
);

const corsOptions: cors.CorsOptions = {
  origin: allowedOrigins,
  credentials: true,
  methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
  allowedHeaders: ["Content-Type", "Authorization", "X-Api-Key", "Idempotency-Key"],
  exposedHeaders: ["Retry-After", "X-Request-Id"],
};

app.use(requestContext);
app.use(cors(corsOptions));

useBodyParsers(app);

app.get("/health", async (_req, res) => {
  try {
    await pool.query("SELECT 1");
    res.status(200).json({ ok: true, db: "connected" });
  } catch {
    res.status(503).json({ ok: false, db: "disconnected" });
  }
});

app.use("/api/auth", authRouter);
app.use("/api/admin", adminRouter);
app.use("/api/projects", projectRouter);
app.use("/v1/endpoints", endpointRouter);
app.use("/v1/events", eventRouter);
app.use("/v1/deliveries", deliveryRouter);
app.post("/inbox/:inboxId", receiveInboxWebhook);

app.use(routeNotFound);
app.use(errorHandler);

export default app;
