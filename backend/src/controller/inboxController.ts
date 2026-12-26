import crypto from "node:crypto";
import asyncHandler from "express-async-handler";
import type { Request, Response } from "express";
import pool from "../config/db.ts";
import { publicApiUrl } from "../config/env.ts";
import { decryptSecret, encryptSecret } from "../utils/crypto.ts";
import { generateSigningSecret, matchesSignature } from "../utils/signing.ts";

export const createTestInbox = asyncHandler(
  async (req: Request, res: Response) => {
    const { id: projectId } = req.params;

    const projectCheck = await pool.query(
      "SELECT id FROM projects WHERE id = $1 AND user_id = $2",
      [projectId, req.user?.id],
    );
    if (projectCheck.rows.length === 0) {
      res.status(404).json({ message: "Workspace not found" });
      return;
    }

    const inboxId = `inb_${crypto.randomUUID().slice(0, 12)}`;
    const endpointId = `ep_${crypto.randomUUID()}`;
    const signingSecret = generateSigningSecret();
    const encryptedSecret = encryptSecret(signingSecret);
    const receiverUrl = `${publicApiUrl()}/inbox/${inboxId}`;
    const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);

    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      await client.query(
        `INSERT INTO endpoints (id, project_id, url, encrypted_secret, status, updated_at)
         VALUES ($1, $2, $3, $4, 'active', NOW())`,
        [endpointId, projectId, receiverUrl, encryptedSecret],
      );
      await client.query(
        `INSERT INTO subscriptions (id, endpoint_id, event_type)
         VALUES ($1, $2, 'test.event')`,
        [crypto.randomUUID(), endpointId],
      );
      await client.query(
        `INSERT INTO test_inboxes (id, project_id, endpoint_id, expires_at)
         VALUES ($1, $2, $3, $4::timestamptz)`,
        [inboxId, projectId, endpointId, expiresAt],
      );
      await client.query("COMMIT");
    } catch (err) {
      await client.query("ROLLBACK");
      throw err;
    } finally {
      client.release();
    }

    res.status(201).json({
      inbox: {
        id: inboxId,
        url: receiverUrl,
        expiresAt,
      },
    });
  },
);

export const listTestInboxes = asyncHandler(
  async (req: Request, res: Response) => {
    const { id: projectId } = req.params;

    const result = await pool.query(
      `SELECT ti.id, ti.endpoint_id, ep.url, ti.expires_at, ti.created_at
       FROM test_inboxes ti
       INNER JOIN projects p ON p.id = ti.project_id
       INNER JOIN endpoints ep ON ep.id = ti.endpoint_id
       WHERE p.id = $1 AND p.user_id = $2 AND ti.expires_at > NOW()
       ORDER BY ti.created_at DESC`,
      [projectId, req.user?.id],
    );

    res.status(200).json({ inboxes: result.rows });
  },
);

export const listInboxRequests = asyncHandler(
  async (req: Request, res: Response) => {
    const { id: projectId, inboxId } = req.params;

    const result = await pool.query(
      `SELECT r.id, r.method, r.headers, r.raw_body, r.payload, r.signature, r.signature_valid, r.received_at
       FROM test_inbox_requests r
       INNER JOIN test_inboxes ti ON ti.id = r.inbox_id
       INNER JOIN projects p ON p.id = ti.project_id
       WHERE ti.id = $1 AND p.id = $2 AND p.user_id = $3
       ORDER BY r.received_at DESC
       LIMIT 50`,
      [inboxId, projectId, req.user?.id],
    );

    res.status(200).json({ requests: result.rows });
  },
);

export const receiveInboxWebhook = asyncHandler(
  async (req: Request, res: Response) => {
    const { inboxId } = req.params;

    const inboxRes = await pool.query(
      `SELECT ti.expires_at < NOW() AS expired, ep.encrypted_secret,
              CASE WHEN ep.previous_secret_expires_at > NOW()
                   THEN ep.previous_encrypted_secret END AS previous_encrypted_secret
       FROM test_inboxes ti
       INNER JOIN endpoints ep ON ep.id = ti.endpoint_id
       WHERE ti.id = $1`,
      [inboxId],
    );

    if (inboxRes.rows.length === 0) {
      res.status(404).json({ message: "Inbox not found" });
      return;
    }

    const inbox = inboxRes.rows[0];
    if (inbox.expired) {
      res.status(410).json({ message: "Inbox expired" });
      return;
    }

    const webhookId = (req.headers["webhook-id"] as string) || "";
    const timestamp = (req.headers["webhook-timestamp"] as string) || "";
    const signature = (req.headers["webhook-signature"] as string) || "";
    const rawBody = req.rawBody ?? "";

    // Read from the endpoint, so signatures still match after its secret is rotated.
    const secrets = [inbox.encrypted_secret, inbox.previous_encrypted_secret]
      .filter(Boolean)
      .map(decryptSecret);
    const signatureValid =
      Boolean(webhookId && timestamp && signature) &&
      matchesSignature(signature, secrets, webhookId, timestamp, rawBody);

    await pool.query(
      `INSERT INTO test_inbox_requests (id, inbox_id, method, headers, raw_body, payload, signature, signature_valid)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
      [
        `req_${crypto.randomUUID()}`,
        inboxId,
        req.method,
        JSON.stringify(req.headers),
        rawBody,
        JSON.stringify(req.body ?? {}),
        signature || null,
        signatureValid,
      ],
    );

    res.status(200).json({ received: true, signatureValid });
  },
);

export const deleteTestInbox = asyncHandler(
  async (req: Request, res: Response) => {
    const { id: projectId, inboxId } = req.params;

    const deleted = await pool.query(
      `DELETE FROM test_inboxes ti
       USING projects p
       WHERE ti.id = $1 AND ti.project_id = p.id AND p.id = $2 AND p.user_id = $3
       RETURNING ti.id, ti.endpoint_id`,
      [inboxId, projectId, req.user?.id],
    );

    if (deleted.rows.length === 0) {
      res.status(404).json({ message: "Inbox not found" });
      return;
    }

    // Without subscriptions, no more events are held for it.
    await pool.query("DELETE FROM subscriptions WHERE endpoint_id = $1", [
      deleted.rows[0].endpoint_id,
    ]);
    await pool.query(
      "UPDATE endpoints SET status = 'disabled', updated_at = NOW() WHERE id = $1",
      [deleted.rows[0].endpoint_id],
    );

    res.status(200).json({ message: "Inbox deleted" });
  },
);
