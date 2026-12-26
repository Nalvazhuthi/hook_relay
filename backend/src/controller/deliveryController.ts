import asyncHandler from "express-async-handler";
import type { Request, Response } from "express";
import pool from "../config/db.ts";

export const replayDelivery = asyncHandler(
  async (req: Request, res: Response) => {
    const { id } = req.params;

    const result = await pool.query(
      `UPDATE deliveries d
       SET status = 'pending',
           attempt_count = 0,
           next_attempt_at = NOW(),
           lease_until = NULL,
           updated_at = NOW()
       FROM events e
       WHERE d.id = $1
         AND d.event_id = e.id
         AND e.project_id = $2
       RETURNING d.id, d.event_id, d.endpoint_id, d.status, d.attempt_count, d.next_attempt_at`,
      [id, req.projectId],
    );

    if (result.rows.length === 0) {
      res.status(404).json({ message: "Delivery not found" });
      return;
    }

    res.status(200).json({
      message: "Delivery queued for replay",
      delivery: result.rows[0],
    });
  },
);
