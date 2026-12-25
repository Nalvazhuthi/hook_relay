import express, { urlencoded } from "express";
import authRouter from "./router/authRouter.ts";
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

app.use("/api/auth", authRouter);

app.listen(PORT, () => {
  console.log(`Server Listening to PORT: ${PORT}`);
});
