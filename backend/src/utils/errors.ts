/** An error whose message is safe to show to API clients. */
export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly field?: string;
  readonly details?: Record<string, unknown>;

  constructor(
    status: number,
    code: string,
    message: string,
    options: { field?: string; details?: Record<string, unknown> } = {},
  ) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.field = options.field;
    this.details = options.details;
  }
}

export const invalid = (field: string, message: string) =>
  new ApiError(400, "invalid_request", message, { field });

export const notFound = (what: string) =>
  new ApiError(404, "not_found", `${what} not found`);
