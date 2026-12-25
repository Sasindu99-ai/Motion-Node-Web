import { apiFetch, serverApiFetch } from "./client";
import type { components } from "./types";

export type SensorType = components["schemas"]["SensorType"];
export type DeviceModel = components["schemas"]["DeviceModel"];
export type DeviceModelCapability =
  components["schemas"]["DeviceModelSensorRead"];
export type DeviceModelWrite = components["schemas"]["DeviceModelWrite"];
export type Device = components["schemas"]["Device"];
export type DeviceSensor = components["schemas"]["DeviceSensorRead"];
export type DeviceStatus = components["schemas"]["DeviceStatus"];
export type DeviceAccess = components["schemas"]["DeviceAccess"];
export type DeviceAccessCreate = components["schemas"]["DeviceAccessCreate"];
export type DeviceRegister = components["schemas"]["DeviceRegister"];
export type DeviceRegisterResponse =
  components["schemas"]["DeviceRegisterResponse"];
export type CredentialIssuedResponse =
  components["schemas"]["CredentialIssuedResponse"];
export type QuarantinedBatch = components["schemas"]["QuarantinedBatch"];
export type RegistrationState = components["schemas"]["RegistrationStateEnum"];
export type AcquisitionState = components["schemas"]["AcquisitionStateEnum"];
export type SyncState = components["schemas"]["SyncStateEnum"];
export type PermissionLevel = components["schemas"]["PermissionLevelEnum"];

export interface DeviceUpdateInput {
  name?: string;
  owner?: number | null;
  registration_state?: RegistrationState;
  firmware_version?: string;
  is_simulated?: boolean;
}

export async function listSensorTypes(): Promise<SensorType[]> {
  return apiFetch<SensorType[]>("/sensor-types/");
}

export async function listServerSensorTypes(
  cookieHeader: string
): Promise<SensorType[] | null> {
  return serverApiFetch<SensorType[]>("/sensor-types/", cookieHeader);
}

export async function listDeviceModels(): Promise<DeviceModel[]> {
  return apiFetch<DeviceModel[]>("/device-models/");
}

export async function listServerDeviceModels(
  cookieHeader: string
): Promise<DeviceModel[] | null> {
  return serverApiFetch<DeviceModel[]>("/device-models/", cookieHeader);
}

export async function createDeviceModel(
  input: DeviceModelWrite
): Promise<DeviceModel> {
  return apiFetch<DeviceModel>("/device-models/", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export async function listDevices(): Promise<Device[]> {
  return apiFetch<Device[]>("/devices/");
}

export async function listServerDevices(
  cookieHeader: string
): Promise<Device[] | null> {
  return serverApiFetch<Device[]>("/devices/", cookieHeader);
}

export async function getDevice(deviceId: number): Promise<Device> {
  return apiFetch<Device>(`/devices/${deviceId}/`);
}

export async function getServerDevice(
  deviceId: number,
  cookieHeader: string
): Promise<Device | null> {
  return serverApiFetch<Device>(`/devices/${deviceId}/`, cookieHeader);
}

export async function registerDevice(
  input: DeviceRegister
): Promise<DeviceRegisterResponse> {
  return apiFetch<DeviceRegisterResponse>("/devices/", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export async function updateDevice(
  deviceId: number,
  input: DeviceUpdateInput
): Promise<Device> {
  return apiFetch<Device>(`/devices/${deviceId}/`, {
    method: "PATCH",
    body: JSON.stringify(input),
  });
}

export async function rotateDeviceCredential(
  deviceId: number,
  label = "rotated"
): Promise<CredentialIssuedResponse> {
  return apiFetch<CredentialIssuedResponse>(
    `/devices/${deviceId}/credentials/rotate/`,
    {
      method: "POST",
      body: JSON.stringify({ label }),
    }
  );
}

export async function revokeDeviceCredential(deviceId: number): Promise<void> {
  await apiFetch<void>(`/devices/${deviceId}/credentials/revoke/`, {
    method: "POST",
  });
}

export async function listDeviceAccessGrants(
  deviceId: number
): Promise<DeviceAccess[]> {
  return apiFetch<DeviceAccess[]>(`/devices/${deviceId}/access-grants/`);
}

export async function listServerDeviceAccessGrants(
  deviceId: number,
  cookieHeader: string
): Promise<DeviceAccess[] | null> {
  return serverApiFetch<DeviceAccess[]>(
    `/devices/${deviceId}/access-grants/`,
    cookieHeader
  );
}

export async function createDeviceAccessGrant(
  deviceId: number,
  input: DeviceAccessCreate
): Promise<DeviceAccess> {
  return apiFetch<DeviceAccess>(`/devices/${deviceId}/access-grants/`, {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export async function deleteDeviceAccessGrant(
  deviceId: number,
  grantId: number
): Promise<void> {
  await apiFetch<void>(`/devices/${deviceId}/access-grants/${grantId}/`, {
    method: "DELETE",
  });
}

export async function listQuarantinedBatches(
  deviceId: number
): Promise<QuarantinedBatch[]> {
  return apiFetch<QuarantinedBatch[]>(
    `/devices/${deviceId}/quarantined-batches/`
  );
}

export async function listServerQuarantinedBatches(
  deviceId: number,
  cookieHeader: string
): Promise<QuarantinedBatch[] | null> {
  return serverApiFetch<QuarantinedBatch[]>(
    `/devices/${deviceId}/quarantined-batches/`,
    cookieHeader
  );
}
