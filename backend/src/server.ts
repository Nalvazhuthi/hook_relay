import app from "./app.ts";
import { assertRequiredConfig } from "./config/env.ts";

assertRequiredConfig();

const PORT = process.env.PORT || 5000;

app.listen(PORT, () => {
  console.log(`Server Listening to PORT: ${PORT}`);
});
