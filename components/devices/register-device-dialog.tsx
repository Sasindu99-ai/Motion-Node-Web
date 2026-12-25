"use client";

import { type FormEvent, useState } from "react";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { AuthUser } from "@/lib/api/auth";
import { ApiError } from "@/lib/api/client";
import {
  type DeviceModel,
  type DeviceRegisterResponse,
  registerDevice,
} from "@/lib/api/devices";

interface RegisterDeviceDialogProps {
  models: DeviceModel[];
  users: AuthUser[];
  onDeviceRegistered: (response: DeviceRegisterResponse) => void;
}

export function RegisterDeviceDialog({
  models,
  users,
  onDeviceRegistered,
}: RegisterDeviceDialogProps) {
  const [open, setOpen] = useState(false);
  const [serialNumber, setSerialNumber] = useState("");
  const [name, setName] = useState("");
  const [modelCode, setModelCode] = useState(models[0]?.code ?? "");
  const [ownerId, setOwnerId] = useState<string>("none");
  const [isSimulated, setIsSimulated] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const selectedModel = modelCode || models[0]?.code || "";

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    if (!selectedModel) {
      setError("Create a device model first.");
      return;
    }

    setIsSubmitting(true);
    try {
      const response = await registerDevice({
        serial_number: serialNumber.trim().toUpperCase(),
        name: name.trim(),
        device_model: selectedModel,
        owner: ownerId === "none" ? null : Number.parseInt(ownerId, 10),
        is_simulated: isSimulated,
        firmware_version: "",
        auto_populate_sensors: true,
      });
      setSerialNumber("");
      setName("");
      setOwnerId("none");
      setIsSimulated(false);
      setOpen(false);
      onDeviceRegistered(response);
    } catch (err) {
      setError(
        err instanceof ApiError ? err.detail : "Unable to register device."
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button />}>Register Device</DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Register Device</DialogTitle>
          <DialogDescription>
            Register a unique serial number and issue a one-time per-device
            credential.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          {error ? (
            <Alert variant="destructive" role="alert">
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          ) : null}

          <div className="space-y-2">
            <Label htmlFor="dev-serial">Serial Number</Label>
            <Input
              id="dev-serial"
              required
              placeholder="MN-SIM-0001"
              value={serialNumber}
              onChange={(e) => setSerialNumber(e.target.value)}
              disabled={isSubmitting}
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="dev-name">Friendly Name</Label>
            <Input
              id="dev-name"
              placeholder="Lab Rig 1"
              value={name}
              onChange={(e) => setName(e.target.value)}
              disabled={isSubmitting}
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="dev-model">Device Model</Label>
            <Select
              value={selectedModel}
              onValueChange={(value) => {
                if (value) setModelCode(value);
              }}
              disabled={isSubmitting || models.length === 0}
            >
              <SelectTrigger id="dev-model" className="w-full">
                <SelectValue placeholder="Select a device model" />
              </SelectTrigger>
              <SelectContent>
                {models.map((m) => (
                  <SelectItem key={m.id} value={m.code}>
                    {m.code} — {m.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-2">
            <Label htmlFor="dev-owner">Owner (optional)</Label>
            <Select
              value={ownerId}
              onValueChange={(value) => {
                if (value) setOwnerId(value);
              }}
              disabled={isSubmitting}
            >
              <SelectTrigger id="dev-owner" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="none">Unassigned (lab stock)</SelectItem>
                {users.map((u) => (
                  <SelectItem key={u.id} value={String(u.id)}>
                    {u.email} ({u.role})
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={isSimulated}
              onChange={(e) => setIsSimulated(e.target.checked)}
              disabled={isSubmitting}
            />
            Mark as simulated device
          </label>

          <DialogFooter>
            <Button
              type="submit"
              disabled={isSubmitting || models.length === 0}
            >
              {isSubmitting ? "Registering..." : "Register & issue token"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
