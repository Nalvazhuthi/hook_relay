import "express";

declare global {
  namespace Express {
    interface Request {
      user?: {
        id: number;
        name: string;
        email: string;
        email_verified_at?: Date | null;
      };
      projectId?: string;
      /** The exact JSON text received. Only set on event and Test Inbox requests. */
      rawBody?: string;
    }
  }
}
