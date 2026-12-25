"use client";

import { useState } from "react";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

interface OneTimeTokenDialogProps {
  open: boolean;
  deviceSerial: string;
  deviceToken: string | null;
  keyId?: string | null;
  onClose: () => void;
}

export function OneTimeTokenDialog({
  open,
  deviceSerial,
  deviceToken,
  keyId,
  onClose,
}: OneTimeTokenDialogProps) {
  const [copied, setCopied] = useState(false);

  async function handleCopy() {
    if (
      !deviceToken ||
      typeof navigator === "undefined" ||
      !navigator.clipboard
    ) {
      return;
    }
    await navigator.clipboard.writeText(deviceToken);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  function handleOpenChange(nextOpen: boolean) {
    if (!nextOpen) {
      setCopied(false);
      onClose();
    }
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>One-Time Device Credential</DialogTitle>
          <DialogDescription>
            Issued for{" "}
            <span className="font-mono font-medium">{deviceSerial}</span>
            {keyId ? (
              <>
                {" "}
                (Key ID: <span className="font-mono">{keyId}</span>)
              </>
            ) : null}
            .
          </DialogDescription>
        </DialogHeader>

        <Alert variant="destructive">
          <AlertTitle>Save this token now</AlertTitle>
          <AlertDescription>
            This secret is shown only once and cannot be retrieved again.
            Closing this dialog clears it from memory. Store it in the simulator
            `.env` or ESP32 NVS — never commit it to Git.
          </AlertDescription>
        </Alert>

        <div className="space-y-2">
          <p className="text-muted-foreground text-xs font-medium">
            Raw Device Token
          </p>
          <pre className="bg-muted overflow-x-auto rounded-md border p-3 font-mono text-xs break-all whitespace-pre-wrap">
            {deviceToken ?? ""}
          </pre>
          <p className="text-muted-foreground text-xs">
            Header format:{" "}
            <code className="font-mono">
              Authorization: Device {deviceToken ?? ""}
            </code>
          </p>
        </div>

        <DialogFooter className="gap-2 sm:justify-between">
          <Button
            type="button"
            variant="outline"
            onClick={handleCopy}
            disabled={!deviceToken}
          >
            {copied ? "Copied!" : "Copy token"}
          </Button>
          <Button type="button" onClick={() => handleOpenChange(false)}>
            I have saved it
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
