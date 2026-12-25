import express, { urlencoded } from "express";
import authRouter from "./router/authRouter.ts";

const app = express();

const PORT = process.env.PORT || 5000;

app.use(express.json());
app.use(express.urlencoded({ extended: true }));

app.use("/api/auth", authRouter);

app.listen(PORT, () => {
  console.log(`Server Listening to PORT: ${PORT}`);
});
