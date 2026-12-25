"use client";

import { type FormEvent, useState } from "react";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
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
import { Separator } from "@/components/ui/separator";
import { ApiError } from "@/lib/api/client";
import {
  createDeviceModel,
  type DeviceModel,
  type SensorType,
} from "@/lib/api/devices";

interface DeviceModelsDialogProps {
  models: DeviceModel[];
  sensorTypes: SensorType[];
  onModelCreated: (model: DeviceModel) => void;
}

export function DeviceModelsDialog({
  models,
  sensorTypes,
  onModelCreated,
}: DeviceModelsDialogProps) {
  const [open, setOpen] = useState(false);
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [hardwareRevision, setHardwareRevision] = useState("");
  const [selectedCodes, setSelectedCodes] = useState<Record<string, boolean>>(
    () => {
      const initial: Record<string, boolean> = {};
      for (const st of sensorTypes) {
        initial[st.code] = !st.is_provisional;
      }
      return initial;
    }
  );
  const [rates, setRates] = useState<Record<string, string>>({
    imu: "200",
    gnss: "1",
    pressure: "1",
    temperature: "1",
    humidity: "1",
  });
  const [error, setError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    const capabilities = sensorTypes
      .filter((st) => selectedCodes[st.code])
      .map((st) => {
        const parsedRate = Number.parseFloat(rates[st.code] ?? "");
        return {
          sensor_type: st.code,
          is_optional: Boolean(st.is_provisional),
          nominal_rate_hz:
            Number.isFinite(parsedRate) && parsedRate > 0 ? parsedRate : null,
          unit: st.default_unit ?? "",
          notes: "",
        };
      });

    setIsSaving(true);
    try {
      const created = await createDeviceModel({
        code: code.trim().toUpperCase(),
        name: name.trim(),
        hardware_revision: hardwareRevision.trim(),
        min_firmware_version: "",
        description: "",
        is_active: true,
        capabilities,
      });
      onModelCreated(created);
      setCode("");
      setName("");
      setHardwareRevision("");
    } catch (err) {
      setError(
        err instanceof ApiError ? err.detail : "Unable to create device model."
      );
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button variant="outline" />}>
        Device Models
      </DialogTrigger>
      <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>Device Models & Capabilities</DialogTitle>
          <DialogDescription>
            Define supported sensor profiles before registering physical or
            simulated devices.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-2">
          <p className="text-muted-foreground text-xs font-medium uppercase">
            Existing Models
          </p>
          {models.length === 0 ? (
            <p className="text-muted-foreground text-sm">
              No device models created yet.
            </p>
          ) : (
            <div className="space-y-2">
              {models.map((m) => (
                <div key={m.id} className="rounded-md border p-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-sm font-medium">
                      {m.code}
                    </span>
                    <span className="text-muted-foreground text-xs">
                      {m.name}
                    </span>
                  </div>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {m.capabilities.map((cap) => (
                      <Badge
                        key={cap.id}
                        variant={cap.is_optional ? "outline" : "secondary"}
                      >
                        {cap.sensor_code}
                        {cap.nominal_rate_hz
                          ? ` · ${cap.nominal_rate_hz} Hz`
                          : ""}
                      </Badge>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <Separator />

        <form onSubmit={handleSubmit} className="space-y-4">
          <p className="text-sm font-medium">Create New Model</p>
          {error ? (
            <Alert variant="destructive" role="alert">
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          ) : null}

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="model-code">Model Code</Label>
              <Input
                id="model-code"
                required
                placeholder="MN-PROTO-A"
                value={code}
                onChange={(e) => setCode(e.target.value)}
                disabled={isSaving}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="model-rev">Hardware Revision</Label>
              <Input
                id="model-rev"
                placeholder="rev-0.1"
                value={hardwareRevision}
                onChange={(e) => setHardwareRevision(e.target.value)}
                disabled={isSaving}
              />
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="model-name">Name</Label>
            <Input
              id="model-name"
              required
              placeholder="MotionNode Prototype A"
              value={name}
              onChange={(e) => setName(e.target.value)}
              disabled={isSaving}
            />
          </div>

          <div className="space-y-2">
            <Label>Supported Sensors</Label>
            <div className="space-y-2 rounded-md border p-3">
              {sensorTypes.map((st) => (
                <div
                  key={st.code}
                  className="flex items-center justify-between gap-3"
                >
                  <label className="flex items-center gap-2 text-sm">
                    <input
                      type="checkbox"
                      checked={Boolean(selectedCodes[st.code])}
                      onChange={(e) =>
                        setSelectedCodes((prev) => ({
                          ...prev,
                          [st.code]: e.target.checked,
                        }))
                      }
                      disabled={isSaving}
                    />
                    <span className="font-mono text-xs">{st.code}</span>
                    <span className="text-muted-foreground text-xs">
                      {st.name}
                    </span>
                  </label>
                  <Input
                    type="number"
                    step="any"
                    min="0.001"
                    className="h-7 w-24 text-xs"
                    placeholder="Hz"
                    aria-label={`Nominal rate for ${st.code}`}
                    value={rates[st.code] ?? ""}
                    onChange={(e) =>
                      setRates((prev) => ({
                        ...prev,
                        [st.code]: e.target.value,
                      }))
                    }
                    disabled={!selectedCodes[st.code] || isSaving}
                  />
                </div>
              ))}
            </div>
          </div>

          <DialogFooter>
            <Button type="submit" disabled={isSaving}>
              {isSaving ? "Creating..." : "Create model"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
