"use client";

import ConfirmModal from "@/components/ui/ConfirmModal";
import { deleteProjectEndpoint } from "@/services/projectServices";

type DeleteEndpointModalProps = {
  projectId: string;
  endpoint: { id: string; url: string };
  onClose: () => void;
  onDeleted: () => void;
};

export default function DeleteEndpointModal({
  projectId,
  endpoint,
  onClose,
  onDeleted,
}: DeleteEndpointModalProps) {
  return (
    <ConfirmModal
      title="Delete endpoint?"
      confirmLabel="Delete endpoint"
      busyLabel="Deleting..."
      errorMessage="We couldn't delete the endpoint. Please try again."
      onConfirm={async () => {
        await deleteProjectEndpoint(projectId, endpoint.id);
        onDeleted();
      }}
      onClose={onClose}
    >
      <p className="break-all font-mono text-xs text-foreground">{endpoint.url}</p>
      <p className="mt-3 text-xs leading-relaxed text-muted">
        Anything waiting to be sent to it is canceled, and its failed deliveries can no longer
        be replayed. Past events keep their history. You can&apos;t undo this. To stop
        deliveries for now, disable the endpoint instead.
      </p>
    </ConfirmModal>
  );
}
