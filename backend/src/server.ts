import express from "express";
import pool from "./config/db.ts";
import authRouter from "./router/authRouter.ts";
import projectRouter from "./router/projectRouter.ts";
import endpointRouter from "./router/endpointRouter.ts";
import eventRouter from "./router/eventRouter.ts";
import deliveryRouter from "./router/deliveryRouter.ts";
import cors from "cors";

const app = express();

const PORT = process.env.PORT || 5000;

app.use(
  cors({
    origin: "http://localhost:3000",
    credentials: true,
  }),
);

app.use(express.json());
app.use(express.urlencoded({ extended: true }));

app.get("/health", async (_req, res) => {
  try {
    await pool.query("SELECT 1");
    res.status(200).json({ ok: true, db: "connected" });
  } catch {
    res.status(503).json({ ok: false, db: "disconnected" });
  }
});

app.use("/api/auth", authRouter);
app.use("/api/projects", projectRouter);
app.use("/v1/endpoints", endpointRouter);
app.use("/v1/events", eventRouter);
app.use("/v1/deliveries", deliveryRouter);

app.listen(PORT, () => {
  console.log(`Server Listening to PORT: ${PORT}`);
});
