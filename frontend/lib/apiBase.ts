/** The API's address without "/api", for examples in the docs. */
export const API_BASE = (process.env.NEXT_PUBLIC_API_URL ?? "https://your-hookrelay-api/api").replace(
  /\/api\/?$/,
  "",
);
